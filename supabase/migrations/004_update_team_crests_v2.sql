-- Update official custom team crest URLs with cache-busting query string (?v=2)

UPDATE public.teams SET crest_url = '/assets/plates/team-crest-1.png?v=2' WHERE id = 'parmeshwar-niwas';
UPDATE public.teams SET crest_url = '/assets/plates/team-crest-2.png?v=2' WHERE id = 'shiv-niwas';
UPDATE public.teams SET crest_url = '/assets/plates/team-crest-3.png?v=2' WHERE id = 'ganesh-niwas';
UPDATE public.teams SET crest_url = '/assets/plates/team-crest-4.png?v=2' WHERE id = 'new-building';
UPDATE public.teams SET crest_url = '/assets/plates/team-crest-5.png?v=2' WHERE id = 'mess-building';

UPDATE public.auction_sessions SET updated_at = now() WHERE id = 'mlv-main-session';
