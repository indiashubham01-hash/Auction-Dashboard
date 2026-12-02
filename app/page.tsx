"use client";

import { ArrowRight, BarChart3, Gavel, MonitorPlay, ShieldCheck, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { ProsceniumStage } from "@/components/ProsceniumStage";
import { SoldCelebrationModal } from "@/components/SoldCelebrationModal";
import { AuctionProvider, useAuction } from "@/lib/auction-store";
import { formatPoints } from "@/lib/bidding-engine";

function LiveStageInner() {
  const { snapshot, connected } = useAuction();
  const players = snapshot?.players ?? [];
  const teams = snapshot?.teams ?? [];
  const session = snapshot?.session;

  const soldCount = players.filter((p) => p.status === "SOLD").length;
  const verifiedCount = players.filter((p) => p.status === "VERIFIED").length;
  const pendingCount = players.filter((p) => p.status === "PENDING").length;
  const totalSpent = teams.reduce((s, t) => s + (t.total_purse - t.remaining_purse), 0);

  return (
    <main className="min-h-screen w-full bg-[#0b0918] text-[#f6f1e2]">
      {/* Mobile-only header bar on `/` so phone visitors have top navigation; desktop stage uses integrated comp header */}
      <div className="border-b border-[#c99031]/70 bg-[#0a0824] px-4 py-3 lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <img src="/assets/plates/tournament-crest.png" alt="MLV Crest" className="h-9 w-9 object-contain" />
            <div>
              <p
                className="m-0 text-base font-bold uppercase text-[#f7f4e7]"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                MLV TOURNAMENT CRICKET AUCTION
              </p>
              <p className="m-0 text-[11px] text-[#e4d4c3]">MLV PG Service &amp; Mess</p>
            </div>
          </div>
          <Link
            href="/projector"
            className="rounded-md border border-[#fb7185]/60 bg-[#b4193a] px-2.5 py-1 text-xs font-semibold text-white no-underline"
          >
            Projector
          </Link>
        </div>
        <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center text-xs">
          <Link href="/" className="rounded bg-[#f6ce6c] px-2 py-1.5 font-semibold text-[#0b0918] no-underline">
            Stage
          </Link>
          <Link href="/register" className="rounded border border-[#c99031]/50 bg-[#140e24] px-2 py-1.5 text-[#f6f1e2] no-underline">
            Register
          </Link>
          <Link href="/bidder" className="rounded border border-[#c99031]/50 bg-[#140e24] px-2 py-1.5 text-[#f6f1e2] no-underline">
            Bidder
          </Link>
          <Link href="/admin" className="rounded border border-[#c99031]/50 bg-[#140e24] px-2 py-1.5 text-[#f6f1e2] no-underline">
            Admin
          </Link>
        </div>
      </div>

      <ProsceniumStage snapshot={snapshot} connected={connected} mode="stage" />

      {/* Below-the-fold Tournament Portal Gateway & Real-Time Metrics */}
      <section
        aria-label="Tournament Portals and Live Stats"
        className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-8"
      >
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#c99031]/30 pb-4">
          <div>
            <h2
              className="m-0 text-2xl font-bold uppercase tracking-wide text-[#f6ce6c] sm:text-3xl"
              style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
            >
              Tournament Portals &amp; Live Database Pulse
            </h2>
            <p className="m-0 mt-1 text-sm text-[#cab6a6]">
              All 5 participating buildings sync in real time over server database state with strict +100 bid increments.
            </p>
          </div>
          <Link
            href="/squads"
            className="inline-flex items-center gap-2 rounded-lg border border-[#c99031] bg-[#160f28] px-4 py-2 text-sm font-semibold text-[#f6ce6c] no-underline transition hover:bg-[#23173e]"
          >
            <BarChart3 className="h-4 w-4" />
            View Squads, Analytics &amp; Exports
          </Link>
        </div>

        {/* Live Telemetry Summary Strip */}
        <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#c99031]/50 bg-[#110c21] p-4">
            <p className="m-0 text-xs font-semibold uppercase tracking-wider text-[#cab6a6]">
              Verified Auction Pool
            </p>
            <p
              className="m-0 mt-1 tabular-nums text-3xl font-bold text-[#f6f1e2]"
              style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
            >
              {verifiedCount}
            </p>
          </div>
          <div className="rounded-xl border border-[#c99031]/50 bg-[#110c21] p-4">
            <p className="m-0 text-xs font-semibold uppercase tracking-wider text-[#cab6a6]">
              Pending Approvals
            </p>
            <p
              className="m-0 mt-1 tabular-nums text-3xl font-bold text-[#fbbf24]"
              style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
            >
              {pendingCount}
            </p>
          </div>
          <div className="rounded-xl border border-[#c99031]/50 bg-[#110c21] p-4">
            <p className="m-0 text-xs font-semibold uppercase tracking-wider text-[#cab6a6]">
              Players Sold
            </p>
            <p
              className="m-0 mt-1 tabular-nums text-3xl font-bold text-[#67e8f9]"
              style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
            >
              {soldCount}
            </p>
          </div>
          <div className="rounded-xl border border-[#c99031]/50 bg-[#110c21] p-4">
            <p className="m-0 text-xs font-semibold uppercase tracking-wider text-[#cab6a6]">
              Total Points Spent
            </p>
            <p
              className="m-0 mt-1 tabular-nums text-3xl font-bold text-[#f6ce6c]"
              style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
            >
              {formatPoints(totalSpent)}
            </p>
          </div>
        </div>

        {/* 4 Distinct Portal Launchers + Squads */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            href="/register"
            className="group flex flex-col justify-between rounded-xl border border-[#c99031]/65 bg-gradient-to-b from-[#17112a] to-[#0d0a1a] p-5 no-underline transition hover:border-[#f6ce6c]"
          >
            <div>
              <div className="mb-3 flex items-center justify-between">
                <UserPlus className="h-6 w-6 text-[#f6ce6c]" />
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                    session?.registrations_open
                      ? "border border-[#22d3ee]/50 bg-[#0d3342] text-[#67e8f9]"
                      : "border border-[#f43f5e]/50 bg-[#4c0d1b] text-[#fecdd3]"
                  }`}
                >
                  {session?.registrations_open ? "Open" : "Closed"}
                </span>
              </div>
              <h3
                className="m-0 text-xl font-bold uppercase text-[#f7f4e7]"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                Player Registration Portal
              </h3>
              <p className="m-0 mt-1.5 text-sm text-[#cab6a6]">
                Submit player profile with mandatory cropped photo, playing style, and building details.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#f6ce6c] group-hover:translate-x-1 transition-transform">
              Open Registration <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>

          <Link
            href="/bidder"
            className="group flex flex-col justify-between rounded-xl border border-[#c99031]/65 bg-gradient-to-b from-[#17112a] to-[#0d0a1a] p-5 no-underline transition hover:border-[#67e8f9]"
          >
            <div>
              <div className="mb-3 flex items-center justify-between">
                <Gavel className="h-6 w-6 text-[#67e8f9]" />
                <span className="rounded-full border border-[#c99031]/50 bg-[#211734] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#f6ce6c]">
                  5 Buildings
                </span>
              </div>
              <h3
                className="m-0 text-xl font-bold uppercase text-[#f7f4e7]"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                Team / Building Bidder
              </h3>
              <p className="m-0 mt-1.5 text-sm text-[#cab6a6]">
                Dedicated login per hostel building to place live +100 bids, track max bid, and view squad.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#67e8f9] group-hover:translate-x-1 transition-transform">
              Open Bidder Console <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>

          <Link
            href="/admin"
            className="group flex flex-col justify-between rounded-xl border border-[#c99031]/65 bg-gradient-to-b from-[#17112a] to-[#0d0a1a] p-5 no-underline transition hover:border-[#fb7185]"
          >
            <div>
              <div className="mb-3 flex items-center justify-between">
                <ShieldCheck className="h-6 w-6 text-[#fb7185]" />
                <span className="rounded-full border border-[#fb7185]/50 bg-[#4a0b17] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#fecdd3]">
                  Protected
                </span>
              </div>
              <h3
                className="m-0 text-xl font-bold uppercase text-[#f7f4e7]"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                Admin / Auctioneer Desk
              </h3>
              <p className="m-0 mt-1.5 text-sm text-[#cab6a6]">
                Verify registered records, inspect private phone/room details, control lots, dual-bid, undo &amp; confirm SOLD.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#fb7185] group-hover:translate-x-1 transition-transform">
              Open Admin Control <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>

          <Link
            href="/projector"
            className="group flex flex-col justify-between rounded-xl border border-[#c99031]/65 bg-gradient-to-b from-[#17112a] to-[#0d0a1a] p-5 no-underline transition hover:border-[#f6ce6c]"
          >
            <div>
              <div className="mb-3 flex items-center justify-between">
                <MonitorPlay className="h-6 w-6 text-[#f6ce6c]" />
                <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#e2dad1]">
                  Read-Only Hall
                </span>
              </div>
              <h3
                className="m-0 text-xl font-bold uppercase text-[#f7f4e7]"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                Projector &amp; Squads View
              </h3>
              <p className="m-0 mt-1.5 text-sm text-[#cab6a6]">
                Clean fullscreen projector view for the tournament hall plus full CSV / Excel / PDF exports.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#f6ce6c] group-hover:translate-x-1 transition-transform">
              Launch Hall Projector <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        </div>

        {/* Building Squads Shortcut Strip */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#c99031]/35 bg-[#0f0b20] px-5 py-3.5">
          <div className="flex items-center gap-2.5 text-sm text-[#d6cec5]">
            <Users className="h-4 w-4 text-[#f6ce6c]" />
            <span>
              <strong className="text-[#f6f1e2]">5 Participating Buildings:</strong>{" "}
              Parmeshwar Niwas · Shiv Niwas · Ganesh Niwas · New Building · Mess Building
            </span>
          </div>
          <Link
            href="/squads"
            className="text-xs font-bold uppercase tracking-wider text-[#67e8f9] no-underline hover:underline"
          >
            Inspect Live Rosters &rarr;
          </Link>
        </div>
      </section>

      <SoldCelebrationModal banner={session?.last_sold_banner ?? null} />
    </main>
  );
}

export default function Page() {
  return (
    <AuctionProvider scope="public">
      <LiveStageInner />
    </AuctionProvider>
  );
}
