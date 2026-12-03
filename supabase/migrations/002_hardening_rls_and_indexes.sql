-- Security & Performance Hardening for MLV Tournament Cricket Auction
-- 1. Covering indexes for foreign keys and high-concurrency lookups
CREATE INDEX IF NOT EXISTS players_winning_team_idx
  ON public.players (winning_team_id)
  WHERE winning_team_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS bids_team_id_idx
  ON public.bids (team_id);

CREATE INDEX IF NOT EXISTS bids_session_id_idx
  ON public.bids (session_id);

CREATE INDEX IF NOT EXISTS auction_sessions_active_player_idx
  ON public.auction_sessions (active_player_id)
  WHERE active_player_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS auction_sessions_highest_team_idx
  ON public.auction_sessions (highest_team_id)
  WHERE highest_team_id IS NOT NULL;

-- 2. Security-invoker view so public_players never bypasses RLS
DROP VIEW IF EXISTS public.public_players;
CREATE VIEW public.public_players WITH (security_invoker = true) AS
SELECT
  id, lot_number, full_name, photo_url, building, role, batting_style,
  bowling_style, bio, base_price, final_price, status, winning_team_id,
  round_number, created_at, updated_at
FROM public.players;

-- 3. Enable RLS and lock down public Data API access to service_role only
--    (Next.js App Router API routes enforce auth/privacy and talk via service_role)
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auction_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bids ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.teams, public.players, public.auction_sessions, public.bids, public.public_players
  FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.teams, public.players, public.auction_sessions, public.bids, public.public_players
  TO service_role;

-- 4. Pin search_path on all RPCs and restrict execution to service_role only
ALTER FUNCTION public.place_bid(text, text) SET search_path = public, pg_temp;
ALTER FUNCTION public.undo_last_bid(text) SET search_path = public, pg_temp;
ALTER FUNCTION public.confirm_sale(text) SET search_path = public, pg_temp;
ALTER FUNCTION public.delete_player(text, uuid) SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION
  public.place_bid(text, text),
  public.undo_last_bid(text),
  public.confirm_sale(text),
  public.delete_player(text, uuid)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.place_bid(text, text),
  public.undo_last_bid(text),
  public.confirm_sale(text),
  public.delete_player(text, uuid)
  TO service_role;
