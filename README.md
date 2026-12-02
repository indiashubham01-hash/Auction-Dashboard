# MLV Tournament Cricket Auction

Real-time hostel tournament cricket auction platform organized by **MLV PG Service & Mess**, built with **Next.js App Router**, **Tailwind CSS**, **built-in SQLite (`node:sqlite`) + SSE Real-Time Sync**, and turnkey **Supabase PostgreSQL / Realtime / Storage** support.

## Core Rules & Zero Dummy Data

- **Clean Database Startup:** Zero fake/dummy players or bids are pre-seeded. Only the 5 participating hostel buildings start pre-configured at `10,000` points each (`0/15` squad).
- **Mandatory Photo Registration:** Players register at `/register` with required cropped photo upload (`384x384` interactive square/circle cropper), role, batting/bowling style, building/room, and unique phone number validation.
- **Flat +100 Bid Increment Engine:** Opening claim is `100` points (`100 → 200 → 300 → 400 → 500 → ...`) with atomic server-side transaction locks (`BEGIN IMMEDIATE` in SQLite or `FOR UPDATE` in Supabase Postgres RPCs).
- **Squad & Purse Constraints:** Starting purse `10,000` pts per building, max `15` players per squad, and `11`-player minimum reserve (`Max Possible Bid = Remaining Purse - max(0, (11 - (Bought + 1)) * 100)`).

## Portals

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Live Proscenium Broadcast Stage & Tournament Gateway |
| `/projector` | Public Read-Only | Clean Big-Screen Hall / TV Projector View with Fullscreen |
| `/register` | Public (Admin-gated toggle) | Mandatory Photo Registration Portal |
| `/bidder` | Building Login | Individual Live Bidding & Squad Dashboard per Building |
| `/admin` | Admin Login | Record Inspector (includes Private Room/Phone), Approvals, Queue, Dual Bidding, Undo, SOLD/UNSOLD, Reset & Exports |
| `/squads` | Public | 5 Building Squad Tabs, Analytics Summary & CSV/Excel/PDF Exports |

## Default Portal Access Credentials

Override any credential in `.env.local` (see `.env.example`):

- **Admin / Auctioneer (`/admin`)**:
  - Username: `admin`
  - Passcode: `mlv-admin-2026`
- **Building Bidder Consoles (`/bidder`)**:
  - **Parmeshwar Niwas**: `parmeshwar-niwas` / `parmeshwar100`
  - **Shiv Niwas**: `shiv-niwas` / `shiv100`
  - **Ganesh Niwas**: `ganesh-niwas` / `ganesh100`
  - **New Building**: `new-building` / `new100`
  - **Mess Building**: `mess-building` / `mess100`

## Running Locally

```bash
corepack pnpm install
corepack pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). Data persists automatically in `data/auction.db` and uploaded player photos in `data/uploads/`.

## Optional Cloud Supabase Setup

1. Run the SQL migration [`supabase/migrations/001_auction_schema.sql`](supabase/migrations/001_auction_schema.sql) in your Supabase SQL Editor.
2. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to `.env.local`.
3. Restart the Next.js server; API routes automatically switch to Supabase Postgres, Realtime, and `player-photos` Storage.
