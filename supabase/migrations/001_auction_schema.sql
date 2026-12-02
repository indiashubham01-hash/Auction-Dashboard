-- PostgreSQL / Supabase Migration for MLV Tournament Cricket Auction
-- Organized by MLV PG Service & Mess
-- Rules:
--   * 5 Buildings pre-configured with 10,000 starting points & 15 max squad (11 min reserve)
--   * ZERO pre-seeded dummy players or dummy bids
--   * Base price 100 pts; flat +100 increment ladder (100 -> 200 -> 300 -> 400 -> ...)
--   * Row-locked atomic RPCs for place_bid, undo_last_bid, confirm_sale, mark_unsold

do $$ begin
  if not exists (select 1 from pg_type where typname = 'player_role') then
    create type player_role as enum ('BATSMAN','BOWLER','ALL_ROUNDER','WICKET_KEEPER');
  end if;
  if not exists (select 1 from pg_type where typname = 'player_status') then
    create type player_status as enum ('PENDING','VERIFIED','UNDER_HAMMER','SOLD','UNSOLD','REJECTED');
  end if;
end $$;

create table if not exists teams (
  id text primary key,
  slug text not null unique,
  name text not null unique,
  short_code text not null,
  badge_color text not null,
  crest_url text not null,
  total_purse integer not null default 10000,
  remaining_purse integer not null default 10000,
  min_squad_size smallint not null default 11,
  max_squad_size smallint not null default 15,
  created_at timestamptz not null default now()
);

-- Seed ONLY the 5 real participating Hostel Buildings (no dummy players)
insert into teams (id, slug, name, short_code, badge_color, crest_url, total_purse, remaining_purse, min_squad_size, max_squad_size)
values
  ('parmeshwar-niwas', 'parmeshwar-niwas', 'Parmeshwar Niwas', 'PN', '#2563eb', '/assets/plates/team-crest-1.png', 10000, 10000, 11, 15),
  ('shiv-niwas', 'shiv-niwas', 'Shiv Niwas', 'SN', '#0891b2', '/assets/plates/team-crest-2.png', 10000, 10000, 11, 15),
  ('ganesh-niwas', 'ganesh-niwas', 'Ganesh Niwas', 'GN', '#b91c1c', '/assets/plates/team-crest-3.png', 10000, 10000, 11, 15),
  ('new-building', 'new-building', 'New Building', 'NB', '#0f766e', '/assets/plates/team-crest-4.png', 10000, 10000, 11, 15),
  ('mess-building', 'mess-building', 'Mess Building', 'MB', '#b45309', '/assets/plates/team-crest-5.png', 10000, 10000, 11, 15)
on conflict (id) do nothing;

create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  lot_number integer generated always as identity unique,
  full_name text not null,
  photo_url text not null,
  building text not null,
  room_number text not null,
  phone_number text not null,
  phone_normalized text not null unique,
  role player_role not null,
  batting_style text not null default 'Right-hand',
  bowling_style text not null default 'Medium',
  bio text not null default '',
  base_price integer not null default 100 check (base_price = 100),
  final_price integer,
  status player_status not null default 'PENDING',
  winning_team_id text references teams(id),
  round_number integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists auction_sessions (
  id text primary key default 'mlv-main-session',
  title text not null default 'MLV Tournament Cricket Auction',
  organizer text not null default 'MLV PG Service & Mess',
  active_player_id uuid references players(id) on delete set null,
  highest_bid integer not null default 0,
  highest_team_id text references teams(id) on delete set null,
  current_round integer not null default 1,
  state text not null default 'IDLE' check (state in ('IDLE','LIVE','PAUSED')),
  registrations_open boolean not null default true,
  last_sold_banner jsonb,
  updated_at timestamptz not null default now()
);

insert into auction_sessions (id, title, organizer, state, registrations_open)
values ('mlv-main-session', 'MLV Tournament Cricket Auction', 'MLV PG Service & Mess', 'IDLE', true)
on conflict (id) do nothing;

create table if not exists bids (
  id bigint generated always as identity primary key,
  session_id text not null references auction_sessions(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  team_id text not null references teams(id),
  amount integer not null check (amount >= 100 and amount % 100 = 0),
  round_number integer not null default 1,
  created_at timestamptz not null default now()
);

create index if not exists players_status_idx on players(status, lot_number);
create index if not exists bids_player_round_idx on bids(player_id, round_number, id desc);

-- Atomic +100 Bidding RPC (row-locked to guarantee zero simultaneous claim collisions)
create or replace function place_bid(p_session text, p_team text)
returns jsonb
language plpgsql
security definer
as $$
declare
  s auction_sessions;
  t teams;
  squad_count integer;
  next_amount integer;
  reserved_pts integer;
  max_possible integer;
begin
  select * into s from auction_sessions where id = p_session for update;
  if s.active_player_id is null or s.state <> 'LIVE' then
    raise exception 'Auction is not live for bidding';
  end if;
  if s.highest_team_id = p_team then
    raise exception 'Your building is already the highest bidder';
  end if;

  if s.highest_team_id is null or s.highest_bid < 100 then
    next_amount := 100;
  else
    next_amount := s.highest_bid + 100;
  end if;

  select * into t from teams where id = p_team for update;
  if not found then
    raise exception 'Participating building not found';
  end if;

  select count(*) into squad_count from players where winning_team_id = p_team and status = 'SOLD';
  if squad_count >= t.max_squad_size then
    raise exception 'Squad size limit (%) reached', t.max_squad_size;
  end if;

  reserved_pts := greatest(0, (t.min_squad_size - (squad_count + 1)) * 100);
  max_possible := greatest(0, t.remaining_purse - reserved_pts);
  if next_amount > max_possible then
    raise exception 'Bid % exceeds max possible bid (%)', next_amount, max_possible;
  end if;

  insert into bids (session_id, player_id, team_id, amount, round_number)
  values (p_session, s.active_player_id, p_team, next_amount, s.current_round);

  update auction_sessions
  set highest_bid = next_amount, highest_team_id = p_team, last_sold_banner = null, updated_at = now()
  where id = p_session;

  return jsonb_build_object('accepted', true, 'amount', next_amount, 'team_id', p_team);
end;
$$;

-- Atomic Undo Last Bid RPC
create or replace function undo_last_bid(p_session text)
returns jsonb
language plpgsql
security definer
as $$
declare
  s auction_sessions;
  last_bid bids;
  prev_bid bids;
begin
  select * into s from auction_sessions where id = p_session for update;
  if s.active_player_id is null then
    raise exception 'No active player on stage';
  end if;

  select * into last_bid from bids
  where session_id = p_session and player_id = s.active_player_id and round_number = s.current_round
  order by id desc limit 1;

  if not found then
    raise exception 'No bids to undo for current player';
  end if;

  delete from bids where id = last_bid.id;

  select * into prev_bid from bids
  where session_id = p_session and player_id = s.active_player_id and round_number = s.current_round
  order by id desc limit 1;

  update auction_sessions
  set highest_bid = coalesce(prev_bid.amount, 0),
      highest_team_id = prev_bid.team_id,
      updated_at = now()
  where id = p_session;

  return jsonb_build_object('undone', last_bid.amount, 'restored_bid', coalesce(prev_bid.amount, 0));
end;
$$;

-- Atomic Confirm SOLD RPC
create or replace function confirm_sale(p_session text)
returns jsonb
language plpgsql
security definer
as $$
declare
  s auction_sessions;
  p players;
  t teams;
  squad_count integer;
  banner jsonb;
begin
  select * into s from auction_sessions where id = p_session for update;
  if s.active_player_id is null or s.highest_team_id is null or s.highest_bid < 100 then
    raise exception 'Cannot confirm sale without a valid active bid';
  end if;

  select * into p from players where id = s.active_player_id for update;
  select * into t from teams where id = s.highest_team_id for update;

  select count(*) into squad_count from players where winning_team_id = t.id and status = 'SOLD';
  if squad_count >= t.max_squad_size then
    raise exception 'Winning squad already full';
  end if;
  if t.remaining_purse < s.highest_bid then
    raise exception 'Insufficient remaining purse';
  end if;

  update teams set remaining_purse = remaining_purse - s.highest_bid where id = t.id;
  update players
  set status = 'SOLD', final_price = s.highest_bid, winning_team_id = t.id, updated_at = now()
  where id = p.id;

  banner := jsonb_build_object(
    'id', gen_random_uuid()::text,
    'player_id', p.id::text,
    'player_name', p.full_name,
    'player_photo_url', p.photo_url,
    'player_role', p.role::text,
    'lot_number', p.lot_number,
    'team_id', t.id,
    'team_name', t.name,
    'team_crest_url', t.crest_url,
    'final_price', s.highest_bid,
    'confirmed_at', now()
  );

  update auction_sessions
  set active_player_id = null, highest_bid = 0, highest_team_id = null,
      last_sold_banner = banner, updated_at = now()
  where id = p_session;

  return banner;
end;
$$;

-- Atomic Delete Player RPC (refunds winning building purse if player was confirmed SOLD)
create or replace function delete_player(p_session text, p_player uuid)
returns jsonb
language plpgsql
security definer
as $$
declare
  s auction_sessions;
  p players;
  refund_team text := null;
  refund_pts integer := 0;
begin
  select * into p from players where id = p_player for update;
  if not found then
    raise exception 'Player record not found';
  end if;

  select * into s from auction_sessions where id = p_session for update;

  if p.status = 'SOLD' and p.winning_team_id is not null and coalesce(p.final_price, 0) > 0 then
    update teams set remaining_purse = remaining_purse + p.final_price where id = p.winning_team_id;
    refund_team := p.winning_team_id;
    refund_pts := p.final_price;
  end if;

  if s.active_player_id = p.id then
    update auction_sessions
    set active_player_id = null, highest_bid = 0, highest_team_id = null, state = 'IDLE', updated_at = now()
    where id = p_session;
  end if;

  if s.last_sold_banner is not null and (s.last_sold_banner->>'player_id') = p.id::text then
    update auction_sessions set last_sold_banner = null, updated_at = now() where id = p_session;
  end if;

  delete from bids where player_id = p.id;
  delete from players where id = p.id;

  return jsonb_build_object(
    'deleted_name', p.full_name,
    'refunded_team_id', refund_team,
    'refunded_amount', refund_pts,
    'photo_url', p.photo_url
  );
end;
$$;

-- Public-safe player projection view (never leaks room_number / phone_number)
create or replace view public_players as
select
  id, lot_number, full_name, photo_url, building, role, batting_style,
  bowling_style, bio, base_price, final_price, status, winning_team_id,
  round_number, created_at, updated_at
from players;

-- Enable Supabase Realtime replication
do $$ begin
  alter publication supabase_realtime add table auction_sessions, bids, players, teams;
exception when duplicate_object then null;
end $$;

-- Storage bucket for mandatory player photos
insert into storage.buckets (id, name, public)
values ('player-photos', 'player-photos', true)
on conflict (id) do nothing;
