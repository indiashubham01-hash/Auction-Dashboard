"use client";

import { Menu, MonitorPlay, Radio, ShieldCheck, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { AuctionSessionRecord } from "@/lib/auction-types";

interface StageHeaderProps {
  activeRoute: "stage" | "register" | "bidder" | "admin" | "squads";
  session?: AuctionSessionRecord | null;
  connected?: boolean;
  backend?: "sqlite" | "supabase" | "postgres";
  persistent?: boolean;
  isolatedTitle?: string;
}

const PUBLIC_NAV_ITEMS = [
  { key: "stage" as const, label: "Live Stage", href: "/" },
  { key: "squads" as const, label: "Squads & Stats", href: "/squads" },
];

const ADMIN_NAV_ITEMS = [
  { key: "stage" as const, label: "Live Stage", href: "/" },
  { key: "register" as const, label: "Register", href: "/register" },
  { key: "admin" as const, label: "Admin Desk", href: "/admin" },
  { key: "squads" as const, label: "Squads & Stats", href: "/squads" },
];

export function StageHeader({
  activeRoute,
  session,
  connected = true,
  backend,
  persistent = true,
  isolatedTitle,
}: StageHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const round = session?.current_round ?? 1;
  const playState = session?.state ?? "IDLE";

  // Registration & Bidder portals are strictly isolated: zero cross-links to other dashboards
  const isIsolatedPortal = activeRoute === "register" || activeRoute === "bidder";
  const navItems = activeRoute === "admin" ? ADMIN_NAV_ITEMS : PUBLIC_NAV_ITEMS;
  const dbStatusLabel =
    persistent === false
      ? "Temp /tmp (No Cloud DB)"
      : !connected
      ? "Reconnecting"
      : backend === "supabase"
      ? "Supabase Synced"
      : backend === "postgres"
      ? "Postgres Synced"
      : "DB Synced";

  return (
    <header className="sticky top-0 z-40 border-b border-[#c99031]/70 bg-gradient-to-b from-[#0a0824] via-[#0d0a20] to-[#0a0819]/95 shadow-[0_6px_24px_rgba(4,2,10,0.75)] backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src="/assets/plates/tournament-crest.png"
            alt="MLV Tournament Crest"
            className="h-11 w-11 shrink-0 object-contain sm:h-12 sm:w-12"
          />
          <div className="min-w-0">
            <p
              className="m-0 truncate text-lg font-bold uppercase tracking-[0.04em] text-[#f7f4e7] sm:text-2xl"
              style={{ fontFamily: "'Barlow Condensed', sans-serif", lineHeight: 1.05 }}
            >
              MLV TOURNAMENT CRICKET AUCTION
            </p>
            <p
              className="m-0 flex items-center gap-2 text-xs font-medium tracking-[0.03em] text-[#e4d4c3] sm:text-sm"
              style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
            >
              <span>MLV PG Service &amp; Mess</span>
              <span
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] uppercase tracking-wider ${
                  persistent === false
                    ? "border-[#f43f5e]/70 bg-[#4c0d1b] text-[#fecdd3]"
                    : "border-white/15 bg-white/5"
                }`}
              >
                <Radio
                  className={`h-3 w-3 ${
                    persistent === false
                      ? "text-[#fb7185]"
                      : connected
                      ? "text-[#22d3ee]"
                      : "text-[#f59e0b]"
                  }`}
                />
                {dbStatusLabel}
              </span>
            </p>
          </div>
        </div>

        {isIsolatedPortal ? (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#c99031]/65 bg-[#161028] px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#f6ce6c]">
              {activeRoute === "register" ? (
                <>
                  <UserPlus className="h-3.5 w-3.5 text-[#67e8f9]" />
                  {isolatedTitle || "Player Registration Only"}
                </>
              ) : (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 text-[#67e8f9]" />
                  {isolatedTitle || "Team Bidder Portal"}
                </>
              )}
            </span>
          </div>
        ) : (
          <>
            {/* Desktop navigation */}
            <nav aria-label="Portal Navigation" className="hidden items-center gap-5 lg:flex">
              {navItems.map((item) => {
                const isActive = item.key === activeRoute;
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    className={`border-b-2 py-1 text-sm font-medium no-underline transition-colors ${
                      isActive
                        ? "border-[#f6ce6c] text-[#f6f1e2]"
                        : "border-transparent text-[#d6cec5] hover:text-[#f6ce6c]"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}

              <Link
                href="/projector"
                className="inline-flex items-center gap-2 rounded-lg border border-[#fb7185]/65 bg-gradient-to-b from-[#d81b47] via-[#b4193a] to-[#7c0e28] px-3.5 py-1.5 text-base font-semibold tracking-[0.04em] text-[#fff2f5] no-underline shadow-[0_4px_18px_rgba(180,25,58,0.5)] transition hover:brightness-110"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    playState === "LIVE"
                      ? "bg-[#38bdf8] shadow-[0_0_10px_#38bdf8]"
                      : playState === "PAUSED"
                      ? "bg-[#fbbf24]"
                      : "bg-[#f6ce6c]"
                  }`}
                />
                <span>
                  {playState === "LIVE"
                    ? `LIVE ROUND ${round}`
                    : playState === "PAUSED"
                    ? `PAUSED · R${round}`
                    : `PROJECTOR · R${round}`}
                </span>
                <MonitorPlay className="h-4 w-4 opacity-90" />
              </Link>
            </nav>

            {/* Mobile menu button */}
            <div className="flex items-center gap-2 lg:hidden">
              <Link
                href="/projector"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#fb7185]/60 bg-gradient-to-b from-[#d81b47] to-[#7c0e28] px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wide text-[#fff2f5] no-underline"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                <span className="h-2 w-2 rounded-full bg-[#38bdf8]" />
                Projector
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen((v) => !v)}
                className="inline-flex items-center justify-center rounded-md border border-[#c99031]/70 bg-[#171226] p-2 text-[#f6f1e2]"
                aria-label="Toggle navigation menu"
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </>
        )}
      </div>

      {!isIsolatedPortal && mobileOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="border-t border-[#c99031]/40 bg-[#0d0a1a] px-4 py-3 lg:hidden"
        >
          <div className="grid grid-cols-2 gap-2">
            {navItems.map((item) => {
              const isActive = item.key === activeRoute;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`rounded-md border px-3 py-2 text-center text-sm font-medium no-underline ${
                    isActive
                      ? "border-[#f6ce6c] bg-[#1b1230] text-[#f6ce6c]"
                      : "border-[#c99031]/35 bg-[#120d22] text-[#e2dad1]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
