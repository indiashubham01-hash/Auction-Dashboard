import crypto from "node:crypto";
import { Pool, type PoolClient } from "pg";
import type {
  AuctionSessionRecord,
  AuctionSessionState,
  AuctionSnapshot,
  BattingStyle,
  BidRecord,
  BowlingStyle,
  BuildingName,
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
  getNextBidAmount,
  normalizeLegacyBuildingName,
  normalizePhone,
  PLAYER_BUILDING_OPTIONS,
  resolveBuildingOption,
  STARTING_PURSE,
} from "./bidding-engine";
import {
  deletePlayerPhotoBlob,
  parsePhotoDataUrl,
  uploadPlayerPhotoBlob,
} from "./blob-storage";
import type { RegisterPlayerInput } from "./server-db";
import { emitAuctionUpdate } from "./sse-bus";

const SESSION_ID = "mlv-main-session";

export type SnapshotOrUnchanged =
  | ({ unchanged: true; sig: string; serverTime: string })
  | (AuctionSnapshot & { unchanged?: false });

function isDirectPostgresUrl(val: string | undefined): val is string {
  return Boolean(val && /^postgres(ql)?:\/\//i.test(val.trim()));
}

export function getPostgresConnectionString(): string | null {
  const candidates = [
    process.env.PRIMARY_DATABASE_URL,
    process.env.DATABASE_URL_POOLED,
    isDirectPostgresUrl(process.env.PRISMA_DATABASE_URL) ? process.env.PRISMA_DATABASE_URL : undefined,
    process.env.POSTGRES_URL,
    process.env.DATABASE_URL,
    process.env.POSTGRES_PRISMA_URL,
    process.env.POSTGRES_URL_NON_POOLING,
    process.env.NEON_DATABASE_URL,
    process.env.SUPABASE_DB_URL,
  ];
  for (const val of candidates) {
    if (val && val.trim().length > 0) return val.trim();
  }
  return null;
}

export function getLegacyPostgresConnectionString(): string | null {
  const active = getPostgresConnectionString();
  const candidates = [
    process.env.LEGACY_DATABASE_URL,
    process.env.LEGACY_POSTGRES_URL,
    process.env.POSTGRES_URL,
    process.env.DATABASE_URL,
    process.env.POSTGRES_URL_NON_POOLING,
    process.env.DATABASE_URL_UNPOOLED,
  ];
  for (const val of candidates) {
    const trimmed = val?.trim();
    if (trimmed && trimmed !== active) return trimmed;
  }
  return null;
}

export function hasPostgresConnection(): boolean {
  return Boolean(getPostgresConnectionString());
}

/**
 * Strips/normalizes `sslmode=require|prefer|verify-ca` from connection strings so pg-connection-string
 * does not spam stderr SSL warnings on every Vercel cold start while still keeping TLS enabled via Pool `ssl`.
 */
function buildPoolConfig(rawUrl: string) {
  const isLocal = /localhost|127\.0\.0\.1/i.test(rawUrl) || /sslmode=disable/i.test(rawUrl);
  let connectionString = rawUrl;
  try {
    const u = new URL(rawUrl);
    const mode = u.searchParams.get("sslmode");
    if (mode && ["prefer", "require", "verify-ca"].includes(mode.toLowerCase())) {
      u.searchParams.delete("sslmode");
      connectionString = u.toString();
    }
  } catch {}
  return {
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 6,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 10000,
  };
}

declare global {
  var __mlvPgPool: Pool | undefined;
  var __mlvPgConnString: string | undefined;
  var __mlvPgSchemaPromise: Promise<void> | undefined;
}

function getPool(): Pool {
  const conn = getPostgresConnectionString();
  if (!conn) {
    throw new Error("PostgreSQL connection string is not configured.");
  }
  if (!globalThis.__mlvPgPool || globalThis.__mlvPgConnString !== conn) {
    globalThis.__mlvPgPool = new Pool(buildPoolConfig(conn));
    globalThis.__mlvPgConnString = conn;
    globalThis.__mlvPgSchemaPromise = undefined;
  }
  return globalThis.__mlvPgPool;
}

export async function ensurePostgresSchema(): Promise<void> {
  if (!globalThis.__mlvPgSchemaPromise) {
    globalThis.__mlvPgSchemaPromise = (async () => {
      const pool = getPool();
      const client = await pool.connect();
      try {
        await client.query("BEGIN;");
        await client.query("SELECT pg_advisory_xact_lock(7741029);");
        await client.query(`
          DO $$ BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'player_role') THEN
              CREATE TYPE player_role AS ENUM ('BATSMAN','BOWLER','ALL_ROUNDER','WICKET_KEEPER');
            END IF;
          EXCEPTION WHEN duplicate_object THEN NULL; END $$;

          DO $$ BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'player_status') THEN
              CREATE TYPE player_status AS ENUM ('PENDING','VERIFIED','UNDER_HAMMER','SOLD','UNSOLD','REJECTED');
            END IF;
          EXCEPTION WHEN duplicate_object THEN NULL; END $$;

          CREATE TABLE IF NOT EXISTS teams (
            id TEXT PRIMARY KEY,
            slug TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL UNIQUE,
            short_code TEXT NOT NULL,
            badge_color TEXT NOT NULL,
            crest_url TEXT NOT NULL,
            total_purse INTEGER NOT NULL DEFAULT 10000,
            remaining_purse INTEGER NOT NULL DEFAULT 10000,
            min_squad_size SMALLINT NOT NULL DEFAULT 11,
            max_squad_size SMALLINT NOT NULL DEFAULT 15,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );

          CREATE TABLE IF NOT EXISTS players (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            lot_number INTEGER GENERATED BY DEFAULT AS IDENTITY UNIQUE,
            full_name TEXT NOT NULL,
            photo_url TEXT NOT NULL,
            building TEXT NOT NULL,
            room_number TEXT NOT NULL,
            phone_number TEXT NOT NULL,
            phone_normalized TEXT NOT NULL UNIQUE,
            role player_role NOT NULL,
            batting_style TEXT NOT NULL DEFAULT 'Right-hand',
            bowling_style TEXT NOT NULL DEFAULT 'Medium',
            bio TEXT NOT NULL DEFAULT '',
            base_price INTEGER NOT NULL DEFAULT 100 CHECK (base_price = 100),
            final_price INTEGER,
            status player_status NOT NULL DEFAULT 'PENDING',
            winning_team_id TEXT REFERENCES teams(id),
            round_number INTEGER NOT NULL DEFAULT 1,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );

          CREATE TABLE IF NOT EXISTS auction_sessions (
            id TEXT PRIMARY KEY DEFAULT 'mlv-main-session',
            title TEXT NOT NULL DEFAULT 'MLV Tournament Cricket Auction',
            organizer TEXT NOT NULL DEFAULT 'MLV PG Service & Mess',
            active_player_id UUID REFERENCES players(id) ON DELETE SET NULL,
            highest_bid INTEGER NOT NULL DEFAULT 0,
            highest_team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
            current_round INTEGER NOT NULL DEFAULT 1,
            state TEXT NOT NULL DEFAULT 'IDLE' CHECK (state IN ('IDLE','LIVE','PAUSED')),
            registrations_open BOOLEAN NOT NULL DEFAULT TRUE,
            last_sold_banner JSONB,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );

          CREATE TABLE IF NOT EXISTS bids (
            id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
            session_id TEXT NOT NULL REFERENCES auction_sessions(id) ON DELETE CASCADE,
            player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
            team_id TEXT NOT NULL REFERENCES teams(id),
            amount INTEGER NOT NULL CHECK (amount >= 100 AND amount % 100 = 0),
            round_number INTEGER NOT NULL DEFAULT 1,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );

          CREATE INDEX IF NOT EXISTS players_status_idx ON players(status, lot_number);
          CREATE INDEX IF NOT EXISTS bids_player_round_idx ON bids(player_id, round_number, id DESC);
        `);

        for (const cfg of BUILDING_CONFIGS) {
          await client.query(
            `INSERT INTO teams (
              id, slug, name, short_code, badge_color, crest_url,
              total_purse, remaining_purse, min_squad_size, max_squad_size
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $7, 11, 15)
            ON CONFLICT (id) DO UPDATE SET
              slug = EXCLUDED.slug,
              name = EXCLUDED.name,
              short_code = EXCLUDED.short_code,
              crest_url = EXCLUDED.crest_url`,
            [
              cfg.id,
              cfg.slug,
              cfg.name,
              cfg.short_code,
              cfg.badge_color,
              cfg.crest_url,
              STARTING_PURSE,
            ]
          );
        }

        await client.query(`
          UPDATE players SET building = CASE building
            WHEN 'New Building' THEN 'Kartikeya Niwas'
            WHEN 'Mess Building' THEN 'Shankar Niwas'
            ELSE building
          END
          WHERE building IN ('New Building', 'Mess Building');
        `);

        await client.query(
          `INSERT INTO auction_sessions (id, title, organizer, state, registrations_open)
           VALUES ($1, 'MLV Tournament Cricket Auction', 'MLV PG Service & Mess', 'IDLE', TRUE)
           ON CONFLICT (id) DO NOTHING`,
          [SESSION_ID]
        );

        await client.query("COMMIT;");
      } catch (err) {
        try {
          await client.query("ROLLBACK;");
        } catch {}
        globalThis.__mlvPgSchemaPromise = undefined;
        throw err;
      } finally {
        client.release();
      }
    })();
  }
  await globalThis.__mlvPgSchemaPromise;
}

async function withWriteTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  await ensurePostgresSchema();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN;");
    const out = await fn(client);
    await client.query("COMMIT;");
    return out;
  } catch (err) {
    try {
      await client.query("ROLLBACK;");
    } catch {}
    throw err;
  } finally {
    client.release();
  }
}

async function persistPhotoForPostgres(dataUrl: string, playerIdHint?: string): Promise<string> {
  const parsed = parsePhotoDataUrl(dataUrl);
  const blobUrl = await uploadPlayerPhotoBlob(parsed.dataUrl, playerIdHint);
  return blobUrl || parsed.dataUrl;
}

function mapPlayerRow(row: Record<string, unknown>, includePrivate: boolean): PlayerRecord {
  const id = String(row.id);
  const rawPhoto = String(row.photo_url || "");
  const updatedMs = new Date(String(row.updated_at)).getTime() || 1;
  // Never emit huge base64 strings inside snapshot payloads; stream them once via cached photo endpoint
  const safePhotoUrl = rawPhoto.startsWith("data:")
    ? `/api/players/${id}/photo?v=${updatedMs}`
    : rawPhoto;

  const base: PlayerRecord = {
    id,
    lot_number: Number(row.lot_number),
    full_name: String(row.full_name),
    photo_url: safePhotoUrl,
    building: resolveBuildingOption(String(row.building || "")),
    role: String(row.role) as PlayerRole,
    batting_style: String(row.batting_style) as BattingStyle,
    bowling_style: String(row.bowling_style) as BowlingStyle,
    bio: String(row.bio || ""),
    base_price: Number(row.base_price),
    final_price:
      row.final_price === null || row.final_price === undefined ? null : Number(row.final_price),
    status: String(row.status) as PlayerStatus,
    winning_team_id: row.winning_team_id ? String(row.winning_team_id) : null,
    round_number: Number(row.round_number || 1),
    created_at: new Date(String(row.created_at)).toISOString(),
    updated_at: new Date(String(row.updated_at)).toISOString(),
  };
  if (includePrivate) {
    base.room_number = String(row.room_number || "");
    base.phone_number = String(row.phone_number || "");
  }
  return base;
}

async function computeSignature(pool: Pool): Promise<string> {
  const res = await pool.query(
    `SELECT
       COALESCE((SELECT FLOOR(EXTRACT(EPOCH FROM updated_at) * 1000)::text FROM auction_sessions WHERE id = $1), '0')
       || '|' ||
       COALESCE((SELECT COUNT(*)::text || ':' || COALESCE(MAX(FLOOR(EXTRACT(EPOCH FROM updated_at) * 1000))::text, '0') FROM players), '0:0')
       AS sig`,
    [SESSION_ID]
  );
  return String(res.rows[0]?.sig || "0|0:0");
}

export async function getAuctionSnapshot(
  scope: "public" | "admin",
  clientSig?: string
): Promise<SnapshotOrUnchanged> {
  await ensurePostgresSchema();
  const pool = getPool();

  const currentSig = await computeSignature(pool);
  if (clientSig && clientSig === currentSig) {
    return {
      unchanged: true,
      sig: currentSig,
      serverTime: new Date().toISOString(),
    };
  }

  const includePrivate = scope === "admin";
  // Rewrite data:image/... strings directly in SQL so large base64 blobs never leave Postgres during polls
  const playerSelect = `
    SELECT
      id,
      lot_number,
      full_name,
      CASE
        WHEN photo_url LIKE 'data:%' THEN '/api/players/' || id::text || '/photo?v=' || FLOOR(EXTRACT(EPOCH FROM updated_at) * 1000)::bigint::text
        ELSE photo_url
      END AS photo_url,
      building,
      ${includePrivate ? "room_number, phone_number," : ""}
      role,
      batting_style,
      bowling_style,
      bio,
      base_price,
      final_price,
      status,
      winning_team_id,
      round_number,
      created_at,
      updated_at
    FROM players
    ORDER BY lot_number ASC
  `;

  const [sessionRes, teamsRes, playersRes] = await Promise.all([
    pool.query("SELECT * FROM auction_sessions WHERE id = $1", [SESSION_ID]),
    pool.query("SELECT * FROM teams"),
    pool.query(playerSelect),
  ]);

  const sRow = sessionRes.rows[0];
  if (!sRow) throw new Error("Auction session record not initialized.");

  let banner = (sRow.last_sold_banner as SoldCelebrationBanner | null) ?? null;
  if (banner?.player_photo_url?.startsWith("data:") && banner.player_id) {
    banner = { ...banner, player_photo_url: `/api/players/${banner.player_id}/photo` };
  }

  const session: AuctionSessionRecord = {
    id: String(sRow.id),
    title: String(sRow.title),
    organizer: String(sRow.organizer),
    active_player_id: sRow.active_player_id ? String(sRow.active_player_id) : null,
    highest_bid: Number(sRow.highest_bid || 0),
    highest_team_id: sRow.highest_team_id ? String(sRow.highest_team_id) : null,
    current_round: Number(sRow.current_round || 1),
    state: String(sRow.state) as AuctionSessionState,
    registrations_open: Boolean(sRow.registrations_open),
    last_sold_banner: banner,
    updated_at: new Date(String(sRow.updated_at)).toISOString(),
  };

  const players = playersRes.rows.map((r) => mapPlayerRow(r, includePrivate));

  const soldCounts = new Map<string, number>();
  for (const p of players) {
    if (p.status === "SOLD" && p.winning_team_id) {
      soldCounts.set(p.winning_team_id, (soldCounts.get(p.winning_team_id) ?? 0) + 1);
    }
  }

  const orderIndex = new Map(BUILDING_CONFIGS.map((c, idx) => [c.id, idx]));
  const teams: TeamRecord[] = teamsRes.rows
    .map((r) => {
      const id = String(r.id);
      const playersBought = soldCounts.get(id) ?? 0;
      const remaining = Number(r.remaining_purse);
      const minSq = Number(r.min_squad_size);
      const maxSq = Number(r.max_squad_size);
      return {
        id,
        slug: String(r.slug),
        name: String(r.name) as BuildingName,
        short_code: String(r.short_code),
        badge_color: String(r.badge_color),
        crest_url: String(r.crest_url),
        total_purse: Number(r.total_purse),
        remaining_purse: remaining,
        min_squad_size: minSq,
        max_squad_size: maxSq,
        players_bought: playersBought,
        max_possible_bid: getMaxPossibleBid(remaining, playersBought, minSq, maxSq),
        created_at: new Date(String(r.created_at)).toISOString(),
      };
    })
    .sort((a, b) => (orderIndex.get(a.id) ?? 99) - (orderIndex.get(b.id) ?? 99));

  const activePlayer = session.active_player_id
    ? players.find((p) => p.id === session.active_player_id) || null
    : null;

  let activeBids: BidRecord[] = [];
  if (session.active_player_id) {
    const bidsRes = await pool.query(
      `SELECT b.*, t.name AS team_name
       FROM bids b
       JOIN teams t ON t.id = b.team_id
       WHERE b.player_id = $1 AND b.round_number = $2
       ORDER BY b.id DESC`,
      [session.active_player_id, session.current_round]
    );
    activeBids = bidsRes.rows.map((b) => ({
      id: Number(b.id),
      player_id: String(b.player_id),
      team_id: String(b.team_id),
      team_name: String(b.team_name || b.team_id),
      amount: Number(b.amount),
      round_number: Number(b.round_number),
      created_at: new Date(String(b.created_at)).toISOString(),
    }));
  }

  return {
    backend: "postgres",
    persistent: true,
    sig: currentSig,
    scope,
    session,
    teams,
    players,
    activePlayer,
    activeBids,
    serverTime: new Date().toISOString(),
  };
}

export async function getPlayerPhotoById(playerId: string): Promise<string | null> {
  await ensurePostgresSchema();
  const res = await getPool().query("SELECT photo_url FROM players WHERE id = $1 LIMIT 1", [
    playerId,
  ]);
  return res.rows[0]?.photo_url ? String(res.rows[0].photo_url) : null;
}

export async function registerPlayer(
  input: RegisterPlayerInput,
  options?: { autoApprove?: boolean; bypassClosedGate?: boolean }
): Promise<PlayerRecord> {
  const fullName = input.full_name.trim();
  const roomNumber = input.room_number.trim();
  const phoneNormalized = normalizePhone(input.phone_number);
  const bio = (input.bio || "").trim().slice(0, 140);

  if (fullName.length < 2) throw new Error("Full Name is required.");
  if (!input.photo_data_url?.startsWith("data:image/")) {
    throw new Error("Profile photo upload is mandatory.");
  }
  const resolvedBuilding = normalizeLegacyBuildingName(String(input.building || "")) as PlayerBuildingOption;
  if (!PLAYER_BUILDING_OPTIONS.includes(resolvedBuilding)) {
    throw new Error("Please select your Hostel / Building option.");
  }
  if (!roomNumber) throw new Error("Room number is required.");
  if (phoneNormalized.length < 10) {
    throw new Error("Valid 10-digit mobile phone number is required.");
  }

  const playerId = crypto.randomUUID();
  const persistedPhotoUrl = await persistPhotoForPostgres(input.photo_data_url, playerId);

  let player: PlayerRecord;
  try {
    player = await withWriteTransaction(async (client) => {
      const sess = await client.query(
        "SELECT registrations_open FROM auction_sessions WHERE id = $1 FOR UPDATE",
        [SESSION_ID]
      );
      const sRow = sess.rows[0];
      if (!options?.bypassClosedGate && !sRow?.registrations_open) {
        throw new Error("Player registrations are currently closed by the Admin.");
      }

      const dup = await client.query(
        "SELECT id, full_name FROM players WHERE phone_normalized = $1 LIMIT 1",
        [phoneNormalized]
      );
      if (dup.rows.length > 0) {
        throw new Error(
          `Phone number is already registered (${dup.rows[0].full_name}). Duplicate entries are blocked.`
        );
      }

      const status: PlayerStatus = options?.autoApprove ? "VERIFIED" : "PENDING";

      const ins = await client.query(
        `INSERT INTO players (
          id, full_name, photo_url, building, room_number,
          phone_number, phone_normalized, role, batting_style, bowling_style,
          bio, base_price, final_price, status, winning_team_id, round_number
        ) VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8::player_role, $9, $10,
          $11, $12, NULL, $13::player_status, NULL, 1
        ) RETURNING *`,
        [
          playerId,
          fullName,
          persistedPhotoUrl,
          resolvedBuilding,
          roomNumber,
          input.phone_number.trim(),
          phoneNormalized,
          input.role,
          input.batting_style,
          input.bowling_style,
          bio,
          BASE_PRICE,
          status,
        ]
      );

      await client.query("UPDATE auction_sessions SET updated_at = NOW() WHERE id = $1", [SESSION_ID]);
      return mapPlayerRow(ins.rows[0], true);
    });
  } catch (err) {
    await deletePlayerPhotoBlob(persistedPhotoUrl);
    throw err;
  }

  emitAuctionUpdate("player_registered");
  return player;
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
  const newPhotoUrl =
    patch.photo_data_url && patch.photo_data_url.startsWith("data:image/")
      ? await persistPhotoForPostgres(patch.photo_data_url, playerId)
      : null;

  let oldPhotoToDelete: string | null = null;
  let updated: PlayerRecord;
  try {
    updated = await withWriteTransaction(async (client) => {
      const existingRes = await client.query("SELECT * FROM players WHERE id = $1 FOR UPDATE", [
        playerId,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) throw new Error("Player record not found.");

      const currentStatus = String(existing.status) as PlayerStatus;
      if (currentStatus === "UNDER_HAMMER" && patch.status && patch.status !== "UNDER_HAMMER") {
        throw new Error(
          "Cannot change status of the active player currently on stage; use Confirm SOLD or Mark UNSOLD."
        );
      }

      const nextPhone = patch.phone_number ? patch.phone_number.trim() : String(existing.phone_number);
      const nextNorm = normalizePhone(nextPhone);
      if (nextNorm.length < 10) {
        throw new Error("Valid 10-digit phone number required.");
      }
      const dup = await client.query(
        "SELECT id FROM players WHERE phone_normalized = $1 AND id <> $2 LIMIT 1",
        [nextNorm, playerId]
      );
      if (dup.rows.length > 0) {
        throw new Error("Another player already uses this phone number.");
      }

      const resolvedPatchBuilding = patch.building
        ? (normalizeLegacyBuildingName(String(patch.building)) as PlayerBuildingOption)
        : undefined;
      if (resolvedPatchBuilding && !PLAYER_BUILDING_OPTIONS.includes(resolvedPatchBuilding)) {
        throw new Error("Please select a valid Hostel / Building option.");
      }

      const nextPhoto = newPhotoUrl || String(existing.photo_url);
      if (newPhotoUrl && String(existing.photo_url) !== newPhotoUrl) {
        oldPhotoToDelete = String(existing.photo_url);
      }

      const res = await client.query(
        `UPDATE players SET
          full_name = $1,
          role = $2::player_role,
          batting_style = $3,
          bowling_style = $4,
          building = $5,
          room_number = $6,
          phone_number = $7,
          phone_normalized = $8,
          bio = $9,
          status = $10::player_status,
          photo_url = $11,
          updated_at = NOW()
        WHERE id = $12
        RETURNING *`,
        [
          patch.full_name?.trim() || String(existing.full_name),
          patch.role || String(existing.role),
          patch.batting_style || String(existing.batting_style),
          patch.bowling_style || String(existing.bowling_style),
          resolvedPatchBuilding || resolveBuildingOption(String(existing.building || "")),
          patch.room_number?.trim() || String(existing.room_number),
          nextPhone,
          nextNorm,
          patch.bio !== undefined ? patch.bio.trim().slice(0, 140) : String(existing.bio || ""),
          patch.status || currentStatus,
          nextPhoto,
          playerId,
        ]
      );

      await client.query("UPDATE auction_sessions SET updated_at = NOW() WHERE id = $1", [SESSION_ID]);
      return mapPlayerRow(res.rows[0], true);
    });
  } catch (err) {
    await deletePlayerPhotoBlob(newPhotoUrl);
    throw err;
  }

  await deletePlayerPhotoBlob(oldPhotoToDelete);
  emitAuctionUpdate("player_updated");
  return updated;
}

export async function toggleRegistrations(open: boolean): Promise<boolean> {
  await withWriteTransaction(async (client) => {
    await client.query(
      "UPDATE auction_sessions SET registrations_open = $1, updated_at = NOW() WHERE id = $2",
      [open, SESSION_ID]
    );
  });
  emitAuctionUpdate("registrations_toggled");
  return open;
}

export async function setAuctionPlayState(state: "LIVE" | "PAUSED"): Promise<void> {
  await withWriteTransaction(async (client) => {
    const sess = await client.query(
      "SELECT active_player_id FROM auction_sessions WHERE id = $1 FOR UPDATE",
      [SESSION_ID]
    );
    if (state === "LIVE" && !sess.rows[0]?.active_player_id) {
      throw new Error("Select a player onto the auction stage before going LIVE.");
    }
    await client.query("UPDATE auction_sessions SET state = $1, updated_at = NOW() WHERE id = $2", [
      state,
      SESSION_ID,
    ]);
  });
  emitAuctionUpdate("state_changed");
}

export async function setActivePlayer(
  playerId: string,
  roundNumber?: number
): Promise<PlayerRecord> {
  const active = await withWriteTransaction(async (client) => {
    const sessRes = await client.query("SELECT * FROM auction_sessions WHERE id = $1 FOR UPDATE", [
      SESSION_ID,
    ]);
    const sRow = sessRes.rows[0];
    const prevId = sRow?.active_player_id ? String(sRow.active_player_id) : null;
    const prevRound = Number(sRow?.current_round || 1);

    if (prevId && prevId !== playerId) {
      await client.query(
        "UPDATE players SET status = $1::player_status, updated_at = NOW() WHERE id = $2 AND status = 'UNDER_HAMMER'",
        [prevRound >= 2 ? "UNSOLD" : "VERIFIED", prevId]
      );
    }

    const pRes = await client.query("SELECT * FROM players WHERE id = $1 FOR UPDATE", [playerId]);
    const pRow = pRes.rows[0];
    if (!pRow) throw new Error("Selected player not found.");

    const curStatus = String(pRow.status) as PlayerStatus;
    if (curStatus === "SOLD") throw new Error("Player is already SOLD.");
    if (curStatus === "PENDING" || curStatus === "REJECTED") {
      throw new Error("Player must be approved into the Verified Auction Pool first.");
    }

    const targetRound = roundNumber ?? (curStatus === "UNSOLD" ? Math.max(2, prevRound) : 1);

    await client.query("DELETE FROM bids WHERE player_id = $1 AND round_number = $2", [
      playerId,
      targetRound,
    ]);
    const updatedRes = await client.query(
      "UPDATE players SET status = 'UNDER_HAMMER'::player_status, round_number = $1, updated_at = NOW() WHERE id = $2 RETURNING *",
      [targetRound, playerId]
    );
    await client.query(
      `UPDATE auction_sessions
       SET active_player_id = $1, highest_bid = 0, highest_team_id = NULL,
           current_round = $2, state = 'LIVE', last_sold_banner = NULL, updated_at = NOW()
       WHERE id = $3`,
      [playerId, targetRound, SESSION_ID]
    );

    return mapPlayerRow(updatedRes.rows[0], true);
  });

  emitAuctionUpdate("active_player_changed");
  return active;
}

export async function pickRandomNextPlayer(options: {
  roleFilter?: PlayerRole | "ALL";
  fromUnsoldPool?: boolean;
}): Promise<PlayerRecord> {
  await ensurePostgresSchema();
  const targetStatus: PlayerStatus = options.fromUnsoldPool ? "UNSOLD" : "VERIFIED";
  const res =
    options.roleFilter && options.roleFilter !== "ALL"
      ? await getPool().query("SELECT id FROM players WHERE status = $1 AND role = $2", [
          targetStatus,
          options.roleFilter,
        ])
      : await getPool().query("SELECT id FROM players WHERE status = $1", [targetStatus]);

  if (res.rows.length === 0) {
    throw new Error(
      options.fromUnsoldPool
        ? "No matching players left in the Unsold Pool."
        : "No matching verified players left in the auction queue."
    );
  }
  const chosen = res.rows[Math.floor(Math.random() * res.rows.length)];
  return setActivePlayer(String(chosen.id), options.fromUnsoldPool ? 2 : 1);
}

export async function placeBid(teamId: string): Promise<{ amount: number; teamId: string }> {
  const result = await withWriteTransaction(async (client) => {
    const sessRes = await client.query("SELECT * FROM auction_sessions WHERE id = $1 FOR UPDATE", [
      SESSION_ID,
    ]);
    const sRow = sessRes.rows[0];
    const activePlayerId = sRow?.active_player_id ? String(sRow.active_player_id) : null;
    const state = String(sRow?.state || "IDLE") as AuctionSessionState;
    const highestBid = Number(sRow?.highest_bid || 0);
    const highestTeamId = sRow?.highest_team_id ? String(sRow.highest_team_id) : null;
    const round = Number(sRow?.current_round || 1);

    if (!activePlayerId || state !== "LIVE") {
      throw new Error("Auction stage is not LIVE for bidding.");
    }
    if (highestTeamId === teamId) {
      throw new Error("Your building is already the highest bidder.");
    }

    const nextAmount = getNextBidAmount(highestBid, Boolean(highestTeamId));

    const teamRes = await client.query("SELECT * FROM teams WHERE id = $1 FOR UPDATE", [teamId]);
    const tRow = teamRes.rows[0];
    if (!tRow) throw new Error("Participating building not found.");

    const remainingPurse = Number(tRow.remaining_purse);
    const minSquad = Number(tRow.min_squad_size);
    const maxSquad = Number(tRow.max_squad_size);

    const cntRes = await client.query(
      "SELECT COUNT(*) AS cnt FROM players WHERE winning_team_id = $1 AND status = 'SOLD'",
      [teamId]
    );
    const playersBought = Number(cntRes.rows[0]?.cnt || 0);

    if (playersBought >= maxSquad) {
      throw new Error(`Squad limit reached (${maxSquad}/${maxSquad} players).`);
    }

    const maxPossible = getMaxPossibleBid(remainingPurse, playersBought, minSquad, maxSquad);
    if (nextAmount > maxPossible) {
      throw new Error(
        `Bid of ${nextAmount} pts exceeds your Max Possible Bid (${maxPossible} pts remaining after minimum ${minSquad}-player reserve).`
      );
    }

    await client.query(
      "INSERT INTO bids (session_id, player_id, team_id, amount, round_number) VALUES ($1, $2, $3, $4, $5)",
      [SESSION_ID, activePlayerId, teamId, nextAmount, round]
    );
    await client.query(
      "UPDATE auction_sessions SET highest_bid = $1, highest_team_id = $2, last_sold_banner = NULL, updated_at = NOW() WHERE id = $3",
      [nextAmount, teamId, SESSION_ID]
    );

    return { amount: nextAmount, teamId };
  });

  emitAuctionUpdate("bid_placed");
  return result;
}

export async function undoLastBid(): Promise<{ restoredBid: number }> {
  const result = await withWriteTransaction(async (client) => {
    const sessRes = await client.query("SELECT * FROM auction_sessions WHERE id = $1 FOR UPDATE", [
      SESSION_ID,
    ]);
    const sRow = sessRes.rows[0];
    const activePlayerId = sRow?.active_player_id ? String(sRow.active_player_id) : null;
    const round = Number(sRow?.current_round || 1);
    if (!activePlayerId) throw new Error("No player currently on stage.");

    const lastRes = await client.query(
      "SELECT id FROM bids WHERE session_id = $1 AND player_id = $2 AND round_number = $3 ORDER BY id DESC LIMIT 1",
      [SESSION_ID, activePlayerId, round]
    );
    const lastBid = lastRes.rows[0];
    if (!lastBid) throw new Error("No bids to undo for the current player.");

    await client.query("DELETE FROM bids WHERE id = $1", [lastBid.id]);

    const prevRes = await client.query(
      "SELECT team_id, amount FROM bids WHERE session_id = $1 AND player_id = $2 AND round_number = $3 ORDER BY id DESC LIMIT 1",
      [SESSION_ID, activePlayerId, round]
    );
    const prevBid = prevRes.rows[0];
    const restoredBid = prevBid ? Number(prevBid.amount) : 0;
    const restoredTeamId = prevBid ? String(prevBid.team_id) : null;

    await client.query(
      "UPDATE auction_sessions SET highest_bid = $1, highest_team_id = $2, updated_at = NOW() WHERE id = $3",
      [restoredBid, restoredTeamId, SESSION_ID]
    );

    return { restoredBid };
  });

  emitAuctionUpdate("bid_undone");
  return result;
}

export async function confirmSale(): Promise<SoldCelebrationBanner> {
  const banner = await withWriteTransaction(async (client) => {
    const sessRes = await client.query("SELECT * FROM auction_sessions WHERE id = $1 FOR UPDATE", [
      SESSION_ID,
    ]);
    const sRow = sessRes.rows[0];
    const activePlayerId = sRow?.active_player_id ? String(sRow.active_player_id) : null;
    const highestBid = Number(sRow?.highest_bid || 0);
    const highestTeamId = sRow?.highest_team_id ? String(sRow.highest_team_id) : null;

    if (!activePlayerId || !highestTeamId || highestBid < BASE_PRICE) {
      throw new Error("A player must receive at least one valid bid before confirming SOLD.");
    }

    const pRes = await client.query("SELECT * FROM players WHERE id = $1 FOR UPDATE", [
      activePlayerId,
    ]);
    const tRes = await client.query("SELECT * FROM teams WHERE id = $1 FOR UPDATE", [
      highestTeamId,
    ]);
    const pRow = pRes.rows[0];
    const tRow = tRes.rows[0];
    if (!pRow || !tRow) throw new Error("Active player or team not found.");

    const remainingPurse = Number(tRow.remaining_purse);
    const maxSquad = Number(tRow.max_squad_size);
    const cntRes = await client.query(
      "SELECT COUNT(*) AS cnt FROM players WHERE winning_team_id = $1 AND status = 'SOLD'",
      [highestTeamId]
    );
    if (Number(cntRes.rows[0]?.cnt || 0) >= maxSquad) {
      throw new Error("Winning squad already full.");
    }
    if (remainingPurse < highestBid) {
      throw new Error("Winning building does not have enough points left.");
    }

    await client.query("UPDATE teams SET remaining_purse = remaining_purse - $1 WHERE id = $2", [
      highestBid,
      highestTeamId,
    ]);
    await client.query(
      "UPDATE players SET status = 'SOLD'::player_status, final_price = $1, winning_team_id = $2, updated_at = NOW() WHERE id = $3",
      [highestBid, highestTeamId, activePlayerId]
    );

    const rawPhoto = String(pRow.photo_url || "");
    const safeBannerPhoto = rawPhoto.startsWith("data:")
      ? `/api/players/${activePlayerId}/photo`
      : rawPhoto;

    const soldBanner: SoldCelebrationBanner = {
      id: crypto.randomUUID(),
      player_id: activePlayerId,
      player_name: String(pRow.full_name),
      player_photo_url: safeBannerPhoto,
      player_role: String(pRow.role) as PlayerRole,
      lot_number: Number(pRow.lot_number),
      team_id: highestTeamId,
      team_name: String(tRow.name),
      team_crest_url: String(tRow.crest_url),
      final_price: highestBid,
      confirmed_at: new Date().toISOString(),
    };

    await client.query(
      `UPDATE auction_sessions
       SET active_player_id = NULL, highest_bid = 0, highest_team_id = NULL,
           state = 'IDLE', last_sold_banner = $1::jsonb, updated_at = NOW()
       WHERE id = $2`,
      [JSON.stringify(soldBanner), SESSION_ID]
    );

    return soldBanner;
  });

  emitAuctionUpdate("player_sold");
  return banner;
}

export async function markUnsold(): Promise<void> {
  await withWriteTransaction(async (client) => {
    const sessRes = await client.query(
      "SELECT active_player_id FROM auction_sessions WHERE id = $1 FOR UPDATE",
      [SESSION_ID]
    );
    const activePlayerId = sessRes.rows[0]?.active_player_id
      ? String(sessRes.rows[0].active_player_id)
      : null;
    if (!activePlayerId) throw new Error("No player currently on stage.");

    await client.query(
      "UPDATE players SET status = 'UNSOLD'::player_status, winning_team_id = NULL, final_price = NULL, updated_at = NOW() WHERE id = $1",
      [activePlayerId]
    );
    await client.query(
      `UPDATE auction_sessions
       SET active_player_id = NULL, highest_bid = 0, highest_team_id = NULL,
           state = 'IDLE', last_sold_banner = NULL, updated_at = NOW()
       WHERE id = $1`,
      [SESSION_ID]
    );
  });
  emitAuctionUpdate("player_unsold");
}

export async function dismissSoldBanner(): Promise<void> {
  await withWriteTransaction(async (client) => {
    await client.query(
      "UPDATE auction_sessions SET last_sold_banner = NULL, updated_at = NOW() WHERE id = $1",
      [SESSION_ID]
    );
  });
  emitAuctionUpdate("banner_dismissed");
}

export async function resetAuction(mode: "soft" | "full"): Promise<void> {
  const blobUrlsToDelete: string[] = [];
  await withWriteTransaction(async (client) => {
    if (mode === "full") {
      const photos = await client.query("SELECT photo_url FROM players");
      for (const r of photos.rows) {
        if (r.photo_url) blobUrlsToDelete.push(String(r.photo_url));
      }
    }
    await client.query("DELETE FROM bids");
    await client.query("UPDATE teams SET remaining_purse = total_purse");
    await client.query(
      `UPDATE auction_sessions
       SET active_player_id = NULL, highest_bid = 0, highest_team_id = NULL,
           current_round = 1, state = 'IDLE', last_sold_banner = NULL, updated_at = NOW()
       WHERE id = $1`,
      [SESSION_ID]
    );
    if (mode === "full") {
      await client.query("DELETE FROM players");
    } else {
      await client.query(
        `UPDATE players
         SET status = 'VERIFIED'::player_status, final_price = NULL, winning_team_id = NULL, round_number = 1, updated_at = NOW()
         WHERE status IN ('UNSOLD', 'UNDER_HAMMER')
            OR (status = 'SOLD' AND COALESCE(final_price, 0) > 0)`
      );
    }
  });
  await Promise.all(blobUrlsToDelete.map((u) => deletePlayerPhotoBlob(u)));
  emitAuctionUpdate("auction_reset");
}

export async function deletePlayer(playerId: string): Promise<{
  deletedName: string;
  refundedTeamId: string | null;
  refundedAmount: number;
}> {
  const result = await withWriteTransaction(async (client) => {
    const pRes = await client.query("SELECT * FROM players WHERE id = $1 FOR UPDATE", [playerId]);
    const pRow = pRes.rows[0];
    if (!pRow) throw new Error("Player record not found.");

    const sessRes = await client.query("SELECT * FROM auction_sessions WHERE id = $1 FOR UPDATE", [
      SESSION_ID,
    ]);
    const sRow = sessRes.rows[0];

    let refundedTeamId: string | null = null;
    let refundedAmount = 0;
    const finalPrice = pRow.final_price !== null ? Number(pRow.final_price) : 0;

    if (pRow.status === "SOLD" && pRow.winning_team_id && finalPrice > 0) {
      await client.query("UPDATE teams SET remaining_purse = remaining_purse + $1 WHERE id = $2", [
        finalPrice,
        pRow.winning_team_id,
      ]);
      refundedTeamId = String(pRow.winning_team_id);
      refundedAmount = finalPrice;
    }

    if (sRow?.active_player_id === playerId) {
      await client.query(
        "UPDATE auction_sessions SET active_player_id = NULL, highest_bid = 0, highest_team_id = NULL, state = 'IDLE', updated_at = NOW() WHERE id = $1",
        [SESSION_ID]
      );
    }

    const banner = sRow?.last_sold_banner as SoldCelebrationBanner | null;
    if (banner?.player_id === playerId) {
      await client.query(
        "UPDATE auction_sessions SET last_sold_banner = NULL, updated_at = NOW() WHERE id = $1",
        [SESSION_ID]
      );
    }

    await client.query("DELETE FROM bids WHERE player_id = $1", [playerId]);
    await client.query("DELETE FROM players WHERE id = $1", [playerId]);
    await client.query("UPDATE auction_sessions SET updated_at = NOW() WHERE id = $1", [SESSION_ID]);

    return {
      deletedName: String(pRow.full_name),
      refundedTeamId,
      refundedAmount,
      photoUrl: String(pRow.photo_url || ""),
    };
  });

  await deletePlayerPhotoBlob(result.photoUrl);
  emitAuctionUpdate("player_deleted");
  return {
    deletedName: result.deletedName,
    refundedTeamId: result.refundedTeamId,
    refundedAmount: result.refundedAmount,
  };
}

/**
 * Converts existing inline base64 photos stored inside Postgres `players.photo_url` to Vercel Blob URLs
 * so database size and egress stay minimal even for 200+ members.
 */
export async function offloadInlinePhotosToBlob(): Promise<{ migrated: number; skipped: number }> {
  await ensurePostgresSchema();
  const pool = getPool();
  const rowsRes = await pool.query(
    "SELECT id, photo_url FROM players WHERE photo_url LIKE 'data:image/%'"
  );
  let migrated = 0;
  let skipped = 0;

  for (const r of rowsRes.rows) {
    const id = String(r.id);
    const dataUrl = String(r.photo_url);
    const blobUrl = await uploadPlayerPhotoBlob(dataUrl, id);
    if (!blobUrl) {
      skipped++;
      continue;
    }
    await pool.query("UPDATE players SET photo_url = $1, updated_at = NOW() WHERE id = $2", [
      blobUrl,
      id,
    ]);
    migrated++;
  }

  if (migrated > 0) {
    await pool.query("UPDATE auction_sessions SET updated_at = NOW() WHERE id = $1", [SESSION_ID]);
    emitAuctionUpdate("photos_offloaded");
  }
  return { migrated, skipped };
}

export async function exportPortableBackup(): Promise<PortableAuctionBackup> {
  await ensurePostgresSchema();
  const pool = getPool();
  const [sessionRes, teamsRes, playersRes] = await Promise.all([
    pool.query("SELECT * FROM auction_sessions WHERE id = $1", [SESSION_ID]),
    pool.query("SELECT * FROM teams"),
    pool.query("SELECT * FROM players ORDER BY lot_number ASC"),
  ]);

  const sRow = sessionRes.rows[0];
  const players: PlayerRecord[] = playersRes.rows.map((r) => ({
    id: String(r.id),
    lot_number: Number(r.lot_number),
    full_name: String(r.full_name),
    photo_url: String(r.photo_url),
    building: resolveBuildingOption(String(r.building || "")),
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

  const teams: TeamRecord[] = teamsRes.rows.map((r) => ({
    id: String(r.id),
    slug: String(r.slug),
    name: String(r.name) as BuildingName,
    short_code: String(r.short_code),
    badge_color: String(r.badge_color),
    crest_url: String(r.crest_url),
    total_purse: Number(r.total_purse),
    remaining_purse: Number(r.remaining_purse),
    min_squad_size: Number(r.min_squad_size),
    max_squad_size: Number(r.max_squad_size),
    players_bought: players.filter((p) => p.status === "SOLD" && p.winning_team_id === r.id).length,
    max_possible_bid: 0,
    created_at: new Date(String(r.created_at)).toISOString(),
  }));

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    session: {
      id: String(sRow.id),
      title: String(sRow.title),
      organizer: String(sRow.organizer),
      active_player_id: sRow.active_player_id ? String(sRow.active_player_id) : null,
      highest_bid: Number(sRow.highest_bid || 0),
      highest_team_id: sRow.highest_team_id ? String(sRow.highest_team_id) : null,
      current_round: Number(sRow.current_round || 1),
      state: String(sRow.state) as AuctionSessionState,
      registrations_open: Boolean(sRow.registrations_open),
      last_sold_banner: (sRow.last_sold_banner as SoldCelebrationBanner | null) ?? null,
      updated_at: new Date(String(sRow.updated_at)).toISOString(),
    },
    teams,
    players,
  };
}

export async function importPortableBackup(backup: PortableAuctionBackup): Promise<{
  imported: number;
  skippedDuplicates: number;
}> {
  if (!backup || !Array.isArray(backup.players)) {
    throw new Error("Invalid backup payload: players list is required.");
  }

  let imported = 0;
  let skippedDuplicates = 0;

  // Upload any data-URI photos to Vercel Blob outside the SQL transaction
  const preparedPlayers: Array<PlayerRecord & { phone_normalized: string }> = [];
  for (const raw of backup.players) {
    const norm = normalizePhone(raw.phone_number || "");
    if (!raw.full_name || norm.length < 10) {
      skippedDuplicates++;
      continue;
    }
    let photoUrl = String(raw.photo_url || "");
    if (photoUrl.startsWith("data:image/")) {
      const uploaded = await uploadPlayerPhotoBlob(photoUrl, raw.id);
      if (uploaded) photoUrl = uploaded;
    }
    preparedPlayers.push({
      ...raw,
      photo_url: photoUrl,
      phone_normalized: norm,
    });
  }

  await withWriteTransaction(async (client) => {
    const idAttr = await client.query(
      "SELECT attidentity FROM pg_attribute WHERE attrelid = 'players'::regclass AND attname = 'lot_number'"
    );
    const overridingClause = idAttr.rows[0]?.attidentity === "a" ? "OVERRIDING SYSTEM VALUE " : "";

    for (const p of preparedPlayers) {
      const dup = await client.query(
        "SELECT id FROM players WHERE id = $1 OR phone_normalized = $2 LIMIT 1",
        [p.id, p.phone_normalized]
      );
      if (dup.rows.length > 0) {
        skippedDuplicates++;
        continue;
      }

      const lotCheck = await client.query("SELECT 1 FROM players WHERE lot_number = $1", [
        p.lot_number,
      ]);
      const finalLot =
        lotCheck.rows.length > 0
          ? Number(
              (await client.query("SELECT COALESCE(MAX(lot_number), 0) + 1 AS n FROM players"))
                .rows[0].n
            )
          : p.lot_number;

      const building: PlayerBuildingOption = resolveBuildingOption(String(p.building || ""));

      await client.query(
        `INSERT INTO players (
          id, lot_number, full_name, photo_url, building, room_number,
          phone_number, phone_normalized, role, batting_style, bowling_style,
          bio, base_price, final_price, status, winning_team_id, round_number,
          created_at, updated_at
        ) ${overridingClause}VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9::player_role, $10, $11,
          $12, $13, $14, $15::player_status, $16, $17,
          $18, $19
        )`,
        [
          p.id || crypto.randomUUID(),
          finalLot,
          p.full_name.trim(),
          p.photo_url,
          building,
          p.room_number || "-",
          p.phone_number || p.phone_normalized,
          p.phone_normalized,
          p.role || "ALL_ROUNDER",
          p.batting_style || "Right-hand",
          p.bowling_style || "Medium",
          (p.bio || "").slice(0, 140),
          100,
          p.final_price ?? null,
          p.status || "PENDING",
          p.winning_team_id ?? null,
          p.round_number || 1,
          p.created_at || new Date().toISOString(),
          p.updated_at || new Date().toISOString(),
        ]
      );
      imported++;
    }

    // Recompute every team's remaining_purse accurately from total_purse - SUM(SOLD final_price)
    await client.query(`
      UPDATE teams t
      SET remaining_purse = GREATEST(
        0,
        t.total_purse - COALESCE((
          SELECT SUM(p.final_price)
          FROM players p
          WHERE p.winning_team_id = t.id AND p.status = 'SOLD'
        ), 0)
      )
    `);

    await client.query(`
      SELECT setval(
        pg_get_serial_sequence('players', 'lot_number'),
        COALESCE((SELECT MAX(lot_number) FROM players), 1),
        true
      )
    `);

    if (backup.session) {
      await client.query(
        `UPDATE auction_sessions
         SET registrations_open = $1, current_round = GREATEST(current_round, $2), updated_at = NOW()
         WHERE id = $3`,
        [backup.session.registrations_open, backup.session.current_round || 1, SESSION_ID]
      );
    } else {
      await client.query("UPDATE auction_sessions SET updated_at = NOW() WHERE id = $1", [
        SESSION_ID,
      ]);
    }
  });

  emitAuctionUpdate("backup_restored");
  return { imported, skippedDuplicates };
}

export async function migrateFromPostgresSource(sourceConnString: string): Promise<{
  imported: number;
  skippedDuplicates: number;
}> {
  const srcPool = new Pool(buildPoolConfig(sourceConnString.trim()));
  try {
    const [sessionRes, teamsRes, playersRes] = await Promise.all([
      srcPool.query("SELECT * FROM auction_sessions WHERE id = $1", [SESSION_ID]),
      srcPool.query("SELECT * FROM teams"),
      srcPool.query("SELECT * FROM players ORDER BY lot_number ASC"),
    ]);

    const sRow = sessionRes.rows[0];
    const players: PlayerRecord[] = playersRes.rows.map((r) => ({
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

    const backup: PortableAuctionBackup = {
      version: 1,
      exportedAt: new Date().toISOString(),
      session: sRow
        ? {
            id: String(sRow.id),
            title: String(sRow.title),
            organizer: String(sRow.organizer),
            active_player_id: null,
            highest_bid: 0,
            highest_team_id: null,
            current_round: Number(sRow.current_round || 1),
            state: "IDLE",
            registrations_open: Boolean(sRow.registrations_open),
            last_sold_banner: null,
            updated_at: new Date().toISOString(),
          }
        : {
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
      teams: teamsRes.rows.map((r) => ({
        id: String(r.id),
        slug: String(r.slug),
        name: String(r.name) as BuildingName,
        short_code: String(r.short_code),
        badge_color: String(r.badge_color),
        crest_url: String(r.crest_url),
        total_purse: Number(r.total_purse),
        remaining_purse: Number(r.remaining_purse),
        min_squad_size: Number(r.min_squad_size),
        max_squad_size: Number(r.max_squad_size),
        players_bought: 0,
        max_possible_bid: 0,
        created_at: new Date(String(r.created_at)).toISOString(),
      })),
      players,
    };

    return await importPortableBackup(backup);
  } finally {
    await srcPool.end().catch(() => {});
  }
}
