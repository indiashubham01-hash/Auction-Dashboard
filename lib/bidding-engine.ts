import type {
  AuctionSessionRecord,
  BattingStyle,
  BowlingStyle,
  BuildingName,
  PlayerBuildingOption,
  PlayerRole,
  TeamRecord,
} from "./auction-types";

export const STARTING_PURSE = 10000;
export const BASE_PRICE = 100;
export const BID_INCREMENT = 100;
export const MIN_SQUAD_SIZE = 11;
export const MAX_SQUAD_SIZE = 15;

export const BUILDING_CONFIGS: ReadonlyArray<{
  id: string;
  slug: string;
  name: BuildingName;
  short_code: string;
  badge_color: string;
  crest_url: string;
  captain_name: string;
  owner_name: string;
}> = [
  {
    id: "parmeshwar-niwas",
    slug: "parmeshwar-niwas",
    name: "Parmeshwar Niwas",
    short_code: "PN",
    badge_color: "#2563eb",
    crest_url: "/assets/plates/team-crest-1.png?v=2",
    captain_name: "Kartik Raj",
    owner_name: "Ankit",
  },
  {
    id: "shiv-niwas",
    slug: "shiv-niwas",
    name: "Shiv Niwas",
    short_code: "SN",
    badge_color: "#0891b2",
    crest_url: "/assets/plates/team-crest-2.png?v=2",
    captain_name: "Aditya Kumar",
    owner_name: "Abhishek Kumar",
  },
  {
    id: "ganesh-niwas",
    slug: "ganesh-niwas",
    name: "Ganesh Niwas",
    short_code: "GN",
    badge_color: "#b91c1c",
    crest_url: "/assets/plates/team-crest-3.png?v=2",
    captain_name: "Harsh Raj",
    owner_name: "Aman Gupta",
  },
  {
    id: "new-building",
    slug: "kartikeya-niwas",
    name: "Kartikeya Niwas",
    short_code: "KN",
    badge_color: "#0f766e",
    crest_url: "/assets/plates/team-crest-4.png?v=2",
    captain_name: "Samim SK",
    owner_name: "Yuvraj Singh",
  },
  {
    id: "mess-building",
    slug: "shankar-niwas",
    name: "Shankar Niwas",
    short_code: "SH",
    badge_color: "#b45309",
    crest_url: "/assets/plates/team-crest-5.png?v=2",
    captain_name: "Aditya Sinha",
    owner_name: "Ayush Dubey",
  },
];

const LEGACY_BUILDING_NAMES: Record<string, BuildingName> = {
  "New Building": "Kartikeya Niwas",
  "Mess Building": "Shankar Niwas",
};

const LEGACY_BUILDING_SLUGS: Record<string, string> = {
  "new-building": "kartikeya-niwas",
  "mess-building": "shankar-niwas",
};

export function findBuildingConfig(idOrSlug: string) {
  const normalizedSlug = LEGACY_BUILDING_SLUGS[idOrSlug] ?? idOrSlug;
  return (
    BUILDING_CONFIGS.find(
      (b) =>
        b.id === idOrSlug ||
        b.slug === idOrSlug ||
        b.slug === normalizedSlug
    ) ?? null
  );
}

export function getBuildingLeadership(teamIdOrSlug: string): {
  captain: string;
  owner: string;
} | null {
  const match = findBuildingConfig(teamIdOrSlug);
  if (!match) return null;
  return { captain: match.captain_name, owner: match.owner_name };
}

export function isRetainedPlayer(player: {
  status: string;
  final_price: number | null;
  winning_team_id: string | null;
}): boolean {
  return player.status === "SOLD" && Boolean(player.winning_team_id) && (player.final_price ?? 0) === 0;
}

export function getRetainedRoleBadge(
  player: {
    full_name: string;
    status: string;
    final_price: number | null;
    winning_team_id: string | null;
  },
  teamId?: string | null
): string | null {
  if (!isRetainedPlayer(player)) return null;
  const cfg = findBuildingConfig(teamId || player.winning_team_id || "");
  if (!cfg) return "Retained";
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
  const pNorm = norm(player.full_name);
  const capNorm = norm(cfg.captain_name);
  const ownNorm = norm(cfg.owner_name);
  if (pNorm === capNorm || pNorm.startsWith(capNorm) || capNorm.startsWith(pNorm)) {
    return "Captain · Retained";
  }
  if (pNorm === ownNorm || pNorm.startsWith(ownNorm) || ownNorm.startsWith(pNorm)) {
    return "Owner · Retained";
  }
  return "Retained";
}

export const BUILDING_NAMES: BuildingName[] = BUILDING_CONFIGS.map((b) => b.name);
export const PLAYER_BUILDING_OPTIONS: PlayerBuildingOption[] = [...BUILDING_NAMES, "Others"];

export function normalizeLegacyBuildingName(raw: string): string {
  return LEGACY_BUILDING_NAMES[raw] ?? raw;
}

export function resolveBuildingOption(raw: string): PlayerBuildingOption {
  const mapped = normalizeLegacyBuildingName(raw);
  return PLAYER_BUILDING_OPTIONS.includes(mapped as PlayerBuildingOption)
    ? (mapped as PlayerBuildingOption)
    : "Others";
}
export const PLAYER_ROLES: PlayerRole[] = ["BATSMAN", "BOWLER", "ALL_ROUNDER", "WICKET_KEEPER"];
export const BATTING_STYLES: BattingStyle[] = ["Right-hand", "Left-hand"];
export const BOWLING_STYLES: BowlingStyle[] = ["Fast", "Medium", "Spin", "None"];

export function formatRoleLabel(role: PlayerRole): string {
  switch (role) {
    case "BATSMAN":
      return "Batsman";
    case "BOWLER":
      return "Bowler";
    case "ALL_ROUNDER":
      return "All-Rounder";
    case "WICKET_KEEPER":
      return "Wicket-Keeper";
  }
}

export function formatPoints(amount: number): string {
  return new Intl.NumberFormat("en-US").format(Math.max(0, Math.round(amount)));
}

export function formatLotNumber(lot: number): string {
  return `Lot #${String(lot).padStart(3, "0")}`;
}

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length > 10 && digits.startsWith("91")) {
    return digits.slice(-10);
  }
  return digits;
}

/**
 * Uniform +100 bidding rule:
 * - First click claims the player at BASE_PRICE (100).
 * - Every subsequent bid strictly increases by +100 (100 -> 200 -> 300 -> 400 -> ...).
 */
export function getNextBidAmount(currentHighestBid: number, hasLeadingTeam: boolean): number {
  if (!hasLeadingTeam || currentHighestBid < BASE_PRICE) {
    return BASE_PRICE;
  }
  return currentHighestBid + BID_INCREMENT;
}

/**
 * Reserves 100 pts for every unfilled minimum-squad slot after this potential purchase (up to 11).
 * At 0 bought: reserves 10 * 100 = 1,000 => Max Possible Bid = 9,000 out of 10,000.
 * At 15 bought: squad full => Max Possible Bid = 0.
 */
export function getMaxPossibleBid(
  remainingPurse: number,
  playersBought: number,
  minSquadSize = MIN_SQUAD_SIZE,
  maxSquadSize = MAX_SQUAD_SIZE
): number {
  if (playersBought >= maxSquadSize) return 0;
  const slotsReservedAfterThis = Math.max(0, minSquadSize - (playersBought + 1));
  const reservePoints = slotsReservedAfterThis * BASE_PRICE;
  return Math.max(0, remainingPurse - reservePoints);
}

export interface BidEligibilityResult {
  allowed: boolean;
  nextBid: number;
  reason: string | null;
}

export function evaluateBidEligibility(
  team: TeamRecord,
  session: AuctionSessionRecord
): BidEligibilityResult {
  const hasLeader = Boolean(session.highest_team_id);
  const nextBid = getNextBidAmount(session.highest_bid, hasLeader);

  if (!session.active_player_id) {
    return { allowed: false, nextBid, reason: "No player currently on the auction stage." };
  }
  if (session.state !== "LIVE") {
    return { allowed: false, nextBid, reason: "Auction is currently paused by the Admin." };
  }
  if (team.id === session.highest_team_id) {
    return { allowed: false, nextBid, reason: "Your building already holds the highest bid." };
  }
  if (team.players_bought >= team.max_squad_size) {
    return { allowed: false, nextBid, reason: `Squad limit reached (${team.max_squad_size}/${team.max_squad_size}).` };
  }
  if (nextBid > team.max_possible_bid) {
    return {
      allowed: false,
      nextBid,
      reason: `Exceeds max safe bid (${formatPoints(team.max_possible_bid)} pts left after min-${team.min_squad_size} reserve).`,
    };
  }
  return { allowed: true, nextBid, reason: null };
}

/**
 * Builds two 5-step rows showing the +100 progression around the current bid.
 */
export function getLadderRows(currentBid: number): { top: number[]; bottom: Array<number | string> } {
  const stepBase = currentBid <= 900 ? 100 : Math.floor((currentBid - 100) / 500) * 500 - 400;
  const start = Math.max(100, stepBase);
  const top = [0, 1, 2, 3, 4].map((i) => start + i * 100);
  const bottomStart = start + 500;
  const bottom: Array<number | string> = [0, 1, 2, 3].map((i) => bottomStart + i * 100);
  bottom.push(`${bottomStart + 400}+`);
  return { top, bottom };
}
