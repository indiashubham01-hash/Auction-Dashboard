# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Tournament Players (Public):** Hostel residents registering for the MLV Tournament Cricket Auction with photo, playing role, batting/bowling style, room/phone contact, and a short highlight bio until the Admin closes registration.
- **Admin / Auctioneer (Protected Login):** Tournament organizer running the live auction from a laptop or tablet—approving/editing/rejecting players, managing the auction queue and random draw, placing fallback bids on behalf of disconnected buildings, undoing mistaken clicks, confirming SOLD / UNSOLD outcomes, pausing/resetting, and exporting rosters/reports.
- **Building Bidders (5 Team Portals, Protected Login per Building):** Captains/owners for **Parmeshwar Niwas**, **Shiv Niwas**, **Ganesh Niwas**, **New Building**, and **Mess Building** bidding live from laptops, tablets, or phones while tracking remaining purse, squad count (`x/15`), and max possible bid.
- **Hall Audience (Public Read-Only Projector):** Spectators watching the live big-screen display in the hostel hall/arena to follow the active player, current highest bidder, next bid amount, bid history, and all 5 buildings' purse summaries in real time.

## Product Purpose

Run a complete, real-time, multi-screen cricket player auction for the **MLV Tournament Cricket Auction** (organized by **MLV PG Service & Mess**), replacing the initial `Gully Premier Auction` (`50,000` purse) prototype with full Supabase persistence, atomic server-side bid locking, player registration, live bidding across 4 distinct portals, and post-auction exports.

## Positioning

An atomic-locked, four-portal live auction stage built specifically for a 5-hostel-building hostel cricket tournament—combining a zero-collision `+100` uniform bidding increment (`100`, `200`, `300`, `400`, `...`), real-time multi-screen sync (with automatic local demo fallback when Supabase keys are absent), and one-click CSV/Excel & PDF roster exports.

## Operating Context

- Live evening/weekend hostel tournament auction in a hall with a central projector/TV screen, an auctioneer laptop/tablet at the stage, 5 building bidding teams on phones/tablets/laptops, and players registering via phones beforehand.
- High-pace live bidding where internet drops can occur, requiring Admin dual-bidding fallback (bidding on behalf of any building) and instant Undo Last Bid recovery.
- Seeded demo credentials and sample data must allow immediate end-to-end testing of Admin and all 5 Buildings without external setup, while supporting full Supabase Auth, Storage, Postgres atomic RPCs (`place_bid`, `undo_last_bid`, `confirm_sale`), and Realtime subscriptions.

## Capabilities and Constraints

- **Four Portals:** Public Player Registration Portal, Protected Admin / Auctioneer Dashboard, Protected Building Bidder Dashboard (one login per building), and Public Read-Only Live Projector / Audience View.
- **Player Registration & Verification:** Full Name (req), Profile Photo Upload with square/circle auto-crop preview & fallback avatar, Primary Role (`Batsman`, `Bowler`, `All-Rounder`, `Wicket-Keeper`), Batting Style (`Right-hand` / `Left-hand`), Bowling Style (`Fast`, `Medium`, `Spin`, `None`), Hostel/Building & Phone Number (Admin-only visibility, duplicate phone number blocked), Optional 1-line Bio/Achievements. Admin can toggle Registrations Open/Closed and approve, edit, or reject entries into the Verified Auction Pool.
- **5 Pre-Configured Buildings:** `Parmeshwar Niwas`, `Shiv Niwas`, `Ganesh Niwas`, `New Building`, `Mess Building`, each with a distinct team color badge and dedicated squad table.
- **Budget & Squad Rules:** Starting budget `10,000` bidding points per building; maximum squad size `15` players; minimum squad target `11` players so **Max Possible Bid** reserves `100` points per remaining unfilled slot up to `11` (`remaining_purse - max(0, (11 - (players_bought + 1)) * 100)` when under 11, or `remaining_purse` once 10+ players are bought, subject to `< 15` cap).
- **Smart Validation Rules:** Block a building from bidding if insufficient points for next bid (respecting Max Possible Bid), if squad size reached `15`, or if that building is already the highest bidder.
- **Exact Bidding Rule (+100 Increment):** Base price `100` for every player; every subsequent bid increases strictly by `+100` points (`100 -> 200 -> 300 -> 400 -> 500 -> 600 -> 700 -> ...`). First click claims `100`.
- **Live Sync & Atomicity:** Sub-second real-time sync across Projector, Admin, and all 5 Building dashboards with row-level server locks preventing simultaneous identical-bid collisions. Live bid history log per active player.
- **Admin Controls:** Manual player pick, filter by role, "Random Next Player", Dual Bidding Mode (direct team bid OR admin bid on behalf of any building), Undo Last Bid, Confirm SOLD (celebratory banner + auto roster save & purse deduction), Mark UNSOLD (moves to Unsold Pool for Round 2 / Accelerated Auction), Pause / Reset controls with confirmation prompts.
- **Squads, Analytics & Export:** Dedicated roster tabs for all 5 buildings with role breakdown (`Batsmen`, `Bowlers`, `All-Rounders`, `Wicket-Keepers`); Auction Summary Dashboard (Most Expensive Player, Total Points Spent, Sold vs Remaining, Unsold list); one-click export of individual building rosters and complete auction report as **CSV / Excel** and **PDF**.
- **Backend & Storage:** Supabase (Auth, Storage, Postgres RPCs, Realtime) + built-in local/seeded demo fallback until Supabase environment keys are configured.

## Brand Commitments

- **Event Title:** MLV Tournament Cricket Auction
- **Organizer Credit:** Organized by MLV PG Service & Mess (retained alongside the tournament name)
- **User-Pinned Visual Direction:** Energetic, IPL-style dark sports broadcast UI blended with a **Carnival design**; frontend design must be shown to the user and selected before full application implementation proceeds.

## Evidence on Hand

- Existing Next.js 15 + Tailwind CSS 3.4 repository in `c:\Users\india\OneDrive\Desktop\auction` containing `package.json`, `next.config.ts`, starter `supabase/migrations/001_auction_schema.sql` (needs expansion/update for `10,000` purse, custom ladder, undo, registration settings, and 5 buildings), and an initial `app/page.tsx` prototype using `Gully Premier` copy that will be replaced.
- No live Supabase `.env` keys or external player photos are present yet; seeded roster and demo credentials must be clearly labeled as demo/seed data.

## Product Principles

1. **Zero-Collision Fairness Under Pressure:** Every bid, undo, and sale executes atomically with unambiguous lead state, next-bid pricing, and guardrails against overspending or double-claiming.
2. **Stage-Ready Across Every Screen:** The hall projector stays clean and legible from across a room while phones and tablets give captains instant, thumb-friendly bid execution and Admin full override recovery.
3. **Graceful Continuity Offline or Unconfigured:** If a building captain drops connection, Admin can bid on their behalf; if Supabase keys aren't added yet, demo mode runs the full auction workflow end-to-end.
4. **Private Contact, Public Spectacle:** Player phone numbers and room numbers remain Admin-only while names, photos, cricket profiles, and live bidding flow across public screens.

## Accessibility & Inclusion

- Responsive layout across laptops, tablets, and mobile phones; high-contrast readable typography and status indicators (not relying on team color alone) across dark hall projection and mobile daylight use.
