-- Retain each building's Captain & Owner (2/15 retained per building) at 0 PTS (without deducting 10,000 purse):
--   1. Parmeshwar Niwas ('parmeshwar-niwas'): #28 KARTIK RAJ (Captain), #38 Ankit Raj (Owner)
--   2. Shiv Niwas ('shiv-niwas'):             #31 Aditya Kumar (Captain), #43 Abhishek Kumar (Owner)
--   3. Ganesh Niwas ('ganesh-niwas'):         #36 Harsh Raj (Captain), #29 Aman Gupta (Owner)
--   4. Kartikeya Niwas ('new-building'):      #7  Samim sk (Captain), #27 Yuvraj singh (Owner)
--   5. Shankar Niwas ('mess-building'):       #45 Aditya Sinha (Captain), #18 Ayush Dubey (Owner)

UPDATE public.players
SET status = 'SOLD'::player_status,
    final_price = 0,
    winning_team_id = CASE lot_number
      WHEN 28 THEN 'parmeshwar-niwas'
      WHEN 38 THEN 'parmeshwar-niwas'
      WHEN 31 THEN 'shiv-niwas'
      WHEN 43 THEN 'shiv-niwas'
      WHEN 36 THEN 'ganesh-niwas'
      WHEN 29 THEN 'ganesh-niwas'
      WHEN 7  THEN 'new-building'
      WHEN 27 THEN 'new-building'
      WHEN 45 THEN 'mess-building'
      WHEN 18 THEN 'mess-building'
      ELSE winning_team_id
    END,
    updated_at = now()
WHERE lot_number IN (28, 38, 31, 43, 36, 29, 7, 27, 45, 18);

UPDATE public.auction_sessions
SET updated_at = now()
WHERE id = 'mlv-main-session';
