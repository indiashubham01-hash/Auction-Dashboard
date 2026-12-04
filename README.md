# MLV Tournament Cricket Auction

Real-time hostel tournament cricket auction platform organized by **MLV PG Service & Mess**, built with **Next.js App Router**, **Tailwind CSS**, **built-in SQLite (`node:sqlite`) + SSE Real-Time Sync**, and turnkey **Supabase PostgreSQL / Realtime / Storage** support.

## Core Rules & Zero Dummy Data

- **Clean Database Startup:** Zero fake/dummy players or bids are pre-seeded. Only the 5 participating hostel buildings start pre-configured at `10,000` points each (`0/15` squad).
- **Mandatory Photo Registration:** Players register at `/register` (isolated view showing only Registration) with required cropped photo upload (`384x384` interactive square/circle cropper), role, batting/bowling style, Hostel/Building (`Parmeshwar Niwas`, `Shiv Niwas`, `Ganesh Niwas`, `Kartikeya Niwas`, `Shankar Niwas`, or `Others`), room/location details, and unique phone number validation.
- **Flat +100 Bid Increment Engine:** Opening claim is `100` points (`100 → 200 → 300 → 400 → 500 → ...`) with atomic server-side transaction locks (`BEGIN IMMEDIATE` in SQLite or `FOR UPDATE` in Supabase Postgres RPCs).
- **Squad & Purse Constraints:** Starting purse `10,000` pts per building, max `15` players per squad, and `11`-player minimum reserve (`Max Possible Bid = Remaining Purse - max(0, (11 - (Bought + 1)) * 100)`).

## Isolated Portal Routes

| Route | Access | Purpose |
| --- | --- | --- |
| `/register` | Public (Admin-gated toggle) | Isolated Player Registration Portal (no admin/bidder links) |
| `/` | Public | Live Proscenium Broadcast Stage & Public Overview |
| `/projector` | Public Read-Only | Clean Big-Screen Hall / TV Projector View with Fullscreen |
| `/squads` | Public | 5 Building Squad Tabs, Analytics Summary & CSV/Excel/PDF Exports |
| `/bidder/parmeshwar-niwas` | Protected | Parmeshwar Niwas Dedicated Bidder Console |
| `/bidder/shiv-niwas` | Protected | Shiv Niwas Dedicated Bidder Console |
| `/bidder/ganesh-niwas` | Protected | Ganesh Niwas Dedicated Bidder Console |
| `/bidder/kartikeya-niwas` | Protected | Kartikeya Niwas Dedicated Bidder Console |
| `/bidder/shankar-niwas` | Protected | Shankar Niwas Dedicated Bidder Console |
| `/admin` | Protected | Admin Control Room (Private Contacts, Approvals, Queue, Dual Bidding, Undo, Delete, SOLD/UNSOLD, Reset & Exports) |

## Environment Variables (Vercel & Local Security)

No passcodes are displayed in the UI or stored in browser hints. Configure custom passcodes cleanly via environment variables (see [`.env.example`](.env.example)):

- `ADMIN_USERNAME` / `ADMIN_PASSWORD`
- `BIDDER_PASS_PARMESHWAR`, `BIDDER_PASS_SHIV`, `BIDDER_PASS_GANESH`, `BIDDER_PASS_KARTIKEYA` (or `BIDDER_PASS_NEW`), `BIDDER_PASS_SHANKAR` (or `BIDDER_PASS_MESS`)
- `AUTH_SESSION_SECRET`

## Cloud Database Setup (Required for Vercel Production Persistence)

Vercel serverless functions do not share `/tmp` across requests or cold starts. Connect **either** PostgreSQL or Supabase before accepting live registrations on Vercel:

### Option 1: PostgreSQL / Neon (Recommended — Auto-Initializes Schema)
1. In your Vercel Project, go to **Storage -> Create Database -> Neon Postgres / Postgres** (or add `POSTGRES_URL` / `DATABASE_URL` in **Settings -> Environment Variables**).
2. Redeploy. All tables, constraints, and the 5 hostel buildings auto-initialize on the very first request.

### Option 2: Supabase
1. Run [`supabase/migrations/001_auction_schema.sql`](supabase/migrations/001_auction_schema.sql) in your Supabase SQL Editor.
2. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in Vercel **Settings -> Environment Variables**.
3. Redeploy so API routes use Supabase PostgreSQL, `player-photos` Storage, and Realtime.
