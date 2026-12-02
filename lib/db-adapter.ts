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
  SoldCelebrationBanner,
  TeamRecord,
} from "./auction-types";
import {
  BASE_PRICE,
  BUILDING_CONFIGS,
  getMaxPossibleBid,
  normalizePhone,
  PLAYER_BUILDING_OPTIONS,
} from "./bidding-engine";
import * as sqliteDb from "./server-db";
import { emitAuctionUpdate } from "./sse-bus";
import { getSupabaseServerClient, isSupabaseConfigured } from "./supabase";

const SESSION_ID = "mlv-main-session";

function hasSupabaseBackend(): boolean {
  return isSupabaseConfigured() && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
}

async function getSupabaseSnapshot(scope: "public" | "admin"): Promise<AuctionSnapshot> {
  const sb = getSupabaseServerClient()!;
  const table = scope === "admin" ? "players" : "public_players";

  const [sessionRes, teamsRes, playersRes] = await Promise.all([
    sb.from("auction_sessions").select("*").eq("id", SESSION_ID).single(),
    sb.from("teams").select("*"),
    sb.from(table).select("*").order("lot_number", { ascending: true }),
  ]);

  if (sessionRes.error) throw new Error(sessionRes.error.message);
  if (teamsRes.error) throw new Error(teamsRes.error.message);
  if (playersRes.error) throw new Error(playersRes.error.message);

  const sRow = sessionRes.data;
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
    last_sold_banner: sRow.last_sold_banner || null,
    updated_at: sRow.updated_at,
  };

  const players: PlayerRecord[] = (playersRes.data || []).map((r) => ({
    id: r.id,
    lot_number: Number(r.lot_number),
    full_name: r.full_name,
    photo_url: r.photo_url,
    building: r.building,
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
  for (const p of players) {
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

  return {
    backend: "supabase",
    scope,
    session,
    teams,
    players,
    activePlayer,
    activeBids,
    serverTime: new Date().toISOString(),
  };
}

export async function getSnapshot(scope: "public" | "admin"): Promise<AuctionSnapshot> {
  if (hasSupabaseBackend()) {
    return getSupabaseSnapshot(scope);
  }
  return sqliteDb.getAuctionSnapshot(scope);
}

export async function registerPlayer(
  input: sqliteDb.RegisterPlayerInput,
  options?: { autoApprove?: boolean; bypassClosedGate?: boolean }
): Promise<PlayerRecord> {
  if (!hasSupabaseBackend()) {
    return sqliteDb.registerPlayer(input, options);
  }

  const sb = getSupabaseServerClient()!;
  const fullName = input.full_name.trim();
  const roomNumber = input.room_number.trim();
  const phoneNorm = normalizePhone(input.phone_number);
  if (fullName.length < 2) throw new Error("Full Name is required.");
  if (!input.photo_data_url?.startsWith("data:image/")) {
    throw new Error("Profile photo upload is mandatory.");
  }
  if (!PLAYER_BUILDING_OPTIONS.includes(input.building)) {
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

  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(input.photo_data_url.trim());
  if (!match) throw new Error("Invalid photo upload format.");
  const ext = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
  const mime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  const filePath = `player-${crypto.randomUUID()}.${ext}`;
  const bytes = Buffer.from(match[2], "base64");
  const { error: upErr } = await sb.storage
    .from("player-photos")
    .upload(filePath, bytes, { contentType: mime, upsert: false });
  if (upErr) throw new Error(`Photo upload failed: ${upErr.message}`);
  const { data: urlData } = sb.storage.from("player-photos").getPublicUrl(filePath);

  const { data: inserted, error: insErr } = await sb
    .from("players")
    .insert({
      full_name: fullName,
      photo_url: urlData.publicUrl,
      building: input.building,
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

  if (insErr) throw new Error(insErr.message);
  emitAuctionUpdate("player_registered");
  return inserted as PlayerRecord;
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
  if (!hasSupabaseBackend()) {
    return sqliteDb.adminUpdatePlayer(playerId, patch);
  }

  const sb = getSupabaseServerClient()!;
  const updateBody: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.full_name) updateBody.full_name = patch.full_name.trim();
  if (patch.role) updateBody.role = patch.role;
  if (patch.batting_style) updateBody.batting_style = patch.batting_style;
  if (patch.bowling_style) updateBody.bowling_style = patch.bowling_style;
  if (patch.building) updateBody.building = patch.building;
  if (patch.room_number) updateBody.room_number = patch.room_number.trim();
  if (patch.bio !== undefined) updateBody.bio = patch.bio.trim().slice(0, 140);
  if (patch.status) updateBody.status = patch.status;
  if (patch.phone_number) {
    const norm = normalizePhone(patch.phone_number);
    if (norm.length < 10) throw new Error("Valid 10-digit phone number required.");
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
  emitAuctionUpdate("player_updated");
  return data as PlayerRecord;
}

export async function toggleRegistrations(open: boolean): Promise<boolean> {
  if (!hasSupabaseBackend()) return sqliteDb.toggleRegistrations(open);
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
  if (!hasSupabaseBackend()) {
    sqliteDb.setAuctionPlayState(state);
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
  if (!hasSupabaseBackend()) {
    return sqliteDb.setActivePlayer(playerId, roundNumber);
  }
  const sb = getSupabaseServerClient()!;
  const { data: session } = await sb.from("auction_sessions").select("*").eq("id", SESSION_ID).single();
  if (session?.active_player_id && session.active_player_id !== playerId) {
    await sb
      .from("players")
      .update({ status: session.current_round >= 2 ? "UNSOLD" : "VERIFIED" })
      .eq("id", session.active_player_id)
      .eq("status", "UNDER_HAMMER");
  }
  const { data: p, error: pErr } = await sb.from("players").select("*").eq("id", playerId).single();
  if (pErr || !p) throw new Error("Player not found");
  const nextRound = roundNumber ?? (p.status === "UNSOLD" ? Math.max(2, session?.current_round || 2) : 1);
  await sb.from("bids").delete().eq("player_id", playerId).eq("round_number", nextRound);
  await sb.from("players").update({ status: "UNDER_HAMMER", round_number: nextRound }).eq("id", playerId);
  await sb
    .from("auction_sessions")
    .update({
      active_player_id: playerId,
      highest_bid: 0,
      highest_team_id: null,
      current_round: nextRound,
      state: "LIVE",
      last_sold_banner: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", SESSION_ID);
  emitAuctionUpdate("active_player_changed");
  return p as PlayerRecord;
}

export async function pickRandomNextPlayer(options: {
  roleFilter?: PlayerRole | "ALL";
  fromUnsoldPool?: boolean;
}): Promise<PlayerRecord> {
  if (!hasSupabaseBackend()) {
    return sqliteDb.pickRandomNextPlayer(options);
  }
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
  if (!hasSupabaseBackend()) {
    const res = sqliteDb.placeBid(teamId);
    return { amount: res.amount, teamId: res.teamId };
  }
  const sb = getSupabaseServerClient()!;
  const { data, error } = await sb.rpc("place_bid", { p_session: SESSION_ID, p_team: teamId });
  if (error) throw new Error(error.message);
  emitAuctionUpdate("bid_placed");
  return { amount: Number(data.amount), teamId };
}

export async function undoLastBid(): Promise<{ restoredBid: number }> {
  if (!hasSupabaseBackend()) {
    const r = sqliteDb.undoLastBid();
    return { restoredBid: r.restoredBid };
  }
  const sb = getSupabaseServerClient()!;
  const { data, error } = await sb.rpc("undo_last_bid", { p_session: SESSION_ID });
  if (error) throw new Error(error.message);
  emitAuctionUpdate("bid_undone");
  return { restoredBid: Number(data.restored_bid || 0) };
}

export async function confirmSale(): Promise<SoldCelebrationBanner> {
  if (!hasSupabaseBackend()) {
    return sqliteDb.confirmSale();
  }
  const sb = getSupabaseServerClient()!;
  const { data, error } = await sb.rpc("confirm_sale", { p_session: SESSION_ID });
  if (error) throw new Error(error.message);
  emitAuctionUpdate("player_sold");
  return data as SoldCelebrationBanner;
}

export async function markUnsold(): Promise<void> {
  if (!hasSupabaseBackend()) {
    sqliteDb.markUnsold();
    return;
  }
  const sb = getSupabaseServerClient()!;
  const { data: session } = await sb.from("auction_sessions").select("active_player_id").eq("id", SESSION_ID).single();
  if (!session?.active_player_id) throw new Error("No player on stage.");
  await sb
    .from("players")
    .update({ status: "UNSOLD", winning_team_id: null, final_price: null })
    .eq("id", session.active_player_id);
  await sb
    .from("auction_sessions")
    .update({
      active_player_id: null,
      highest_bid: 0,
      highest_team_id: null,
      state: "IDLE",
      last_sold_banner: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", SESSION_ID);
  emitAuctionUpdate("player_unsold");
}

export async function dismissSoldBanner(): Promise<void> {
  if (!hasSupabaseBackend()) {
    sqliteDb.dismissSoldBanner();
    return;
  }
  const sb = getSupabaseServerClient()!;
  await sb.from("auction_sessions").update({ last_sold_banner: null }).eq("id", SESSION_ID);
  emitAuctionUpdate("banner_dismissed");
}

export async function resetAuction(mode: "soft" | "full"): Promise<void> {
  if (!hasSupabaseBackend()) {
    sqliteDb.resetAuction(mode);
    return;
  }
  const sb = getSupabaseServerClient()!;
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
    await sb
      .from("players")
      .update({ status: "VERIFIED", final_price: null, winning_team_id: null, round_number: 1 })
      .in("status", ["SOLD", "UNSOLD", "UNDER_HAMMER"]);
  }
  emitAuctionUpdate("auction_reset");
}

export async function deletePlayer(playerId: string): Promise<{
  deletedName: string;
  refundedTeamId: string | null;
  refundedAmount: number;
}> {
  if (!hasSupabaseBackend()) {
    const res = sqliteDb.deletePlayer(playerId);
    return {
      deletedName: res.deletedName,
      refundedTeamId: res.refundedTeamId,
      refundedAmount: res.refundedAmount,
    };
  }
  const sb = getSupabaseServerClient()!;
  const { data, error } = await sb.rpc("delete_player", {
    p_session: SESSION_ID,
    p_player: playerId,
  });
  if (error) throw new Error(error.message);

  const photoUrl = String(data?.photo_url || "");
  if (photoUrl.includes("/player-photos/")) {
    const objectName = photoUrl.split("/player-photos/").pop();
    if (objectName) {
      await sb.storage.from("player-photos").remove([objectName]).catch(() => {});
    }
  }

  emitAuctionUpdate("player_deleted");
  return {
    deletedName: String(data?.deleted_name || "Player"),
    refundedTeamId: data?.refunded_team_id ? String(data.refunded_team_id) : null,
    refundedAmount: Number(data?.refunded_amount || 0),
  };
}
