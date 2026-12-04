-- Rename participating buildings:
--   New Building  -> Kartikeya Niwas (slug: kartikeya-niwas, code: KN)
--   Mess Building -> Shankar Niwas   (slug: shankar-niwas,   code: SH)
-- Keeps internal team IDs ('new-building', 'mess-building') intact to preserve foreign keys and active sessions.

UPDATE public.teams
SET slug = 'kartikeya-niwas',
    name = 'Kartikeya Niwas',
    short_code = 'KN'
WHERE id = 'new-building';

UPDATE public.teams
SET slug = 'shankar-niwas',
    name = 'Shankar Niwas',
    short_code = 'SH'
WHERE id = 'mess-building';

UPDATE public.players
SET building = 'Kartikeya Niwas'
WHERE building = 'New Building';

UPDATE public.players
SET building = 'Shankar Niwas'
WHERE building = 'Mess Building';

UPDATE public.auction_sessions
SET last_sold_banner = jsonb_set(last_sold_banner, '{team_name}', '"Kartikeya Niwas"')
WHERE last_sold_banner->>'team_id' = 'new-building';

UPDATE public.auction_sessions
SET last_sold_banner = jsonb_set(last_sold_banner, '{team_name}', '"Shankar Niwas"')
WHERE last_sold_banner->>'team_id' = 'mess-building';

UPDATE public.auction_sessions
SET updated_at = now()
WHERE id = 'mlv-main-session';
