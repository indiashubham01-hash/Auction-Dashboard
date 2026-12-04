export type PlayerRole = "BATSMAN" | "BOWLER" | "ALL_ROUNDER" | "WICKET_KEEPER";
export type BattingStyle = "Right-hand" | "Left-hand";
export type BowlingStyle = "Fast" | "Medium" | "Spin" | "None";
export type PlayerStatus = "PENDING" | "VERIFIED" | "UNDER_HAMMER" | "SOLD" | "UNSOLD" | "REJECTED";
export type AuctionSessionState = "IDLE" | "LIVE" | "PAUSED";

export type BuildingName =
  | "Parmeshwar Niwas"
  | "Shiv Niwas"
  | "Ganesh Niwas"
  | "Kartikeya Niwas"
  | "Shankar Niwas";

export type PlayerBuildingOption = BuildingName | "Others";

export interface TeamRecord {
  id: string;
  slug: string;
  name: BuildingName;
  short_code: string;
  badge_color: string;
  crest_url: string;
  total_purse: number;
  remaining_purse: number;
  min_squad_size: number;
  max_squad_size: number;
  players_bought: number;
  max_possible_bid: number;
  created_at: string;
}

export interface PlayerRecord {
  id: string;
  lot_number: number;
  full_name: string;
  photo_url: string;
  building: PlayerBuildingOption;
  room_number?: string; // Admin-only in API responses
  phone_number?: string; // Admin-only in API responses
  role: PlayerRole;
  batting_style: BattingStyle;
  bowling_style: BowlingStyle;
  bio: string;
  base_price: number;
  final_price: number | null;
  status: PlayerStatus;
  winning_team_id: string | null;
  round_number: number;
  created_at: string;
  updated_at: string;
}

export interface BidRecord {
  id: number;
  player_id: string;
  team_id: string;
  team_name: string;
  amount: number;
  round_number: number;
  created_at: string;
}

export interface SoldCelebrationBanner {
  id: string;
  player_id: string;
  player_name: string;
  player_photo_url: string;
  player_role: PlayerRole;
  lot_number: number;
  team_id: string;
  team_name: string;
  team_crest_url: string;
  final_price: number;
  confirmed_at: string;
}

export interface AuctionSessionRecord {
  id: string;
  title: string;
  organizer: string;
  active_player_id: string | null;
  highest_bid: number;
  highest_team_id: string | null;
  current_round: number;
  state: AuctionSessionState;
  registrations_open: boolean;
  last_sold_banner: SoldCelebrationBanner | null;
  updated_at: string;
}

export interface AuctionSnapshot {
  backend: "sqlite" | "supabase" | "postgres";
  persistent: boolean;
  persistenceReason?: string;
  sig?: string;
  scope: "public" | "admin";
  session: AuctionSessionRecord;
  teams: TeamRecord[];
  players: PlayerRecord[];
  activePlayer: PlayerRecord | null;
  activeBids: BidRecord[];
  serverTime: string;
}

export interface PortableAuctionBackup {
  version: 1;
  exportedAt: string;
  session: AuctionSessionRecord;
  teams: TeamRecord[];
  players: PlayerRecord[];
}

export interface AuthSessionUser {
  role: "admin" | "bidder";
  teamId?: string;
  teamName?: string;
  username: string;
}
