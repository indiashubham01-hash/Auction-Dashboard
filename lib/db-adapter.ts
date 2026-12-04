import crypto from "node:crypto";
import type {
  AuctionSessionRecord,
  AuctionSnapshot,
  BattingStyle,
  BidRecord,
  BowlingStyle,
  PlayerBuildingOption,
  PlayerRecord,
  PlayerRole,
  PlayerStatus,
  PortableAuctionBackup,
  SoldCelebrationBanner,
  TeamRecord,
} from "./auction-types";
import {
  BASE_PRICE,
  BUILDING_CONFIGS,
  getMaxPossibleBid,
  normalizeLegacyBuildingName,
  normalizePhone,
  PLAYER_BUILDING_OPTIONS,
  resolveBuildingOption,
} from "./bidding-engine";
import {
  deletePlayerPhotoBlob,
  parsePhotoDataUrl,
  uploadPlayerPhotoBlob,
} from "./blob-storage";
import * as pgDb from "./postgres-db";
import * as sqliteDb from "./server-db";
import { emitAuctionUpdate } from "./sse-bus";
import { getSupabaseServerClient, isSupabaseConfigured } from "./supabase";

const SESSION_ID = "mlv-main-session";

export class EphemeralStorageError extends Error {
  constructor(message?: string) {
    super(
      message ||
        "Cloud database is not configured on Vercel. Connect PostgreSQL (POSTGRES_URL / DATABASE_URL) or Supabase in Vercel Settings and redeploy so records are saved permanently."
    );
    this.name = "EphemeralStorageError";
  }
}

type BackendKind = "supabase" | "postgres" | "sqlite";

function hasSupabaseBackend(): boolean {
  return isSupabaseConfigured() && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function getBackendKind(): BackendKind {
  if (process.env.PRIMARY_DATABASE_URL?.trim()) return "postgres";
  if (hasSupabaseBackend()) return "supabase";
  if (pgDb.hasPostgresConnection()) return "postgres";
  return "sqlite";
}

function isEphemeralVercelSqlite(): boolean {
  return (
    Boolean(process.env.VERCEL) &&
    getBackendKind() === "sqlite" &&
    process.env.MLV_ALLOW_EPHEMERAL_VERCEL !== "1"
  );
}

function assertPersistentWriteAllowed(): void {
  if (isEphemeralVercelSqlite()) {
    throw new EphemeralStorageError();
  }
}

function safePublicPhotoRef(id: string, rawPhoto: string, updatedAt: string): string {
  if (!rawPhoto.startsWith("data:")) return rawPhoto;
  const v = new Date(updatedAt).getTime() || 1;
  return `/api/players/${id}/photo?v=${v}`;
}

async function resolveSupabasePhotoUrl(
  sb: NonNullable<ReturnType<typeof getSupabaseServerClient>>,
  dataUrl: string,
  playerIdHint?: string
): Promise<string> {
  const parsed = parsePhotoDataUrl(dataUrl);

  const blobUrl = await uploadPlayerPhotoBlob(parsed.dataUrl, playerIdHint);
  if (blobUrl) return blobUrl;

  const filePath = `player-${playerIdHint || crypto.randomUUID()}.${parsed.ext}`;

  let uploadRes = await sb.storage
    .from("player-photos")
    .upload(filePath, parsed.bytes, { contentType: parsed.mime, upsert: false });

  if (uploadRes.error && /bucket/i.test(uploadRes.error.message)) {
    await sb.storage.createBucket("player-photos", { public: true }).catch(() => {});
    uploadRes = await sb.storage
      .from("player-photos")
      .upload(filePath, parsed.bytes, { contentType: parsed.mime, upsert: false });
  }

  if (uploadRes.error) {
    return parsed.dataUrl;
  }

  const { data: urlData } = sb.storage.from("player-photos").getPublicUrl(filePath);
  return urlData.publicUrl || parsed.dataUrl;
}

async function getSupabaseSnapshot(
  scope: "public" | "admin",
  clientSig?: string
): Promise<pgDb.SnapshotOrUnchanged> {
  const sb = getSupabaseServerClient()!;
  const table = scope === "admin" ? "players" : "public_players";

  if (clientSig) {
    const [sMeta, pCount] = await Promise.all([
      sb.from("auction_sessions").select("updated_at").eq("id", SESSION_ID).single(),
      sb.from("players").select("updated_at", { count: "exact", head: false }).order("updated_at", { ascending: false }).limit(1),
    ]);
    if (!sMeta.error && sMeta.data) {
      const sMs = new Date(sMeta.data.updated_at).getTime() || 0;
      const pMs = pCount.data?.[0]?.updated_at ? new Date(pCount.data[0].updated_at).getTime() : 0;
      const sig = `${sMs}|${pCount.count ?? 0}:${pMs}`;
      if (sig === clientSig) {
        return { unchanged: true, sig, serverTime: new Date().toISOString() };
      }
    }
  }

  const [sessionRes, teamsRes, playersRes] = await Promise.all([
    sb.from("auction_sessions").select("*").eq("id", SESSION_ID).single(),
    sb.from("teams").select("*"),
    sb.from(table).select("*").order("lot_number", { ascending: true }).range(0, 4999),
  ]);

  if (sessionRes.error) throw new Error(sessionRes.error.message);
  if (teamsRes.error) throw new Error(teamsRes.error.message);
  if (playersRes.error) throw new Error(playersRes.error.message);

  const sRow = sessionRes.data;
  let banner = (sRow.last_sold_banner as SoldCelebrationBanner | null) || null;
  if (banner?.player_photo_url?.startsWith("data:") && banner.player_id) {
    banner = { ...banner, player_photo_url: `/api/players/${banner.player_id}/photo` };
  }

  const session: AuctionSessionRecord = {
    id: sRow.id,
    title: sRow.title,
    organizer: sRow.organizer,
    active_player_id: sRow.active_player_id,
    highest_bid: Number(sRow.highest_bid || 0),
    highest_team_id: sRow.highest_team_id,
    current_round: Number(sRow.current_round || 1),
    state: sRow.state,
    registrations_open: Boolean(sRow.registrations_open),
    last_sold_banner: banner,
    updated_at: sRow.updated_at,
  };

  const players: PlayerRecord[] = (playersRes.data || []).map((r) => ({
    id: r.id,
    lot_number: Number(r.lot_number),
    full_name: r.full_name,
    photo_url: safePublicPhotoRef(String(r.id), String(r.photo_url || ""), String(r.updated_at || "")),
    building: resolveBuildingOption(String(r.building || "")),
    ...(scope === "admin" ? { room_number: r.room_number, phone_number: r.phone_number } : {}),
    role: r.role,
    batting_style: r.batting_style,
    bowling_style: r.bowling_style,
    bio: r.bio || "",
    base_price: Number(r.base_price),
    final_price: r.final_price !== null ? Number(r.final_price) : null,
    status: r.status,
    winning_team_id: r.winning_team_id,
    round_number: Number(r.round_number || 1),
    created_at: r.created_at,
    updated_at: r.updated_at,
  }));

  const soldCounts = new Map<string, number>();
  let maxPlayerMs = 0;
  for (const p of players) {
    const pMs = new Date(p.updated_at).getTime() || 0;
    if (pMs > maxPlayerMs) maxPlayerMs = pMs;
    if (p.status === "SOLD" && p.winning_team_id) {
      soldCounts.set(p.winning_team_id, (soldCounts.get(p.winning_team_id) ?? 0) + 1);
    }
  }

  const orderIndex = new Map(BUILDING_CONFIGS.map((c, idx) => [c.id, idx]));
  const teams: TeamRecord[] = (teamsRes.data || [])
    .map((t) => {
      const playersBought = soldCounts.get(t.id) ?? 0;
      const remaining = Number(t.remaining_purse);
      const minSq = Number(t.min_squad_size);
      const maxSq = Number(t.max_squad_size);
      return {
        id: t.id,
        slug: t.slug,
        name: t.name,
        short_code: t.short_code,
        badge_color: t.badge_color,
        crest_url: t.crest_url,
        total_purse: Number(t.total_purse),
        remaining_purse: remaining,
        min_squad_size: minSq,
        max_squad_size: maxSq,
        players_bought: playersBought,
        max_possible_bid: getMaxPossibleBid(remaining, playersBought, minSq, maxSq),
        created_at: t.created_at,
      };
    })
    .sort((a, b) => (orderIndex.get(a.id) ?? 99) - (orderIndex.get(b.id) ?? 99));

  const activePlayer = session.active_player_id
    ? players.find((p) => p.id === session.active_player_id) || null
    : null;

  let activeBids: BidRecord[] = [];
  if (session.active_player_id) {
    const bidsRes = await sb
      .from("bids")
      .select("*, teams(name)")
      .eq("player_id", session.active_player_id)
      .eq("round_number", session.current_round)
      .order("id", { ascending: false });
    if (bidsRes.error) throw new Error(bidsRes.error.message);
    activeBids = (bidsRes.data || []).map((b) => ({
      id: Number(b.id),
      player_id: b.player_id,
      team_id: b.team_id,
      team_name: (b.teams as { name?: string } | null)?.name || b.team_id,
      amount: Number(b.amount),
      round_number: Number(b.round_number),
      created_at: b.created_at,
    }));
  }

  const sMs = new Date(session.updated_at).getTime() || 0;
  return {
    backend: "supabase",
    persistent: true,
    sig: `${sMs}|${players.length}:${maxPlayerMs}`,
    scope,
    session,
    teams,
    players,
    activePlayer,
    activeBids,
    serverTime: new Date().toISOString(),
  };
}

export async function getSnapshot(
  scope: "public" | "admin",
  clientSig?: string
): Promise<pgDb.SnapshotOrUnchanged> {
  const kind = getBackendKind();
  if (kind === "supabase") {
    return getSupabaseSnapshot(scope, clientSig);
  }
  if (kind === "postgres") {
    return pgDb.getAuctionSnapshot(scope, clientSig);
  }
  const snap = sqliteDb.getAuctionSnapshot(scope);
  const sig = `${snap.session.updated_at}|${snap.players.length}`;
  if (isEphemeralVercelSqlite()) {
    return {
      ...snap,
      sig,
      persistent: false,
      persistenceReason:
        "Vercel temporary /tmp storage resets between serverless containers. Add PostgreSQL (POSTGRES_URL / DATABASE_URL) or Supabase in Vercel Settings and redeploy.",
    };
  }
  if (clientSig && clientSig === sig) {
    return { unchanged: true, sig, serverTime: new Date().toISOString() };
  }
  return { ...snap, sig };
}

export async function getPlayerPhotoUrl(playerId: string): Promise<string | null> {
  const kind = getBackendKind();
  if (kind === "postgres") {
    return pgDb.getPlayerPhotoById(playerId);
  }
  if (kind === "supabase") {
    const sb = getSupabaseServerClient()!;
    const { data } = await sb.from("public_players").select("photo_url").eq("id", playerId).maybeSingle();
    return data?.photo_url ? String(data.photo_url) : null;
  }
  const snap = sqliteDb.getAuctionSnapshot("public");
  return snap.players.find((p) => p.id === playerId)?.photo_url || null;
}

export async function registerPlayer(
  input: sqliteDb.RegisterPlayerInput,
  options?: { autoApprove?: boolean; bypassClosedGate?: boolean }
): Promise<PlayerRecord> {
  assertPersistentWriteAllowed();
  const kind = getBackendKind();
  if (kind === "sqlite") {
    return sqliteDb.registerPlayer(input, options);
  }
  if (kind === "postgres") {
    return pgDb.registerPlayer(input, options);
  }

  const sb = getSupabaseServerClient()!;
  const fullName = input.full_name.trim();
  const roomNumber = input.room_number.trim();
  const phoneNorm = normalizePhone(input.phone_number);
  if (fullName.length < 2) throw new Error("Full Name is required.");
  if (!input.photo_data_url?.startsWith("data:image/")) {
    throw new Error("Profile photo upload is mandatory.");
  }
  const resolvedBuilding = normalizeLegacyBuildingName(String(input.building || "")) as PlayerBuildingOption;
  if (!PLAYER_BUILDING_OPTIONS.includes(resolvedBuilding)) {
    throw new Error("Please select a Hostel / Building option.");
  }
  if (!roomNumber) throw new Error("Room number is required.");
  if (phoneNorm.length < 10) throw new Error("Valid 10-digit mobile phone number is required.");

  const { data: sessionData, error: sErr } = await sb
    .from("auction_sessions")
    .select("registrations_open")
    .eq("id", SESSION_ID)
    .single();
  if (sErr) throw new Error(sErr.message);
  if (!options?.bypassClosedGate && !sessionData.registrations_open) {
    throw new Error("Player registrations are currently closed by the Admin.");
  }

  const { data: dup } = await sb
    .from("players")
    .select("id, full_name")
    .eq("phone_normalized", phoneNorm)
    .maybeSingle();
  if (dup) {
    throw new Error(`Phone number is already registered (${dup.full_name}). Duplicate entries are blocked.`);
  }

  const photoUrl = await resolveSupabasePhotoUrl(sb, input.photo_data_url);

  const { data: inserted, error: insErr } = await sb
    .from("players")
    .insert({
      full_name: fullName,
      photo_url: photoUrl,
      building: resolvedBuilding,
      room_number: roomNumber,
      phone_number: input.phone_number.trim(),
      phone_normalized: phoneNorm,
      role: input.role,
      batting_style: input.batting_style,
      bowling_style: input.bowling_style,
      bio: (input.bio || "").trim().slice(0, 140),
      base_price: BASE_PRICE,
      status: options?.autoApprove ? "VERIFIED" : "PENDING",
    })
    .select("*")
    .single();

  if (insErr) {
    await deletePlayerPhotoBlob(photoUrl);
    throw new Error(insErr.message);
  }
  await sb
    .from("auction_sessions")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", SESSION_ID);
  emitAuctionUpdate("player_registered");
  return {
    ...(inserted as PlayerRecord),
    photo_url: safePublicPhotoRef(
      String(inserted.id),
      String(inserted.photo_url),
      String(inserted.updated_at)
    ),
  };
}

export async function adminUpdatePlayer(
  playerId: string,
  patch: {
    full_name?: string;
    role?: PlayerRole;
    batting_style?: BattingStyle;
    bowling_style?: BowlingStyle;
    building?: PlayerBuildingOption;
    room_number?: string;
    phone_number?: string;
    bio?: string;
    status?: PlayerStatus;
    photo_data_url?: string;
  }
): Promise<PlayerRecord> {
  assertPersistentWriteAllowed();
  const kind = getBackendKind();
  if (kind === "sqlite") {
    return sqliteDb.adminUpdatePlayer(playerId, patch);
  }
  if (kind === "postgres") {
    return pgDb.adminUpdatePlayer(playerId, patch);
  }

  const sb = getSupabaseServerClient()!;
  const updateBody: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.full_name) updateBody.full_name = patch.full_name.trim();
  if (patch.role) updateBody.role = patch.role;
  if (patch.batting_style) updateBody.batting_style = patch.batting_style;
  if (patch.bowling_style) updateBody.bowling_style = patch.bowling_style;
  if (patch.building) {
    const resolvedBuilding = normalizeLegacyBuildingName(String(patch.building)) as PlayerBuildingOption;
    if (!PLAYER_BUILDING_OPTIONS.includes(resolvedBuilding)) {
      throw new Error("Please select a valid Hostel / Building option.");
    }
    updateBody.building = resolvedBuilding;
  }
  if (patch.room_number) updateBody.room_number = patch.room_number.trim();
  if (patch.bio !== undefined) updateBody.bio = patch.bio.trim().slice(0, 140);
  if (patch.status) updateBody.status = patch.status;
  if (patch.photo_data_url?.startsWith("data:image/")) {
    updateBody.photo_url = await resolveSupabasePhotoUrl(sb, patch.photo_data_url, playerId);
  }
  if (patch.phone_number) {
    const norm = normalizePhone(patch.phone_number);
    if (norm.length < 10) throw new Error("Valid 10-digit phone number required.");
    const { data: dup } = await sb
      .from("players")
      .select("id")
      .eq("phone_normalized", norm)
      .neq("id", playerId)
      .maybeSingle();
    if (dup) throw new Error("Another player already uses this phone number.");
    updateBody.phone_number = patch.phone_number.trim();
    updateBody.phone_normalized = norm;
  }
  const { data, error } = await sb
    .from("players")
    .update(updateBody)
    .eq("id", playerId)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  await sb
    .from("auction_sessions")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", SESSION_ID);
  emitAuctionUpdate("player_updated");
  return {
    ...(data as PlayerRecord),
    photo_url: safePublicPhotoRef(String(data.id), String(data.photo_url), String(data.updated_at)),
  };
}

export async function toggleRegistrations(open: boolean): Promise<boolean> {
  assertPersistentWriteAllowed();
  const kind = getBackendKind();
  if (kind === "sqlite") return sqliteDb.toggleRegistrations(open);
  if (kind === "postgres") return pgDb.toggleRegistrations(open);

  const sb = getSupabaseServerClient()!;
  const { error } = await sb
    .from("auction_sessions")
    .update({ registrations_open: open, updated_at: new Date().toISOString() })
    .eq("id", SESSION_ID);
  if (error) throw new Error(error.message);
  emitAuctionUpdate("registrations_toggled");
  return open;
}

export async function setAuctionPlayState(state: "LIVE" | "PAUSED"): Promise<void> {
  assertPersistentWriteAllowed();
  const kind = getBackendKind();
  if (kind === "sqlite") {
    sqliteDb.setAuctionPlayState(state);
    return;
  }
  if (kind === "postgres") {
    await pgDb.setAuctionPlayState(state);
    return;
  }

  const sb = getSupabaseServerClient()!;
  const { error } = await sb
    .from("auction_sessions")
    .update({ state, updated_at: new Date().toISOString() })
    .eq("id", SESSION_ID);
  if (error) throw new Error(error.message);
  emitAuctionUpdate("state_changed");
}

export async function setActivePlayer(playerId: string, roundNumber?: number): Promise<PlayerRecord> {
  assertPersistentWriteAllowed();
  const kind = getBackendKind();
  if (kind === "sqlite") return sqliteDb.setActivePlayer(playerId, roundNumber);
  if (kind === "postgres") return pgDb.setActivePlayer(playerId, roundNumber);

  const sb = getSupabaseServerClient()!;
  const { data: session } = await sb.from("auction_sessions").select("*").eq("id", SESSION_ID).single();
  const now = new Date().toISOString();
  if (session?.active_player_id && session.active_player_id !== playerId) {
    await sb
      .from("players")
      .update({ status: session.current_round >= 2 ? "UNSOLD" : "VERIFIED", updated_at: now })
      .eq("id", session.active_player_id)
      .eq("status", "UNDER_HAMMER");
  }
  const { data: p, error: pErr } = await sb.from("players").select("*").eq("id", playerId).single();
  if (pErr || !p) throw new Error("Player not found");
  const nextRound = roundNumber ?? (p.status === "UNSOLD" ? Math.max(2, session?.current_round || 2) : 1);
  await sb.from("bids").delete().eq("player_id", playerId).eq("round_number", nextRound);
  await sb
    .from("players")
    .update({ status: "UNDER_HAMMER", round_number: nextRound, updated_at: now })
    .eq("id", playerId);
  await sb
    .from("auction_sessions")
    .update({
      active_player_id: playerId,
      highest_bid: 0,
      highest_team_id: null,
      current_round: nextRound,
      state: "LIVE",
      last_sold_banner: null,
      updated_at: now,
    })
    .eq("id", SESSION_ID);
  emitAuctionUpdate("active_player_changed");
  return p as PlayerRecord;
}

export async function pickRandomNextPlayer(options: {
  roleFilter?: PlayerRole | "ALL";
  fromUnsoldPool?: boolean;
}): Promise<PlayerRecord> {
  assertPersistentWriteAllowed();
  const kind = getBackendKind();
  if (kind === "sqlite") return sqliteDb.pickRandomNextPlayer(options);
  if (kind === "postgres") return pgDb.pickRandomNextPlayer(options);

  const sb = getSupabaseServerClient()!;
  let q = sb
    .from("players")
    .select("id")
    .eq("status", options.fromUnsoldPool ? "UNSOLD" : "VERIFIED");
  if (options.roleFilter && options.roleFilter !== "ALL") {
    q = q.eq("role", options.roleFilter);
  }
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) {
    throw new Error("No eligible players remaining in this pool.");
  }
  const picked = data[Math.floor(Math.random() * data.length)];
  return setActivePlayer(picked.id, options.fromUnsoldPool ? 2 : 1);
}

export async function placeBid(teamId: string): Promise<{ amount: number; teamId: string }> {
  assertPersistentWriteAllowed();
  const kind = getBackendKind();
  if (kind === "sqlite") {
    const res = sqliteDb.placeBid(teamId);
    return { amount: res.amount, teamId: res.teamId };
  }
  if (kind === "postgres") {
    return pgDb.placeBid(teamId);
  }

  const sb = getSupabaseServerClient()!;
  const { data, error } = await sb.rpc("place_bid", { p_session: SESSION_ID, p_team: teamId });
  if (error) throw new Error(error.message);
  emitAuctionUpdate("bid_placed");
  return { amount: Number(data.amount), teamId };
}

export async function undoLastBid(): Promise<{ restoredBid: number }> {
  assertPersistentWriteAllowed();
  const kind = getBackendKind();
  if (kind === "sqlite") {
    const r = sqliteDb.undoLastBid();
    return { restoredBid: r.restoredBid };
  }
  if (kind === "postgres") {
    return pgDb.undoLastBid();
  }

  const sb = getSupabaseServerClient()!;
  const { data, error } = await sb.rpc("undo_last_bid", { p_session: SESSION_ID });
  if (!error) {
    emitAuctionUpdate("bid_undone");
    return { restoredBid: Number(data?.restored_bid || 0) };
  }
  if (!/could not find the function|schema cache|42883/i.test(error.message)) {
    throw new Error(error.message);
  }

  const { data: sess, error: sErr } = await sb
    .from("auction_sessions")
    .select("active_player_id, current_round")
    .eq("id", SESSION_ID)
    .single();
  if (sErr || !sess?.active_player_id) throw new Error("No active player on stage");

  const { data: lastBids } = await sb
    .from("bids")
    .select("id, amount")
    .eq("session_id", SESSION_ID)
    .eq("player_id", sess.active_player_id)
    .eq("round_number", sess.current_round)
    .order("id", { ascending: false })
    .limit(1);
  if (!lastBids || lastBids.length === 0) {
    throw new Error("No bids to undo for current player");
  }

  const { error: delErr } = await sb.from("bids").delete().eq("id", lastBids[0].id);
  if (delErr) throw new Error(delErr.message);

  const { data: prevBid } = await sb
    .from("bids")
    .select("amount, team_id")
    .eq("session_id", SESSION_ID)
    .eq("player_id", sess.active_player_id)
    .eq("round_number", sess.current_round)
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  const restoredBid = Number(prevBid?.amount || 0);
  await sb
    .from("auction_sessions")
    .update({
      highest_bid: restoredBid,
      highest_team_id: prevBid?.team_id || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", SESSION_ID);
  emitAuctionUpdate("bid_undone");
  return { restoredBid };
}

export async function confirmSale(): Promise<SoldCelebrationBanner> {
  assertPersistentWriteAllowed();
  const kind = getBackendKind();
  if (kind === "sqlite") return sqliteDb.confirmSale();
  if (kind === "postgres") return pgDb.confirmSale();

  const sb = getSupabaseServerClient()!;
  const { data, error } = await sb.rpc("confirm_sale", { p_session: SESSION_ID });
  if (error) throw new Error(error.message);
  emitAuctionUpdate("player_sold");
  return data as SoldCelebrationBanner;
}

export async function markUnsold(): Promise<void> {
  assertPersistentWriteAllowed();
  const kind = getBackendKind();
  if (kind === "sqlite") {
    sqliteDb.markUnsold();
    return;
  }
  if (kind === "postgres") {
    await pgDb.markUnsold();
    return;
  }

  const sb = getSupabaseServerClient()!;
  const { data: session } = await sb
    .from("auction_sessions")
    .select("active_player_id")
    .eq("id", SESSION_ID)
    .single();
  if (!session?.active_player_id) throw new Error("No player on stage.");
  const now = new Date().toISOString();
  await sb
    .from("players")
    .update({ status: "UNSOLD", winning_team_id: null, final_price: null, updated_at: now })
    .eq("id", session.active_player_id);
  await sb
    .from("auction_sessions")
    .update({
      active_player_id: null,
      highest_bid: 0,
      highest_team_id: null,
      state: "IDLE",
      last_sold_banner: null,
      updated_at: now,
    })
    .eq("id", SESSION_ID);
  emitAuctionUpdate("player_unsold");
}

export async function dismissSoldBanner(): Promise<void> {
  assertPersistentWriteAllowed();
  const kind = getBackendKind();
  if (kind === "sqlite") {
    sqliteDb.dismissSoldBanner();
    return;
  }
  if (kind === "postgres") {
    await pgDb.dismissSoldBanner();
    return;
  }

  const sb = getSupabaseServerClient()!;
  await sb
    .from("auction_sessions")
    .update({ last_sold_banner: null, updated_at: new Date().toISOString() })
    .eq("id", SESSION_ID);
  emitAuctionUpdate("banner_dismissed");
}

export async function resetAuction(mode: "soft" | "full"): Promise<void> {
  assertPersistentWriteAllowed();
  const kind = getBackendKind();
  if (kind === "sqlite") {
    sqliteDb.resetAuction(mode);
    return;
  }
  if (kind === "postgres") {
    await pgDb.resetAuction(mode);
    return;
  }

  const sb = getSupabaseServerClient()!;
  if (mode === "full") {
    const { data: photos } = await sb.from("players").select("photo_url").range(0, 4999);
    if (photos) {
      await Promise.all(photos.map((r) => deletePlayerPhotoBlob(String(r.photo_url || ""))));
    }
  }
  await sb.from("bids").delete().neq("id", -1);
  await sb.from("teams").update({ remaining_purse: 10000 }).neq("id", "");
  await sb
    .from("auction_sessions")
    .update({
      active_player_id: null,
      highest_bid: 0,
      highest_team_id: null,
      current_round: 1,
      state: "IDLE",
      last_sold_banner: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", SESSION_ID);
  if (mode === "full") {
    await sb.from("players").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  } else {
    const resetTs = new Date().toISOString();
    await sb
      .from("players")
      .update({
        status: "VERIFIED",
        final_price: null,
        winning_team_id: null,
        round_number: 1,
        updated_at: resetTs,
      })
      .in("status", ["UNSOLD", "UNDER_HAMMER"]);
    await sb
      .from("players")
      .update({
        status: "VERIFIED",
        final_price: null,
        winning_team_id: null,
        round_number: 1,
        updated_at: resetTs,
      })
      .eq("status", "SOLD")
      .gt("final_price", 0);
  }
  emitAuctionUpdate("auction_reset");
}

export async function deletePlayer(playerId: string): Promise<{
  deletedName: string;
  refundedTeamId: string | null;
  refundedAmount: number;
}> {
  assertPersistentWriteAllowed();
  const kind = getBackendKind();
  if (kind === "sqlite") {
    const res = sqliteDb.deletePlayer(playerId);
    return {
      deletedName: res.deletedName,
      refundedTeamId: res.refundedTeamId,
      refundedAmount: res.refundedAmount,
    };
  }
  if (kind === "postgres") {
    return pgDb.deletePlayer(playerId);
  }

  const sb = getSupabaseServerClient()!;
  const { data, error } = await sb.rpc("delete_player", {
    p_session: SESSION_ID,
    p_player: playerId,
  });

  let deletedName = String(data?.deleted_name || "Player");
  let refundedTeamId: string | null = data?.refunded_team_id ? String(data.refunded_team_id) : null;
  let refundedAmount = Number(data?.refunded_amount || 0);
  let photoUrl = String(data?.photo_url || "");

  if (error) {
    if (!/could not find the function|schema cache|42883/i.test(error.message)) {
      throw new Error(error.message);
    }
    const { data: p, error: pErr } = await sb
      .from("players")
      .select("*")
      .eq("id", playerId)
      .maybeSingle();
    if (pErr || !p) throw new Error("Player record not found");

    deletedName = String(p.full_name || "Player");
    photoUrl = String(p.photo_url || "");

    if (p.status === "SOLD" && p.winning_team_id && Number(p.final_price || 0) > 0) {
      const { data: tm } = await sb
        .from("teams")
        .select("remaining_purse")
        .eq("id", p.winning_team_id)
        .single();
      if (tm) {
        await sb
          .from("teams")
          .update({ remaining_purse: Number(tm.remaining_purse) + Number(p.final_price) })
          .eq("id", p.winning_team_id);
        refundedTeamId = String(p.winning_team_id);
        refundedAmount = Number(p.final_price);
      }
    }

    const { data: sess } = await sb
      .from("auction_sessions")
      .select("active_player_id, last_sold_banner")
      .eq("id", SESSION_ID)
      .single();
    const sessPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (sess?.active_player_id === playerId) {
      sessPatch.active_player_id = null;
      sessPatch.highest_bid = 0;
      sessPatch.highest_team_id = null;
      sessPatch.state = "IDLE";
    }
    const banner = sess?.last_sold_banner as { player_id?: string } | null;
    if (banner?.player_id === playerId) {
      sessPatch.last_sold_banner = null;
    }

    await sb.from("bids").delete().eq("player_id", playerId);
    const { error: delPErr } = await sb.from("players").delete().eq("id", playerId);
    if (delPErr) throw new Error(delPErr.message);
    await sb.from("auction_sessions").update(sessPatch).eq("id", SESSION_ID);
  }

  if (photoUrl.includes("/player-photos/")) {
    const objectName = photoUrl.split("/player-photos/").pop();
    if (objectName) {
      await sb.storage.from("player-photos").remove([objectName]).catch(() => {});
    }
  }
  await deletePlayerPhotoBlob(photoUrl);
  await sb
    .from("auction_sessions")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", SESSION_ID);

  emitAuctionUpdate("player_deleted");
  return {
    deletedName,
    refundedTeamId,
    refundedAmount,
  };
}

export async function offloadPhotosToBlob(): Promise<{ migrated: number; skipped: number }> {
  assertPersistentWriteAllowed();
  const kind = getBackendKind();
  if (kind === "postgres") {
    return pgDb.offloadInlinePhotosToBlob();
  }
  if (kind === "supabase") {
    const sb = getSupabaseServerClient()!;
    const { data, error } = await sb
      .from("players")
      .select("id, photo_url")
      .like("photo_url", "data:image/%")
      .range(0, 4999);
    if (error) throw new Error(error.message);
    let migrated = 0;
    let skipped = 0;
    for (const r of data || []) {
      const blobUrl = await uploadPlayerPhotoBlob(String(r.photo_url), String(r.id));
      if (!blobUrl) {
        skipped++;
        continue;
      }
      await sb
        .from("players")
        .update({ photo_url: blobUrl, updated_at: new Date().toISOString() })
        .eq("id", r.id);
      migrated++;
    }
    if (migrated > 0) {
      await sb
        .from("auction_sessions")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", SESSION_ID);
      emitAuctionUpdate("photos_offloaded");
    }
    return { migrated, skipped };
  }
  return { migrated: 0, skipped: 0 };
}

export async function exportFullBackup(): Promise<PortableAuctionBackup> {
  const kind = getBackendKind();
  if (kind === "postgres") {
    return pgDb.exportPortableBackup();
  }
  if (kind === "supabase") {
    const sb = getSupabaseServerClient()!;
    const [sRes, tRes, pRes] = await Promise.all([
      sb.from("auction_sessions").select("*").eq("id", SESSION_ID).single(),
      sb.from("teams").select("*"),
      sb.from("players").select("*").order("lot_number", { ascending: true }).range(0, 4999),
    ]);
    if (sRes.error) throw new Error(sRes.error.message);
    if (tRes.error) throw new Error(tRes.error.message);
    if (pRes.error) throw new Error(pRes.error.message);
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      session: sRes.data as AuctionSessionRecord,
      teams: tRes.data as TeamRecord[],
      players: pRes.data as PlayerRecord[],
    };
  }
  const snap = sqliteDb.getAuctionSnapshot("admin");
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    session: snap.session,
    teams: snap.teams,
    players: snap.players.map((p) => ({
      ...p,
      photo_url: sqliteDb.readUploadAsDataUrl(p.photo_url),
    })),
  };
}

export async function importFullBackup(backup: PortableAuctionBackup): Promise<{
  imported: number;
  skippedDuplicates: number;
}> {
  assertPersistentWriteAllowed();
  const kind = getBackendKind();
  if (kind === "postgres") {
    return pgDb.importPortableBackup(backup);
  }
  if (kind === "supabase") {
    let imported = 0;
    let skippedDuplicates = 0;
    const sb = getSupabaseServerClient()!;
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const { data: teamRows } = await sb.from("teams").select("id, total_purse");
    const validTeams = new Map((teamRows || []).map((t) => [String(t.id), Number(t.total_purse || 10000)]));

    for (const p of backup.players || []) {
      const norm = normalizePhone(p.phone_number || "");
      if (!p.full_name || norm.length < 10) {
        skippedDuplicates++;
        continue;
      }
      const hasValidUuid = Boolean(p.id && uuidRegex.test(String(p.id)));
      const { data: dup } = hasValidUuid
        ? await sb
            .from("players")
            .select("id")
            .or(`id.eq.${String(p.id)},phone_normalized.eq.${norm}`)
            .limit(1)
            .maybeSingle()
        : await sb
            .from("players")
            .select("id")
            .eq("phone_normalized", norm)
            .limit(1)
            .maybeSingle();
      if (dup) {
        skippedDuplicates++;
        continue;
      }
      let photoUrl = String(p.photo_url || "");
      if (photoUrl.startsWith("data:image/")) {
        photoUrl = await resolveSupabasePhotoUrl(sb, photoUrl, p.id);
      }
      const winTeamId =
        p.winning_team_id && validTeams.has(String(p.winning_team_id))
          ? String(p.winning_team_id)
          : null;
      const now = new Date().toISOString();
      const { error } = await sb.from("players").insert({
        ...(hasValidUuid ? { id: String(p.id) } : {}),
        full_name: p.full_name.trim(),
        photo_url: photoUrl,
        building: resolveBuildingOption(String(p.building || "")),
        room_number: p.room_number || "-",
        phone_number: p.phone_number || norm,
        phone_normalized: norm,
        role: p.role || "ALL_ROUNDER",
        batting_style: p.batting_style || "Right-hand",
        bowling_style: p.bowling_style || "Medium",
        bio: (p.bio || "").slice(0, 140),
        base_price: 100,
        final_price: p.final_price ?? null,
        status: p.status || "PENDING",
        winning_team_id: winTeamId,
        round_number: p.round_number || 1,
        created_at: p.created_at || now,
        updated_at: p.updated_at || now,
      });
      if (error) skippedDuplicates++;
      else imported++;
    }

    // Recompute each team's remaining_purse accurately from SOLD players
    const { data: soldRows } = await sb
      .from("players")
      .select("winning_team_id, final_price")
      .eq("status", "SOLD")
      .range(0, 4999);
    const spentByTeam = new Map<string, number>();
    for (const s of soldRows || []) {
      if (s.winning_team_id && s.final_price) {
        const tid = String(s.winning_team_id);
        spentByTeam.set(tid, (spentByTeam.get(tid) ?? 0) + Number(s.final_price));
      }
    }
    for (const [tid, totalPurse] of validTeams.entries()) {
      const rem = Math.max(0, totalPurse - (spentByTeam.get(tid) ?? 0));
      await sb.from("teams").update({ remaining_purse: rem }).eq("id", tid);
    }

    await sb
      .from("auction_sessions")
      .update({
        ...(backup.session
          ? {
              registrations_open: Boolean(backup.session.registrations_open),
              current_round: Math.max(1, Number(backup.session.current_round || 1)),
            }
          : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", SESSION_ID);
    emitAuctionUpdate("backup_restored");
    return { imported, skippedDuplicates };
  }

  return sqliteDb.importBackupRecords(backup);
}

export async function recoverFromLegacyPostgres(sourceUrl?: string): Promise<{
  imported: number;
  skippedDuplicates: number;
}> {
  assertPersistentWriteAllowed();
  const src = sourceUrl?.trim() || pgDb.getLegacyPostgresConnectionString();
  if (!src) {
    throw new Error(
      "No previous Postgres connection string found. Paste the previous Postgres/Neon URL to import records."
    );
  }
  const kind = getBackendKind();
  if (kind === "postgres") {
    return pgDb.migrateFromPostgresSource(src);
  }
  // If current active backend is Supabase or SQLite, read via temporary Postgres pool & restore into active backend
  const { Pool } = await import("pg");
  const isLocal = /localhost|127\.0\.0\.1/i.test(src);
  const srcPool = new Pool({
    connectionString: src,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 3,
    connectionTimeoutMillis: 10000,
  });
  try {
    const pRes = await srcPool.query("SELECT * FROM players ORDER BY lot_number ASC");
    const players: PlayerRecord[] = pRes.rows.map((r) => ({
      id: String(r.id),
      lot_number: Number(r.lot_number),
      full_name: String(r.full_name),
      photo_url: String(r.photo_url),
      building: String(r.building) as PlayerBuildingOption,
      room_number: String(r.room_number || ""),
      phone_number: String(r.phone_number || ""),
      role: String(r.role) as PlayerRole,
      batting_style: String(r.batting_style) as BattingStyle,
      bowling_style: String(r.bowling_style) as BowlingStyle,
      bio: String(r.bio || ""),
      base_price: Number(r.base_price),
      final_price: r.final_price !== null ? Number(r.final_price) : null,
      status: String(r.status) as PlayerStatus,
      winning_team_id: r.winning_team_id ? String(r.winning_team_id) : null,
      round_number: Number(r.round_number || 1),
      created_at: new Date(String(r.created_at)).toISOString(),
      updated_at: new Date(String(r.updated_at)).toISOString(),
    }));
    return await importFullBackup({
      version: 1,
      exportedAt: new Date().toISOString(),
      session: {
        id: SESSION_ID,
        title: "MLV Tournament Cricket Auction",
        organizer: "MLV PG Service & Mess",
        active_player_id: null,
        highest_bid: 0,
        highest_team_id: null,
        current_round: 1,
        state: "IDLE",
        registrations_open: true,
        last_sold_banner: null,
        updated_at: new Date().toISOString(),
      },
      teams: [],
      players,
    });
  } finally {
    await srcPool.end().catch(() => {});
  }
}
