# MLV Tournament Cricket Auction

Real-time hostel tournament cricket auction platform organized by **MLV PG Service & Mess**, built with **Next.js App Router**, **Tailwind CSS**, **built-in SQLite (`node:sqlite`) + SSE Real-Time Sync**, and turnkey **Supabase PostgreSQL / Realtime / Storage** support.

## Core Rules & Zero Dummy Data

- **Clean Database Startup:** Zero fake/dummy players or bids are pre-seeded. Only the 5 participating hostel buildings start pre-configured at `10,000` points each (`0/15` squad).
- **Mandatory Photo Registration:** Players register at `/register` (isolated view showing only Registration) with required cropped photo upload (`384x384` interactive square/circle cropper), role, batting/bowling style, Hostel/Building (`Parmeshwar Niwas`, `Shiv Niwas`, `Ganesh Niwas`, `New Building`, `Mess Building`, or `Others`), room/location details, and unique phone number validation.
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
| `/bidder/new-building` | Protected | New Building Dedicated Bidder Console |
| `/bidder/mess-building` | Protected | Mess Building Dedicated Bidder Console |
| `/admin` | Protected | Admin Control Room (Private Contacts, Approvals, Queue, Dual Bidding, Undo, Delete, SOLD/UNSOLD, Reset & Exports) |

## Environment Variables (Vercel & Local Security)

No passcodes are displayed in the UI or stored in browser hints. Configure custom passcodes cleanly via environment variables (see [`.env.example`](.env.example)):

- `ADMIN_USERNAME` / `ADMIN_PASSWORD`
- `BIDDER_PASS_PARMESHWAR`, `BIDDER_PASS_SHIV`, `BIDDER_PASS_GANESH`, `BIDDER_PASS_NEW`, `BIDDER_PASS_MESS`
- `AUTH_SESSION_SECRET`

## Cloud Supabase Setup (Required for Vercel Production Persistence)

Vercel serverless functions are stateless, so configure Supabase for persistent multi-device storage on Vercel:

1. Run [`supabase/migrations/001_auction_schema.sql`](supabase/migrations/001_auction_schema.sql) in your Supabase SQL Editor.
2. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to `.env.local` (and in Vercel Project Settings -> Environment Variables).
3. Redeploy so API routes use Supabase PostgreSQL, `player-photos` Storage, and Realtime.
