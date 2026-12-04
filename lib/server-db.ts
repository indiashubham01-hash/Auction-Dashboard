import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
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
import { emitAuctionUpdate } from "./sse-bus";

const DATA_DIR =
  process.env.MLV_DATA_DIR ||
  (process.env.VERCEL ? path.join(os.tmpdir(), "mlv-auction-data") : path.join(process.cwd(), "data"));
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const DB_PATH = path.join(DATA_DIR, "auction.db");

declare global {
  var __mlvSqliteDb: DatabaseSync | undefined;
}

function ensureDirectories(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function getDb(): DatabaseSync {
  if (!globalThis.__mlvSqliteDb) {
    ensureDirectories();
    const db = new DatabaseSync(DB_PATH);
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA busy_timeout = 5000;");
    db.exec("PRAGMA foreign_keys = ON;");

    db.exec(`
      CREATE TABLE IF NOT EXISTS teams (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL UNIQUE,
        short_code TEXT NOT NULL,
        badge_color TEXT NOT NULL,
        crest_url TEXT NOT NULL,
        total_purse INTEGER NOT NULL DEFAULT 10000,
        remaining_purse INTEGER NOT NULL DEFAULT 10000,
        min_squad_size INTEGER NOT NULL DEFAULT 11,
        max_squad_size INTEGER NOT NULL DEFAULT 15,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY,
        lot_number INTEGER NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        photo_url TEXT NOT NULL,
        building TEXT NOT NULL,
        room_number TEXT NOT NULL,
        phone_number TEXT NOT NULL,
        phone_normalized TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL,
        batting_style TEXT NOT NULL,
        bowling_style TEXT NOT NULL,
        bio TEXT NOT NULL DEFAULT '',
        base_price INTEGER NOT NULL DEFAULT 100,
        final_price INTEGER,
        status TEXT NOT NULL DEFAULT 'PENDING',
        winning_team_id TEXT REFERENCES teams(id),
        round_number INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS auction_sessions (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        organizer TEXT NOT NULL,
        active_player_id TEXT REFERENCES players(id) ON DELETE SET NULL,
        highest_bid INTEGER NOT NULL DEFAULT 0,
        highest_team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
        current_round INTEGER NOT NULL DEFAULT 1,
        state TEXT NOT NULL DEFAULT 'IDLE',
        registrations_open INTEGER NOT NULL DEFAULT 1,
        last_sold_banner TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS bids (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL REFERENCES auction_sessions(id) ON DELETE CASCADE,
        player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
        team_id TEXT NOT NULL REFERENCES teams(id),
        amount INTEGER NOT NULL,
        round_number INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );
    `);

    const now = new Date().toISOString();
    const insertTeam = db.prepare(`
      INSERT INTO teams (
        id, slug, name, short_code, badge_color, crest_url,
        total_purse, remaining_purse, min_squad_size, max_squad_size, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 11, 15, ?)
      ON CONFLICT(id) DO UPDATE SET
        slug = excluded.slug,
        name = excluded.name,
        short_code = excluded.short_code,
        crest_url = excluded.crest_url
    `);

    for (const cfg of BUILDING_CONFIGS) {
      insertTeam.run(
        cfg.id,
        cfg.slug,
        cfg.name,
        cfg.short_code,
        cfg.badge_color,
        cfg.crest_url,
        STARTING_PURSE,
        STARTING_PURSE,
        now
      );
    }

    db.prepare(`
      INSERT OR IGNORE INTO auction_sessions (
        id, title, organizer, active_player_id, highest_bid, highest_team_id,
        current_round, state, registrations_open, last_sold_banner, updated_at
      ) VALUES (
        'mlv-main-session',
        'MLV Tournament Cricket Auction',
        'MLV PG Service & Mess',
        NULL,
        0,
        NULL,
        1,
        'IDLE',
        1,
        NULL,
        ?
      )
    `).run(now);

    db.exec(`
      UPDATE players SET building = CASE building
        WHEN 'New Building' THEN 'Kartikeya Niwas'
        WHEN 'Mess Building' THEN 'Shankar Niwas'
        ELSE building
      END
      WHERE building IN ('New Building', 'Mess Building');
    `);

    globalThis.__mlvSqliteDb = db;
  }
  return globalThis.__mlvSqliteDb;
}

function runWriteTransaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE;");
  try {
    const result = fn(db);
    db.exec("COMMIT;");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK;");
    } catch {}
    throw err;
  }
}

export function getUploadFilePath(filename: string): string | null {
  if (!/^[a-zA-Z0-9_-]+\.(png|jpe?g|webp)$/i.test(filename)) {
    return null;
  }
  ensureDirectories();
  const full = path.join(UPLOADS_DIR, filename);
  if (!full.startsWith(UPLOADS_DIR)) return null;
  return fs.existsSync(full) ? full : null;
}

function persistPhotoDataUrl(dataUrl: string): string {
  const trimmed = dataUrl.trim();
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(trimmed);
  if (!match) {
    throw new Error("A valid player photo upload (PNG, JPG, or WebP) is mandatory.");
  }
  const rawExt = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length < 200) {
    throw new Error("Uploaded photo appears empty. Please select a valid image.");
  }
  if (buffer.length > 5 * 1024 * 1024) {
    throw new Error("Photo file must be under 5 MB.");
  }
  ensureDirectories();
  const fileName = `player-${crypto.randomUUID()}.${rawExt}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, fileName), buffer);
  return `/api/uploads/${fileName}`;
}

function parseBanner(raw: string | null): SoldCelebrationBanner | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SoldCelebrationBanner;
  } catch {
    return null;
  }
}

function mapPlayerRow(row: Record<string, unknown>, includePrivate: boolean): PlayerRecord {
  const base: PlayerRecord = {
    id: String(row.id),
    lot_number: Number(row.lot_number),
    full_name: String(row.full_name),
    photo_url: String(row.photo_url),
    building: resolveBuildingOption(String(row.building || "")),
    role: String(row.role) as PlayerRole,
    batting_style: String(row.batting_style) as BattingStyle,
    bowling_style: String(row.bowling_style) as BowlingStyle,
    bio: String(row.bio || ""),
    base_price: Number(row.base_price),
    final_price: row.final_price === null || row.final_price === undefined ? null : Number(row.final_price),
    status: String(row.status) as PlayerStatus,
    winning_team_id: row.winning_team_id ? String(row.winning_team_id) : null,
    round_number: Number(row.round_number || 1),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
  if (includePrivate) {
    base.room_number = String(row.room_number || "");
    base.phone_number = String(row.phone_number || "");
  }
  return base;
}

export function getAuctionSnapshot(scope: "public" | "admin"): AuctionSnapshot {
  const db = getDb();
  const includePrivate = scope === "admin";

  const sRow = db
    .prepare("SELECT * FROM auction_sessions WHERE id = 'mlv-main-session'")
    .get() as Record<string, unknown>;

  const session: AuctionSessionRecord = {
    id: String(sRow.id),
    title: String(sRow.title),
    organizer: String(sRow.organizer),
    active_player_id: sRow.active_player_id ? String(sRow.active_player_id) : null,
    highest_bid: Number(sRow.highest_bid || 0),
    highest_team_id: sRow.highest_team_id ? String(sRow.highest_team_id) : null,
    current_round: Number(sRow.current_round || 1),
    state: String(sRow.state) as AuctionSessionState,
    registrations_open: Number(sRow.registrations_open) === 1,
    last_sold_banner: parseBanner(sRow.last_sold_banner ? String(sRow.last_sold_banner) : null),
    updated_at: String(sRow.updated_at),
  };

  const soldCounts = new Map<string, number>();
  const countRows = db
    .prepare("SELECT winning_team_id, COUNT(*) as cnt FROM players WHERE status = 'SOLD' AND winning_team_id IS NOT NULL GROUP BY winning_team_id")
    .all() as Array<{ winning_team_id: string; cnt: number }>;
  for (const r of countRows) {
    soldCounts.set(r.winning_team_id, Number(r.cnt));
  }

  const teamRows = db.prepare("SELECT * FROM teams").all() as Array<Record<string, unknown>>;
  const orderIndex = new Map(BUILDING_CONFIGS.map((c, idx) => [c.id, idx]));
  const teams: TeamRecord[] = teamRows
    .map((r) => {
      const id = String(r.id);
      const playersBought = soldCounts.get(id) ?? 0;
      const remainingPurse = Number(r.remaining_purse);
      const minSquad = Number(r.min_squad_size);
      const maxSquad = Number(r.max_squad_size);
      return {
        id,
        slug: String(r.slug),
        name: String(r.name) as BuildingName,
        short_code: String(r.short_code),
        badge_color: String(r.badge_color),
        crest_url: String(r.crest_url),
        total_purse: Number(r.total_purse),
        remaining_purse: remainingPurse,
        min_squad_size: minSquad,
        max_squad_size: maxSquad,
        players_bought: playersBought,
        max_possible_bid: getMaxPossibleBid(remainingPurse, playersBought, minSquad, maxSquad),
        created_at: String(r.created_at),
      };
    })
    .sort((a, b) => (orderIndex.get(a.id) ?? 99) - (orderIndex.get(b.id) ?? 99));

  const playerRows = db
    .prepare("SELECT * FROM players ORDER BY lot_number ASC")
    .all() as Array<Record<string, unknown>>;
  const players = playerRows.map((row) => mapPlayerRow(row, includePrivate));

  const activePlayer = session.active_player_id
    ? players.find((p) => p.id === session.active_player_id) || null
    : null;

  let activeBids: BidRecord[] = [];
  if (session.active_player_id) {
    const bidRows = db
      .prepare(
        `SELECT b.*, t.name as team_name
         FROM bids b
         JOIN teams t ON t.id = b.team_id
         WHERE b.player_id = ? AND b.round_number = ?
         ORDER BY b.id DESC`
      )
      .all(session.active_player_id, session.current_round) as Array<Record<string, unknown>>;
    activeBids = bidRows.map((r) => ({
      id: Number(r.id),
      player_id: String(r.player_id),
      team_id: String(r.team_id),
      team_name: String(r.team_name),
      amount: Number(r.amount),
      round_number: Number(r.round_number),
      created_at: String(r.created_at),
    }));
  }

  return {
    backend: "sqlite",
    persistent: true,
    scope,
    session,
    teams,
    players,
    activePlayer,
    activeBids,
    serverTime: new Date().toISOString(),
  };
}

export interface RegisterPlayerInput {
  full_name: string;
  photo_data_url: string;
  role: PlayerRole;
  batting_style: BattingStyle;
  bowling_style: BowlingStyle;
  building: PlayerBuildingOption;
  room_number: string;
  phone_number: string;
  bio?: string;
}

export function registerPlayer(
  input: RegisterPlayerInput,
  options?: { autoApprove?: boolean; bypassClosedGate?: boolean }
): PlayerRecord {
  const fullName = input.full_name.trim();
  const roomNumber = input.room_number.trim();
  const phoneNormalized = normalizePhone(input.phone_number);
  const bio = (input.bio || "").trim().slice(0, 140);

  if (fullName.length < 2) {
    throw new Error("Full Name is required.");
  }
  if (!input.photo_data_url || !input.photo_data_url.startsWith("data:image/")) {
    throw new Error("Profile photo upload is mandatory.");
  }
  const resolvedBuilding = normalizeLegacyBuildingName(String(input.building || "")) as PlayerBuildingOption;
  if (!PLAYER_BUILDING_OPTIONS.includes(resolvedBuilding)) {
    throw new Error("Please select your Hostel / Building option.");
  }
  if (!roomNumber) {
    throw new Error("Room number is required.");
  }
  if (phoneNormalized.length < 10) {
    throw new Error("Please enter a valid 10-digit mobile phone number.");
  }

  const savedPhotoUrl = persistPhotoDataUrl(input.photo_data_url);

  const player = runWriteTransaction((db) => {
    const sRow = db
      .prepare("SELECT registrations_open FROM auction_sessions WHERE id = 'mlv-main-session'")
      .get() as { registrations_open: number };

    if (!options?.bypassClosedGate && sRow.registrations_open !== 1) {
      throw new Error("Player registrations are currently closed by the Admin.");
    }

    const dup = db
      .prepare("SELECT id, full_name FROM players WHERE phone_normalized = ?")
      .get(phoneNormalized) as { id: string; full_name: string } | undefined;
    if (dup) {
      throw new Error(`Phone number is already registered (${dup.full_name}). Duplicate entries are blocked.`);
    }

    const lotRow = db.prepare("SELECT COALESCE(MAX(lot_number), 0) + 1 as next_lot FROM players").get() as {
      next_lot: number;
    };

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const status: PlayerStatus = options?.autoApprove ? "VERIFIED" : "PENDING";

    db.prepare(`
      INSERT INTO players (
        id, lot_number, full_name, photo_url, building, room_number,
        phone_number, phone_normalized, role, batting_style, bowling_style,
        bio, base_price, final_price, status, winning_team_id, round_number,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 100, NULL, ?, NULL, 1, ?, ?)
    `).run(
      id,
      lotRow.next_lot,
      fullName,
      savedPhotoUrl,
      resolvedBuilding,
      roomNumber,
      input.phone_number.trim(),
      phoneNormalized,
      input.role,
      input.batting_style,
      input.bowling_style,
      bio,
      status,
      now,
      now
    );

    const inserted = db.prepare("SELECT * FROM players WHERE id = ?").get(id) as Record<string, unknown>;
    return mapPlayerRow(inserted, true);
  });

  emitAuctionUpdate("player_registered");
  return player;
}

export function adminUpdatePlayer(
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
): PlayerRecord {
  const updated = runWriteTransaction((db) => {
    const existing = db.prepare("SELECT * FROM players WHERE id = ?").get(playerId) as
      | Record<string, unknown>
      | undefined;
    if (!existing) throw new Error("Player record not found.");

    const currentStatus = String(existing.status) as PlayerStatus;
    if (currentStatus === "UNDER_HAMMER" && patch.status && patch.status !== "UNDER_HAMMER") {
      throw new Error("Cannot change status of the active player currently on stage; use Confirm SOLD or Mark UNSOLD.");
    }

    const nextPhone = patch.phone_number ? patch.phone_number.trim() : String(existing.phone_number);
    const nextNorm = normalizePhone(nextPhone);
    if (nextNorm.length < 10) {
      throw new Error("Phone number must contain at least 10 digits.");
    }
    const dup = db
      .prepare("SELECT id FROM players WHERE phone_normalized = ? AND id <> ?")
      .get(nextNorm, playerId);
    if (dup) {
      throw new Error("Another player already uses this phone number.");
    }

    const photoUrl =
      patch.photo_data_url && patch.photo_data_url.startsWith("data:image/")
        ? persistPhotoDataUrl(patch.photo_data_url)
        : String(existing.photo_url);

    const resolvedPatchBuilding = patch.building
      ? (normalizeLegacyBuildingName(String(patch.building)) as PlayerBuildingOption)
      : undefined;
    if (resolvedPatchBuilding && !PLAYER_BUILDING_OPTIONS.includes(resolvedPatchBuilding)) {
      throw new Error("Please select a valid Hostel / Building option.");
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE players SET
        full_name = ?, role = ?, batting_style = ?, bowling_style = ?,
        building = ?, room_number = ?, phone_number = ?, phone_normalized = ?,
        bio = ?, status = ?, photo_url = ?, updated_at = ?
      WHERE id = ?
    `).run(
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
      photoUrl,
      now,
      playerId
    );

    const row = db.prepare("SELECT * FROM players WHERE id = ?").get(playerId) as Record<string, unknown>;
    return mapPlayerRow(row, true);
  });

  emitAuctionUpdate("player_updated");
  return updated;
}

export function toggleRegistrations(open: boolean): boolean {
  runWriteTransaction((db) => {
    db.prepare("UPDATE auction_sessions SET registrations_open = ?, updated_at = ? WHERE id = 'mlv-main-session'")
      .run(open ? 1 : 0, new Date().toISOString());
  });
  emitAuctionUpdate("registrations_toggled");
  return open;
}

export function setAuctionPlayState(state: "LIVE" | "PAUSED"): void {
  runWriteTransaction((db) => {
    const sRow = db
      .prepare("SELECT active_player_id FROM auction_sessions WHERE id = 'mlv-main-session'")
      .get() as { active_player_id: string | null };
    if (state === "LIVE" && !sRow.active_player_id) {
      throw new Error("Select a player onto the auction stage before going LIVE.");
    }
    db.prepare("UPDATE auction_sessions SET state = ?, updated_at = ? WHERE id = 'mlv-main-session'")
      .run(state, new Date().toISOString());
  });
  emitAuctionUpdate("state_changed");
}

export function setActivePlayer(playerId: string, roundNumber?: number): PlayerRecord {
  const active = runWriteTransaction((db) => {
    const sRow = db
      .prepare("SELECT * FROM auction_sessions WHERE id = 'mlv-main-session'")
      .get() as Record<string, unknown>;
    const prevId = sRow.active_player_id ? String(sRow.active_player_id) : null;
    const prevRound = Number(sRow.current_round || 1);

    if (prevId && prevId !== playerId) {
      db.prepare("UPDATE players SET status = ?, updated_at = ? WHERE id = ? AND status = 'UNDER_HAMMER'")
        .run(prevRound >= 2 ? "UNSOLD" : "VERIFIED", new Date().toISOString(), prevId);
    }

    const pRow = db.prepare("SELECT * FROM players WHERE id = ?").get(playerId) as
      | Record<string, unknown>
      | undefined;
    if (!pRow) throw new Error("Selected player not found.");
    const curStatus = String(pRow.status) as PlayerStatus;
    if (curStatus === "SOLD") throw new Error("Player is already SOLD.");
    if (curStatus === "PENDING" || curStatus === "REJECTED") {
      throw new Error("Player must be approved into the Verified Auction Pool first.");
    }

    const targetRound = roundNumber ?? (curStatus === "UNSOLD" ? Math.max(2, prevRound) : 1);
    const now = new Date().toISOString();

    db.prepare("DELETE FROM bids WHERE player_id = ? AND round_number = ?").run(playerId, targetRound);
    db.prepare("UPDATE players SET status = 'UNDER_HAMMER', round_number = ?, updated_at = ? WHERE id = ?")
      .run(targetRound, now, playerId);

    db.prepare(`
      UPDATE auction_sessions
      SET active_player_id = ?, highest_bid = 0, highest_team_id = NULL,
          current_round = ?, state = 'LIVE', last_sold_banner = NULL, updated_at = ?
      WHERE id = 'mlv-main-session'
    `).run(playerId, targetRound, now);

    const updated = db.prepare("SELECT * FROM players WHERE id = ?").get(playerId) as Record<string, unknown>;
    return mapPlayerRow(updated, true);
  });

  emitAuctionUpdate("active_player_changed");
  return active;
}

export function pickRandomNextPlayer(options: {
  roleFilter?: PlayerRole | "ALL";
  fromUnsoldPool?: boolean;
}): PlayerRecord {
  const db = getDb();
  const targetStatus: PlayerStatus = options.fromUnsoldPool ? "UNSOLD" : "VERIFIED";
  const rows =
    options.roleFilter && options.roleFilter !== "ALL"
      ? (db
          .prepare("SELECT id FROM players WHERE status = ? AND role = ?")
          .all(targetStatus, options.roleFilter) as Array<{ id: string }>)
      : (db.prepare("SELECT id FROM players WHERE status = ?").all(targetStatus) as Array<{ id: string }>);

  if (rows.length === 0) {
    throw new Error(
      options.fromUnsoldPool
        ? "No matching players left in the Unsold Pool."
        : "No matching verified players left in the auction queue."
    );
  }
  const chosen = rows[Math.floor(Math.random() * rows.length)];
  return setActivePlayer(chosen.id, options.fromUnsoldPool ? 2 : 1);
}

export function placeBid(teamId: string): { amount: number; teamId: string; teamName: string } {
  const res = runWriteTransaction((db) => {
    const sRow = db
      .prepare("SELECT * FROM auction_sessions WHERE id = 'mlv-main-session'")
      .get() as Record<string, unknown>;
    const activePlayerId = sRow.active_player_id ? String(sRow.active_player_id) : null;
    const state = String(sRow.state) as AuctionSessionState;
    const highestBid = Number(sRow.highest_bid || 0);
    const highestTeamId = sRow.highest_team_id ? String(sRow.highest_team_id) : null;
    const round = Number(sRow.current_round || 1);

    if (!activePlayerId || state !== "LIVE") {
      throw new Error("Auction stage is not LIVE for bidding.");
    }
    if (highestTeamId === teamId) {
      throw new Error("This building is already the highest bidder.");
    }

    const nextAmount = getNextBidAmount(highestBid, Boolean(highestTeamId));

    const teamRow = db.prepare("SELECT * FROM teams WHERE id = ?").get(teamId) as
      | Record<string, unknown>
      | undefined;
    if (!teamRow) throw new Error("Participating building not found.");

    const remainingPurse = Number(teamRow.remaining_purse);
    const minSquad = Number(teamRow.min_squad_size);
    const maxSquad = Number(teamRow.max_squad_size);

    const countRow = db
      .prepare("SELECT COUNT(*) as cnt FROM players WHERE winning_team_id = ? AND status = 'SOLD'")
      .get(teamId) as { cnt: number };
    const playersBought = Number(countRow.cnt);

    if (playersBought >= maxSquad) {
      throw new Error(`Squad limit reached (${maxSquad}/${maxSquad} players).`);
    }

    const maxPossible = getMaxPossibleBid(remainingPurse, playersBought, minSquad, maxSquad);
    if (nextAmount > maxPossible) {
      throw new Error(
        `Bid of ${nextAmount} pts exceeds your Max Possible Bid (${maxPossible} pts remaining after minimum ${minSquad}-player reserve).`
      );
    }

    const now = new Date().toISOString();
    db.prepare(
      "INSERT INTO bids (session_id, player_id, team_id, amount, round_number, created_at) VALUES ('mlv-main-session', ?, ?, ?, ?, ?)"
    ).run(activePlayerId, teamId, nextAmount, round, now);

    db.prepare(
      "UPDATE auction_sessions SET highest_bid = ?, highest_team_id = ?, last_sold_banner = NULL, updated_at = ? WHERE id = 'mlv-main-session'"
    ).run(nextAmount, teamId, now);

    return {
      amount: nextAmount,
      teamId,
      teamName: String(teamRow.name),
    };
  });

  emitAuctionUpdate("bid_placed");
  return res;
}

export function undoLastBid(): { restoredBid: number; restoredTeamId: string | null } {
  const result = runWriteTransaction((db) => {
    const sRow = db
      .prepare("SELECT * FROM auction_sessions WHERE id = 'mlv-main-session'")
      .get() as Record<string, unknown>;
    const activePlayerId = sRow.active_player_id ? String(sRow.active_player_id) : null;
    const round = Number(sRow.current_round || 1);
    if (!activePlayerId) throw new Error("No player currently on stage.");

    const lastBid = db
      .prepare(
        "SELECT id FROM bids WHERE session_id = 'mlv-main-session' AND player_id = ? AND round_number = ? ORDER BY id DESC LIMIT 1"
      )
      .get(activePlayerId, round) as { id: number } | undefined;
    if (!lastBid) throw new Error("No bids to undo for the current player.");

    db.prepare("DELETE FROM bids WHERE id = ?").run(lastBid.id);

    const prevBid = db
      .prepare(
        "SELECT team_id, amount FROM bids WHERE session_id = 'mlv-main-session' AND player_id = ? AND round_number = ? ORDER BY id DESC LIMIT 1"
      )
      .get(activePlayerId, round) as { team_id: string; amount: number } | undefined;

    const restoredBid = prevBid ? Number(prevBid.amount) : 0;
    const restoredTeamId = prevBid ? String(prevBid.team_id) : null;

    db.prepare(
      "UPDATE auction_sessions SET highest_bid = ?, highest_team_id = ?, updated_at = ? WHERE id = 'mlv-main-session'"
    ).run(restoredBid, restoredTeamId, new Date().toISOString());

    return { restoredBid, restoredTeamId };
  });

  emitAuctionUpdate("bid_undone");
  return result;
}

export function confirmSale(): SoldCelebrationBanner {
  const banner = runWriteTransaction((db) => {
    const sRow = db
      .prepare("SELECT * FROM auction_sessions WHERE id = 'mlv-main-session'")
      .get() as Record<string, unknown>;
    const activePlayerId = sRow.active_player_id ? String(sRow.active_player_id) : null;
    const highestBid = Number(sRow.highest_bid || 0);
    const highestTeamId = sRow.highest_team_id ? String(sRow.highest_team_id) : null;

    if (!activePlayerId || !highestTeamId || highestBid < BASE_PRICE) {
      throw new Error("A player must receive at least one valid bid before confirming SOLD.");
    }

    const pRow = db.prepare("SELECT * FROM players WHERE id = ?").get(activePlayerId) as Record<string, unknown>;
    const tRow = db.prepare("SELECT * FROM teams WHERE id = ?").get(highestTeamId) as Record<string, unknown>;

    const remainingPurse = Number(tRow.remaining_purse);
    const maxSquad = Number(tRow.max_squad_size);
    const countRow = db
      .prepare("SELECT COUNT(*) as cnt FROM players WHERE winning_team_id = ? AND status = 'SOLD'")
      .get(highestTeamId) as { cnt: number };

    if (Number(countRow.cnt) >= maxSquad) {
      throw new Error("Winning building has already reached max squad capacity.");
    }
    if (remainingPurse < highestBid) {
      throw new Error("Winning building does not have enough points left.");
    }

    const now = new Date().toISOString();
    db.prepare("UPDATE teams SET remaining_purse = remaining_purse - ? WHERE id = ?").run(
      highestBid,
      highestTeamId
    );
    db.prepare(
      "UPDATE players SET status = 'SOLD', final_price = ?, winning_team_id = ?, updated_at = ? WHERE id = ?"
    ).run(highestBid, highestTeamId, now, activePlayerId);

    const soldBanner: SoldCelebrationBanner = {
      id: crypto.randomUUID(),
      player_id: activePlayerId,
      player_name: String(pRow.full_name),
      player_photo_url: String(pRow.photo_url),
      player_role: String(pRow.role) as PlayerRole,
      lot_number: Number(pRow.lot_number),
      team_id: highestTeamId,
      team_name: String(tRow.name),
      team_crest_url: String(tRow.crest_url),
      final_price: highestBid,
      confirmed_at: now,
    };

    db.prepare(`
      UPDATE auction_sessions
      SET active_player_id = NULL, highest_bid = 0, highest_team_id = NULL,
          state = 'IDLE', last_sold_banner = ?, updated_at = ?
      WHERE id = 'mlv-main-session'
    `).run(JSON.stringify(soldBanner), now);

    return soldBanner;
  });

  emitAuctionUpdate("player_sold");
  return banner;
}

export function markUnsold(): void {
  runWriteTransaction((db) => {
    const sRow = db
      .prepare("SELECT active_player_id FROM auction_sessions WHERE id = 'mlv-main-session'")
      .get() as { active_player_id: string | null };
    if (!sRow.active_player_id) throw new Error("No player currently on stage.");
    const now = new Date().toISOString();

    db.prepare("UPDATE players SET status = 'UNSOLD', winning_team_id = NULL, final_price = NULL, updated_at = ? WHERE id = ?")
      .run(now, sRow.active_player_id);

    db.prepare(`
      UPDATE auction_sessions
      SET active_player_id = NULL, highest_bid = 0, highest_team_id = NULL,
          state = 'IDLE', last_sold_banner = NULL, updated_at = ?
      WHERE id = 'mlv-main-session'
    `).run(now);
  });

  emitAuctionUpdate("player_unsold");
}

export function dismissSoldBanner(): void {
  runWriteTransaction((db) => {
    db.prepare("UPDATE auction_sessions SET last_sold_banner = NULL, updated_at = ? WHERE id = 'mlv-main-session'")
      .run(new Date().toISOString());
  });
  emitAuctionUpdate("banner_dismissed");
}

export function resetAuction(mode: "soft" | "full"): void {
  runWriteTransaction((db) => {
    const now = new Date().toISOString();
    db.prepare("DELETE FROM bids").run();
    db.prepare("UPDATE teams SET remaining_purse = total_purse").run();
    db.prepare(`
      UPDATE auction_sessions
      SET active_player_id = NULL, highest_bid = 0, highest_team_id = NULL,
          current_round = 1, state = 'IDLE', last_sold_banner = NULL, updated_at = ?
      WHERE id = 'mlv-main-session'
    `).run(now);

    if (mode === "full") {
      db.prepare("DELETE FROM players").run();
      if (fs.existsSync(UPLOADS_DIR)) {
        for (const f of fs.readdirSync(UPLOADS_DIR)) {
          try {
            fs.unlinkSync(path.join(UPLOADS_DIR, f));
          } catch {}
        }
      }
    } else {
      db.prepare(`
        UPDATE players
        SET status = 'VERIFIED', final_price = NULL, winning_team_id = NULL, round_number = 1, updated_at = ?
        WHERE status IN ('UNSOLD', 'UNDER_HAMMER')
           OR (status = 'SOLD' AND COALESCE(final_price, 0) > 0)
      `).run(now);
    }
  });

  emitAuctionUpdate("auction_reset");
}

export function deletePlayer(playerId: string): {
  deletedName: string;
  refundedTeamId: string | null;
  refundedAmount: number;
  photoUrl: string;
} {
  const result = runWriteTransaction((db) => {
    const pRow = db.prepare("SELECT * FROM players WHERE id = ?").get(playerId) as
      | Record<string, unknown>
      | undefined;
    if (!pRow) {
      throw new Error("Player record not found.");
    }

    const fullName = String(pRow.full_name);
    const status = String(pRow.status);
    const winningTeamId = pRow.winning_team_id ? String(pRow.winning_team_id) : null;
    const finalPrice = pRow.final_price !== null && pRow.final_price !== undefined ? Number(pRow.final_price) : 0;
    const photoUrl = String(pRow.photo_url || "");
    const now = new Date().toISOString();

    let refundedTeamId: string | null = null;
    let refundedAmount = 0;

    if (status === "SOLD" && winningTeamId && finalPrice > 0) {
      db.prepare("UPDATE teams SET remaining_purse = remaining_purse + ? WHERE id = ?").run(
        finalPrice,
        winningTeamId
      );
      refundedTeamId = winningTeamId;
      refundedAmount = finalPrice;
    }

    const sRow = db
      .prepare("SELECT active_player_id, last_sold_banner FROM auction_sessions WHERE id = 'mlv-main-session'")
      .get() as { active_player_id: string | null; last_sold_banner: string | null };

    if (sRow.active_player_id === playerId) {
      db.prepare(`
        UPDATE auction_sessions
        SET active_player_id = NULL, highest_bid = 0, highest_team_id = NULL, state = 'IDLE', updated_at = ?
        WHERE id = 'mlv-main-session'
      `).run(now);
    }

    const banner = parseBanner(sRow.last_sold_banner);
    if (banner?.player_id === playerId) {
      db.prepare("UPDATE auction_sessions SET last_sold_banner = NULL, updated_at = ? WHERE id = 'mlv-main-session'")
        .run(now);
    }

    db.prepare("DELETE FROM bids WHERE player_id = ?").run(playerId);
    db.prepare("DELETE FROM players WHERE id = ?").run(playerId);

    return {
      deletedName: fullName,
      refundedTeamId,
      refundedAmount,
      photoUrl,
    };
  });

  if (result.photoUrl.startsWith("/api/uploads/")) {
    const fileName = result.photoUrl.slice("/api/uploads/".length);
    const fullPath = getUploadFilePath(fileName);
    if (fullPath) {
      try {
        fs.unlinkSync(fullPath);
      } catch {}
    }
  }

  emitAuctionUpdate("player_deleted");
  return result;
}

export function readUploadAsDataUrl(photoUrl: string): string {
  if (!photoUrl.startsWith("/api/uploads/")) return photoUrl;
  const fileName = photoUrl.slice("/api/uploads/".length);
  const fullPath = getUploadFilePath(fileName);
  if (!fullPath) return photoUrl;
  const ext = path.extname(fullPath).toLowerCase();
  const mime =
    ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
  const b64 = fs.readFileSync(fullPath).toString("base64");
  return `data:${mime};base64,${b64}`;
}

export function importBackupRecords(backup: PortableAuctionBackup): {
  imported: number;
  skippedDuplicates: number;
} {
  if (!backup || !Array.isArray(backup.players)) {
    throw new Error("Invalid backup payload: players list is required.");
  }

  let imported = 0;
  let skippedDuplicates = 0;

  runWriteTransaction((db) => {
    const validTeamIds = new Set(
      (db.prepare("SELECT id FROM teams").all() as Array<{ id: string }>).map((t) => t.id)
    );

    for (const p of backup.players) {
      const fullName = String(p.full_name || "").trim();
      const norm = normalizePhone(String(p.phone_number || ""));
      if (fullName.length < 2 || norm.length < 10) {
        skippedDuplicates++;
        continue;
      }

      const id = String(p.id || crypto.randomUUID());
      const dup = db
        .prepare("SELECT id FROM players WHERE id = ? OR phone_normalized = ? LIMIT 1")
        .get(id, norm);
      if (dup) {
        skippedDuplicates++;
        continue;
      }

      const lotTaken = p.lot_number
        ? db.prepare("SELECT 1 FROM players WHERE lot_number = ?").get(Number(p.lot_number))
        : null;
      const finalLot =
        p.lot_number && !lotTaken
          ? Number(p.lot_number)
          : (
              db
                .prepare("SELECT COALESCE(MAX(lot_number), 0) + 1 AS n FROM players")
                .get() as { n: number }
            ).n;

      const rawPhoto = String(p.photo_url || "").trim();
      const photoUrl = rawPhoto.startsWith("data:image/")
        ? persistPhotoDataUrl(rawPhoto)
        : rawPhoto;

      const building: PlayerBuildingOption = resolveBuildingOption(String(p.building || ""));
      const teamId =
        p.winning_team_id && validTeamIds.has(String(p.winning_team_id))
          ? String(p.winning_team_id)
          : null;
      const now = new Date().toISOString();

      db.prepare(`
        INSERT INTO players (
          id, lot_number, full_name, photo_url, building, room_number,
          phone_number, phone_normalized, role, batting_style, bowling_style,
          bio, base_price, final_price, status, winning_team_id, round_number,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        finalLot,
        fullName,
        photoUrl,
        building,
        String(p.room_number || "-"),
        String(p.phone_number || norm),
        norm,
        p.role || "ALL_ROUNDER",
        p.batting_style || "Right-hand",
        p.bowling_style || "Medium",
        String(p.bio || "").slice(0, 140),
        100,
        p.final_price ?? null,
        p.status || "PENDING",
        teamId,
        Number(p.round_number || 1),
        p.created_at || now,
        p.updated_at || now
      );
      imported++;
    }

    db.exec(`
      UPDATE teams
      SET remaining_purse = MAX(
        0,
        total_purse - COALESCE((
          SELECT SUM(final_price)
          FROM players
          WHERE players.winning_team_id = teams.id AND players.status = 'SOLD'
        ), 0)
      )
    `);

    const now = new Date().toISOString();
    if (backup.session) {
      db.prepare(
        `UPDATE auction_sessions
         SET registrations_open = ?, current_round = MAX(current_round, ?), updated_at = ?
         WHERE id = 'mlv-main-session'`
      ).run(
        backup.session.registrations_open ? 1 : 0,
        Number(backup.session.current_round || 1),
        now
      );
    } else {
      db.prepare("UPDATE auction_sessions SET updated_at = ? WHERE id = 'mlv-main-session'").run(
        now
      );
    }
  });

  emitAuctionUpdate("backup_restored");
  return { imported, skippedDuplicates };
}
