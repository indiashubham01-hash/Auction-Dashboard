"use client";

import { Maximize2, Minimize2, PauseCircle, Radio, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  PortraitLightFallOverlay,
  ProsceniumSpotlights,
  SpotlightPortraitFrame,
} from "@/components/StageSpotlights";
import type { AuctionSnapshot } from "@/lib/auction-types";
import {
  formatLotNumber,
  formatPoints,
  formatRoleLabel,
  getLadderRows,
  getNextBidAmount,
} from "@/lib/bidding-engine";

interface ProsceniumStageProps {
  snapshot: AuctionSnapshot | null;
  connected: boolean;
  mode: "stage" | "projector";
}

export function ProsceniumStage({ snapshot, connected, mode }: ProsceniumStageProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  const session = snapshot?.session;
  const teams = snapshot?.teams ?? [];
  const activePlayer = snapshot?.activePlayer ?? null;
  const activeBids = snapshot?.activeBids ?? [];
  const players = snapshot?.players ?? [];

  const leadingTeam = session?.highest_team_id
    ? teams.find((t) => t.id === session.highest_team_id) ?? null
    : null;

  const currentBid = session?.highest_bid ?? 0;
  const hasLeader = Boolean(leadingTeam && currentBid >= 100);
  const nextBidAmount = getNextBidAmount(currentBid, hasLeader);
  const { top: ladderTop, bottom: ladderBottom } = getLadderRows(currentBid || 100);

  const verifiedCount = players.filter((p) => p.status === "VERIFIED").length;
  const soldCount = players.filter((p) => p.status === "SOLD").length;
  const round = session?.current_round ?? 1;
  const playState = session?.state ?? "IDLE";
  const energizedSpotlights = Boolean(activePlayer && hasLeader && playState === "LIVE");
  const archSpotlightGlow = energizedSpotlights
    ? "drop-shadow(0 0 18px rgba(103,232,249,0.42)) drop-shadow(0 0 10px rgba(246,206,108,0.4))"
    : activePlayer
    ? "drop-shadow(0 0 12px rgba(246,206,108,0.38))"
    : undefined;

  const toggleFullscreen = () => {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  return (
    <div className="w-full">
      {/* Desktop (>= 1024px) Measured Velvet Podium Proscenium Canvas */}
      <div className="hidden lg:block">
        <div className="stage-frame">
          <div className="stage-curtain-bg" aria-hidden="true" />
          <div
            className="r-velvet-curtain-texture opacity-20 pointer-events-none"
            style={{
              backgroundImage: "url('/assets/plates/velvet-curtain-texture.png')",
              backgroundRepeat: "repeat",
            }}
          />
          <ProsceniumSpotlights
            hasPlayer={Boolean(activePlayer)}
            energized={energizedSpotlights}
            bidAmount={currentBid}
            playerId={activePlayer?.id ?? null}
            accentColor={leadingTeam?.badge_color ?? null}
          />
          <div className="stage-apron-floor" aria-hidden="true" />

          {/* Header Bar */}
          <header
            className="r-header-bar z-20 border-b border-[#c99031]/75 bg-gradient-to-b from-[#0a0824] via-[#0d0a20] to-[#0a0819]/95 shadow-[0_6px_24px_rgba(4,2,10,0.75)]"
            data-region="header-bar"
          />

          <figure className="r-tournament-crest z-30 m-0" data-region="tournament-crest">
            <img
              src="/assets/plates/tournament-crest.png"
              alt="MLV Tournament Crest"
              className="h-full w-full object-contain object-center"
            />
          </figure>

          <h1
            className="r-masthead-title z-30 m-0 flex items-center uppercase tracking-[0.04em] text-[#f7f4e7]"
            data-region="masthead-title"
            style={{
              fontFamily: "'Barlow Condensed', 'Kenia', sans-serif",
              fontSize: "calc(34 / 1376 * 100cqw)",
              fontWeight: 700,
              lineHeight: 1.05,
              whiteSpace: "nowrap",
            }}
          >
            MLV TOURNAMENT CRICKET AUCTION
          </h1>

          <p
            className="r-masthead-subtitle z-30 m-0 flex items-center gap-[0.55cqw] whitespace-nowrap text-[#e4d4c3]"
            data-region="masthead-subtitle"
            style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: "calc(17.5 / 1376 * 100cqw)",
              fontWeight: 500,
              letterSpacing: "0.025em",
              lineHeight: 1.05,
            }}
          >
            <span>MLV PG Service &amp; Mess</span>
            <span className={snapshot?.persistent === false ? "text-[#fb7185]" : "text-[#67e8f9]"}>
              ·{" "}
              {snapshot?.persistent === false
                ? "Temp /tmp (No Cloud DB)"
                : connected
                ? snapshot?.backend === "supabase"
                  ? "Supabase Synced"
                  : snapshot?.backend === "postgres"
                  ? "Postgres Synced"
                  : "DB Synced"
                : "Syncing..."}
            </span>
          </p>

          {mode === "stage" ? (
            <nav aria-label="Portal Navigation">
              <Link
                href="/"
                className="r-nav-live-stage z-30 flex items-center justify-center border-b-2 border-[#f6ce6c] text-[#f6f1e2] no-underline transition-colors"
                data-region="nav-live-stage"
                style={{
                  fontFamily: "'Plus Jakarta Sans', 'Barlow Condensed', sans-serif",
                  fontSize: "calc(16.5 / 1376 * 100cqw)",
                  fontWeight: 500,
                }}
              >
                Live Stage
              </Link>
              <Link
                href="/register"
                className="r-nav-register z-30 flex items-center justify-center text-[#e2dad1] no-underline transition-colors hover:text-[#f6ce6c]"
                data-region="nav-register"
                style={{
                  fontFamily: "'Plus Jakarta Sans', 'Barlow Condensed', sans-serif",
                  fontSize: "calc(16.5 / 1376 * 100cqw)",
                  fontWeight: 400,
                }}
              >
                Register
              </Link>
              <Link
                href="/squads"
                className="r-nav-team-bidder z-30 flex items-center justify-center text-[#e2dad1] no-underline transition-colors hover:text-[#f6ce6c]"
                data-region="nav-team-bidder"
                style={{
                  fontFamily: "'Plus Jakarta Sans', 'Barlow Condensed', sans-serif",
                  fontSize: "calc(16.5 / 1376 * 100cqw)",
                  fontWeight: 400,
                }}
              >
                Squads
              </Link>
              <Link
                href="/projector"
                className="r-nav-admin z-30 flex items-center justify-center text-[#e2dad1] no-underline transition-colors hover:text-[#f6ce6c]"
                data-region="nav-admin"
                style={{
                  fontFamily: "'Plus Jakarta Sans', 'Barlow Condensed', sans-serif",
                  fontSize: "calc(16.5 / 1376 * 100cqw)",
                  fontWeight: 400,
                }}
              >
                Projector
              </Link>
            </nav>
          ) : (
            <div className="r-nav-team-bidder z-30 flex items-center justify-end gap-3" style={{ left: "58%", width: "26%" }}>
              <Link
                href="/squads"
                className="rounded-md border border-[#c99031]/60 bg-[#171226] px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#f6ce6c] no-underline hover:border-[#f6ce6c]"
              >
                Squads
              </Link>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#67e8f9]/60 bg-[#0b2a38] px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#a5f3fc]"
              >
                {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                {isFullscreen ? "Exit Fullscreen" : "Fullscreen Hall View"}
              </button>
            </div>
          )}

          <Link
            href={mode === "projector" ? "/" : "/projector"}
            className="r-live-round-pill z-30 flex items-center justify-center gap-[0.55cqw] rounded-lg border border-[#fb7185]/65 bg-gradient-to-b from-[#d81b47] via-[#b4193a] to-[#7c0e28] text-[#fff2f5] no-underline shadow-[0_4px_18px_rgba(180,25,58,0.55)]"
            data-region="live-round-pill"
            style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: "calc(22 / 1376 * 100cqw)",
              fontWeight: 600,
              letterSpacing: "0.04em",
            }}
          >
            <span
              className={`inline-block h-[0.78cqw] w-[0.78cqw] rounded-full ${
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
                ? `PAUSED R${round}`
                : `ROUND ${round} READY`}
            </span>
          </Link>

          {/* Left Panel: Flat +100 Bid Ladder & Live Log */}
          <section
            className="r-ladder-panel z-10 rounded-xl border-2 border-[#d4a44a] bg-gradient-to-b from-[#0f0b26]/95 to-[#090717]/95 shadow-[0_12px_36px_rgba(0,0,0,0.7),inset_0_0_0_1px_rgba(246,206,108,0.25)]"
            data-region="ladder-panel"
            aria-label="Bid Ladder and Live Log"
          />

          <div
            className="r-ladder-heading-badge z-20 rounded-md border-2 border-[#e5c16c] bg-gradient-to-b from-[#171226] to-[#0d0a1a] shadow-[0_4px_14px_rgba(0,0,0,0.65),inset_0_0_0_2px_rgba(246,206,108,0.16)]"
            data-region="ladder-heading-badge"
          />
          <h2
            className="r-ladder-heading z-30 m-0 flex items-center justify-center uppercase text-[#f5ede1]"
            data-region="ladder-heading"
            style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: "calc(27.5 / 1376 * 100cqw)",
              fontWeight: 600,
              letterSpacing: "0.03em",
              lineHeight: 1.0,
              whiteSpace: "nowrap",
            }}
          >
            BID LADDER &amp; LOG
          </h2>

          <div
            className="r-ladder-steps z-20 flex flex-col justify-center gap-[0.55cqw] border-b border-[#c99031]/35 px-[0.45cqw] pb-[0.45cqw]"
            data-region="ladder-steps"
            style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontWeight: 600,
              lineHeight: 1.05,
            }}
          >
            <div
              className="flex items-center justify-between px-[0.25cqw] tabular-nums"
              style={{ fontSize: "calc(24 / 1376 * 100cqw)" }}
            >
              {ladderTop.map((val, idx) => {
                const isCurrent = hasLeader && val === currentBid;
                return (
                  <span key={val} className="flex items-center gap-[0.28cqw]">
                    {idx > 0 && <span className="text-[#c99031]/80 text-[0.65em]">·</span>}
                    <span
                      className={
                        isCurrent
                          ? "rounded-md border border-[#67e8f9] bg-[#104656] px-[0.45cqw] py-[0.06cqw] text-[#a5f3fc] shadow-[0_0_16px_rgba(34,211,238,0.5)]"
                          : "text-[#f4eee1]"
                      }
                    >
                      {val}
                    </span>
                  </span>
                );
              })}
            </div>
            <div
              className="flex items-center justify-between px-[0.25cqw] tabular-nums"
              style={{ fontSize: "calc(20.5 / 1376 * 100cqw)" }}
            >
              {ladderBottom.map((val, idx) => {
                const isCurrent = hasLeader && val === currentBid;
                return (
                  <span key={String(val)} className="flex items-center gap-[0.22cqw]">
                    {idx > 0 && <span className="text-[#c99031]/80 text-[0.65em]">·</span>}
                    <span
                      className={
                        isCurrent
                          ? "rounded-md border border-[#67e8f9] bg-[#104656] px-[0.45cqw] py-[0.06cqw] text-[#a5f3fc] shadow-[0_0_16px_rgba(34,211,238,0.5)]"
                          : "text-[#f4eee1]"
                      }
                    >
                      {val}
                    </span>
                  </span>
                );
              })}
            </div>
          </div>

          {[0, 1, 2, 3].map((rowIndex) => {
            const bid = activeBids[rowIndex];
            return (
              <div
                key={rowIndex}
                className={`r-bid-log-row-${rowIndex + 1} z-20 flex items-center gap-[1.1cqw] border-b border-white/10 text-[#f5f3ee] ${
                  rowIndex === 3 ? "border-b-0" : ""
                }`}
                data-region={`bid-log-row-${rowIndex + 1}`}
                style={{
                  fontFamily: "'Barlow Condensed', sans-serif",
                  fontSize: "calc(26 / 1376 * 100cqw)",
                  fontWeight: 500,
                }}
              >
                {bid ? (
                  <>
                    <span className="w-[3.4cqw] tabular-nums text-[#dec9b2]">
                      {formatPoints(bid.amount)}
                    </span>
                    <span className="truncate">{bid.team_name}</span>
                  </>
                ) : rowIndex === 0 && !hasLeader ? (
                  <span className="text-[0.82em] text-[#cab6a6]">
                    {activePlayer ? "Open at 100 base price — awaiting bids" : "Waiting for Admin to stage a player"}
                  </span>
                ) : (
                  <span className="text-[0.75em] text-[#cab6a6]/35">—</span>
                )}
              </div>
            );
          })}

          {/* Center Proscenium Player Portrait & Gold Arch */}
          <figure className="r-player-portrait z-10 m-0 overflow-hidden bg-[#0c081a]" data-region="player-portrait">
            {activePlayer ? (
              <img
                src={activePlayer.photo_url}
                alt={activePlayer.full_name}
                className="h-full w-full object-cover object-top"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center px-6 pb-8 text-center">
                <img
                  src="/assets/plates/tournament-crest.png"
                  alt="MLV Tournament Stage"
                  className="mb-3 h-[8.5cqw] w-[8.5cqw] object-contain opacity-90"
                />
                <p
                  className="m-0 uppercase tracking-[0.06em] text-[#f6ce6c]"
                  style={{
                    fontFamily: "'Barlow Condensed', sans-serif",
                    fontSize: "calc(26 / 1376 * 100cqw)",
                    fontWeight: 700,
                  }}
                >
                  STAGE READY FOR NEXT LOT
                </p>
                <p
                  className="m-0 mt-1 text-[#d6cec5]"
                  style={{ fontSize: "calc(14.5 / 1376 * 100cqw)" }}
                >
                  Verified Pool: {verifiedCount} · Sold: {soldCount}
                </p>
              </div>
            )}
            <PortraitLightFallOverlay
              hasPlayer={Boolean(activePlayer)}
              energized={energizedSpotlights}
              bidAmount={currentBid}
              playerId={activePlayer?.id ?? null}
              accentColor={leadingTeam?.badge_color ?? null}
            />
            <div
              className="pointer-events-none absolute inset-0 shadow-[inset_0_-28px_28px_-10px_#0b0918]"
              aria-hidden="true"
            />
          </figure>

          <figure
            className="r-arch-crown z-20 m-0 pointer-events-none transition-[filter] duration-500"
            data-region="arch-crown"
            style={{
              height: "calc(var(--r-arch-crown-h) + 0.35%)",
              filter: archSpotlightGlow,
            }}
          >
            <img
              src="/assets/plates/arch-crown.png"
              alt=""
              className="h-full w-full object-cover object-center"
            />
          </figure>
          <figure
            className="r-arch-pillar-left z-20 m-0 pointer-events-none transition-[filter] duration-500"
            data-region="arch-pillar-left"
            style={{ filter: archSpotlightGlow }}
          >
            <img src="/assets/plates/arch-pillar-left.png" alt="" className="h-full w-full object-cover object-center" />
          </figure>
          <figure
            className="r-arch-pillar-right z-20 m-0 pointer-events-none transition-[filter] duration-500"
            data-region="arch-pillar-right"
            style={{ filter: archSpotlightGlow }}
          >
            <img src="/assets/plates/arch-pillar-right.png" alt="" className="h-full w-full object-cover object-center" />
          </figure>
          <figure className="r-nameplate-ribbon z-30 m-0 pointer-events-none" data-region="nameplate-ribbon">
            <img src="/assets/plates/nameplate-ribbon.png" alt="" className="h-full w-full object-cover object-center" />
          </figure>

          <h3
            className="r-player-name z-40 m-0 flex items-center justify-center text-center text-[#0f0a10] truncate px-2"
            data-region="player-name"
            style={{
              fontFamily: "'Barlow Condensed', 'BIZ UDGothic', sans-serif",
              fontSize: "calc(34 / 1376 * 100cqw)",
              fontWeight: 700,
              lineHeight: 1.0,
            }}
          >
            {activePlayer ? activePlayer.full_name : "MLV Auction Podium"}
          </h3>

          <p
            className="r-player-meta z-40 m-0 flex items-center justify-center text-center text-[#241614] truncate whitespace-nowrap px-3"
            data-region="player-meta"
            style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: "calc(14.5 / 1376 * 100cqw)",
              fontWeight: 600,
              lineHeight: 1.05,
            }}
          >
            {activePlayer
              ? `${formatRoleLabel(activePlayer.role)} · ${activePlayer.batting_style} · ${activePlayer.bowling_style} · ${formatLotNumber(activePlayer.lot_number)}`
              : "Awaiting Next Player · Register at /register"}
          </p>

          {/* Right Plaque: Gavel Bid Status */}
          <section
            className="r-bid-plaque-card z-10 rounded-xl border-2 border-[#d4a44a] bg-gradient-to-b from-[#7a1626] via-[#5d101d] to-[#3c0912]"
            data-region="bid-plaque-card"
            aria-label="Live Bid Status"
            style={{
              boxShadow:
                "0 14px 40px rgba(0,0,0,0.75), inset 0 0 0 3px #420810, inset 0 0 0 4.5px rgba(246,206,108,0.45)",
            }}
          />

          <figure className="r-gavel-medallion z-20 m-0 pointer-events-none" data-region="gavel-medallion">
            <img
              src="/assets/plates/gavel-medallion.png"
              alt="Auctioneer Gavel"
              className="h-full w-full object-contain object-center"
            />
          </figure>

          <p
            className="r-current-bid-label z-30 m-0 flex items-center justify-center text-center uppercase text-[#f6cdaa]"
            data-region="current-bid-label"
            style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: "calc(24 / 1376 * 100cqw)",
              fontWeight: 600,
              letterSpacing: "0.04em",
            }}
          >
            {hasLeader ? "CURRENT BID:" : activePlayer ? "BASE OPENING:" : "BASE PRICE:"}
          </p>

          <p
            className="r-current-bid-amount z-30 m-0 flex items-center justify-center text-center uppercase tabular-nums text-[#f7dbb3]"
            data-region="current-bid-amount"
            style={{
              fontFamily: "'Barlow Condensed', 'Iosevka Charon', sans-serif",
              fontSize: "calc(56 / 1376 * 100cqw)",
              fontWeight: 700,
              lineHeight: 0.95,
            }}
          >
            {hasLeader ? `${formatPoints(currentBid)} PTS` : "100 PTS"}
          </p>

          <div
            className="r-leading-banner z-20 pointer-events-none"
            data-region="leading-banner"
            style={{ filter: "drop-shadow(0 0 12px rgba(34,211,238,0.48))" }}
          >
            <div
              className="relative h-full w-full bg-[#67e8f9]"
              style={{
                clipPath: "polygon(3.5% 0%, 96.5% 0%, 100% 50%, 96.5% 100%, 3.5% 100%, 0% 50%)",
                padding: "2px",
              }}
            >
              <div
                className="h-full w-full"
                style={{
                  clipPath: "polygon(3.3% 0%, 96.7% 0%, 100% 50%, 96.7% 100%, 3.3% 100%, 0% 50%)",
                  background: "linear-gradient(90deg, #072c3c 0%, #135c6e 50%, #072c3c 100%)",
                }}
              />
            </div>
          </div>

          <p
            className="r-leading-label z-30 m-0 flex items-center justify-center gap-[0.35cqw] uppercase whitespace-nowrap"
            data-region="leading-label"
            style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: "calc(25.5 / 1376 * 100cqw)",
              fontWeight: 600,
              letterSpacing: "0.02em",
              lineHeight: 1.0,
            }}
          >
            <span className="text-[#7ce4f2]">LEADING:</span>
            <span className="text-[#f5f7f0] truncate max-w-[12.5cqw]">
              {leadingTeam ? leadingTeam.name.toUpperCase() : "AWAITING BID"}
            </span>
          </p>

          <figure className="r-leading-crest-mini z-30 m-0" data-region="leading-crest-mini">
            <img
              src={leadingTeam?.crest_url || "/assets/plates/leading-crest-mini.png"}
              alt={leadingTeam?.name || "Leading Crest"}
              className="h-full w-full object-contain object-center"
            />
          </figure>

          <div
            className="r-next-bid-box z-20 rounded-lg border-2 border-[#d4a44a] bg-gradient-to-b from-[#91212f] via-[#68121e] to-[#460a13] shadow-[inset_0_0_0_1px_rgba(246,206,108,0.3)]"
            data-region="next-bid-box"
            style={{
              left: "calc(var(--r-next-bid-box-x) + 2.6%)",
              width: "calc(var(--r-next-bid-box-w) - 2.6%)",
              top: "calc(var(--r-next-bid-box-y) + 0.5%)",
              height: "calc(var(--r-next-bid-box-h) - 1%)",
            }}
          />

          <figure
            className="r-next-bid-crest z-30 m-0"
            data-region="next-bid-crest"
            style={{ padding: "0.35cqw 0.25cqw 0.2cqw 0.55cqw" }}
          >
            <img
              src="/assets/plates/next-bid-crest.png"
              alt="Next Bid Crest"
              className="h-full w-full object-contain object-center"
            />
          </figure>

          <p
            className="r-next-bid-label z-30 m-0 flex items-center justify-center uppercase text-[#f5c5a1] whitespace-nowrap"
            data-region="next-bid-label"
            style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: "calc(19 / 1376 * 100cqw)",
              fontWeight: 600,
              letterSpacing: "0.04em",
            }}
          >
            NEXT BID (+100):
          </p>

          <p
            className="r-next-bid-amount z-30 m-0 flex items-center justify-center tabular-nums text-[#fff2dc] whitespace-nowrap"
            data-region="next-bid-amount"
            style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: "calc(31 / 1376 * 100cqw)",
              fontWeight: 600,
              lineHeight: 1.0,
            }}
          >
            {formatPoints(nextBidAmount)} PTS
          </p>

          {/* Bottom 5 Building Purse Horizon Plaques */}
          {teams.map((team, idx) => {
            const slot = idx + 1;
            const isLeader = team.id === leadingTeam?.id;
            return (
              <div key={team.id}>
                <div
                  className={`r-team-card-${slot} z-10 rounded-lg border-[1.5px] ${
                    isLeader
                      ? "border-[#67e8f9] bg-gradient-to-b from-[#0f2c40] to-[#081726] shadow-[0_0_24px_rgba(34,211,238,0.48),inset_0_0_0_1.5px_rgba(165,243,252,0.22)]"
                      : "border-[#c99031] bg-gradient-to-b from-[#130e21] to-[#090713] shadow-[0_6px_18px_rgba(0,0,0,0.65),inset_0_0_0_1px_rgba(246,206,108,0.18)]"
                  }`}
                  data-region={`team-card-${slot}`}
                />
                <figure className={`r-team-crest-${slot} z-20 m-0`} data-region={`team-crest-${slot}`}>
                  <img
                    src={team.crest_url}
                    alt={`${team.name} Crest`}
                    className="h-full w-full object-contain object-center"
                  />
                </figure>
                <div
                  className={`r-team-text-${slot} z-20 flex flex-col justify-center pr-[0.2cqw]`}
                  data-region={`team-text-${slot}`}
                >
                  <p
                    className={`m-0 whitespace-nowrap ${isLeader ? "text-[#93e5f7]" : "text-[#f6f4f1]"}`}
                    style={{
                      fontFamily: "'Barlow Condensed', sans-serif",
                      fontSize: "calc(21 / 1376 * 100cqw)",
                      fontWeight: 600,
                      letterSpacing: "-0.01em",
                      lineHeight: 1.05,
                    }}
                  >
                    {team.name}
                  </p>
                  <p
                    className="m-0 mt-[0.28cqw] whitespace-nowrap tabular-nums text-[#d6cec5]"
                    style={{
                      fontFamily: "'Barlow Condensed', sans-serif",
                      fontSize: "calc(16 / 1376 * 100cqw)",
                      fontWeight: 500,
                      letterSpacing: "-0.01em",
                      lineHeight: 1.1,
                    }}
                  >
                    {formatPoints(team.remaining_purse)} · {team.players_bought}/{team.max_squad_size} · Max{" "}
                    {formatPoints(team.max_possible_bid)}
                  </p>
                </div>
              </div>
            );
          })}

          {/* Paused Curtain Banner */}
          {playState === "PAUSED" && (
            <div className="pointer-events-none absolute left-1/2 top-[11%] z-40 -translate-x-1/2 rounded-full border border-[#fbbf24] bg-[#2a1508]/95 px-5 py-1.5 text-sm font-bold uppercase tracking-[0.14em] text-[#fde68a] shadow-[0_8px_24px_rgba(0,0,0,0.8)]">
              <span className="inline-flex items-center gap-2">
                <PauseCircle className="h-4 w-4 text-[#fbbf24]" />
                Auction Paused by Admin
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Tablet & Mobile (< 1024px) Clean Stacked Velvet Podium Layout */}
      <div className="space-y-4 px-3 py-4 sm:px-5 lg:hidden">
        {/* Status strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#c99031]/70 bg-[#120b21] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Radio className={`h-4 w-4 ${connected ? "text-[#22d3ee]" : "text-[#fbbf24]"}`} />
            <span
              className="text-base font-bold uppercase tracking-wider text-[#f6ce6c]"
              style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
            >
              {playState === "LIVE"
                ? `LIVE ROUND ${round}`
                : playState === "PAUSED"
                ? `PAUSED · ROUND ${round}`
                : `ROUND ${round} READY`}
            </span>
          </div>
          {mode === "projector" && (
            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1 rounded border border-[#67e8f9]/60 bg-[#0b2a38] px-2.5 py-1 text-xs font-semibold text-[#a5f3fc]"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Fullscreen
            </button>
          )}
        </div>

        {/* Spotlight Player Card */}
        <div
          className={`relative overflow-hidden rounded-2xl border-2 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.65)] transition-colors duration-500 ${
            energizedSpotlights
              ? "border-[#67e8f9] bg-gradient-to-b from-[#0d2738] via-[#150e28] to-[#0b0918]"
              : "border-[#d4a44a] bg-gradient-to-b from-[#170e29] to-[#0b0918]"
          }`}
        >
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <SpotlightPortraitFrame
              src={activePlayer?.photo_url}
              alt={activePlayer?.full_name}
              hasPlayer={Boolean(activePlayer)}
              energized={energizedSpotlights}
              bidAmount={currentBid}
              playerId={activePlayer?.id ?? null}
              accentColor={leadingTeam?.badge_color ?? null}
              sizeClass="h-44 w-44"
            >
              <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center">
                <img
                  src="/assets/plates/tournament-crest.png"
                  alt="MLV Crest"
                  className="mb-2 h-16 w-16 object-contain"
                />
                <span className="text-xs font-semibold uppercase tracking-wider text-[#f6ce6c]">
                  Awaiting Next Player
                </span>
              </div>
            </SpotlightPortraitFrame>

            <div className="flex-1 text-center sm:text-left">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#f6ce6c]/50 bg-[#2a1026] px-3 py-0.5 text-xs font-semibold uppercase tracking-wider text-[#f6ce6c]">
                <Sparkles className="h-3.5 w-3.5" />
                {activePlayer ? formatLotNumber(activePlayer.lot_number) : `Verified Pool: ${verifiedCount}`}
              </div>
              <h2
                className="m-0 mt-2 text-3xl font-bold uppercase text-[#f7f4e7]"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                {activePlayer ? activePlayer.full_name : "MLV Auction Podium"}
              </h2>
              <p className="m-0 mt-1 text-sm font-medium text-[#d6cec5]">
                {activePlayer
                  ? `${formatRoleLabel(activePlayer.role)} · ${activePlayer.batting_style} Bat · ${activePlayer.bowling_style} Bowl`
                  : "Waiting for Admin to put a verified player under the hammer."}
              </p>
              {activePlayer?.bio && (
                <p className="m-0 mt-2 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-[#cab6a6]">
                  {activePlayer.bio}
                </p>
              )}
            </div>
          </div>

          {/* Mobile Bid Plaque */}
          <div className="mt-4 rounded-xl border-2 border-[#d4a44a] bg-gradient-to-b from-[#7a1626] via-[#5d101d] to-[#3c0912] p-4 text-center">
            <p className="m-0 text-xs font-semibold uppercase tracking-[0.14em] text-[#f6cdaa]">
              {hasLeader ? "Current Highest Bid" : "Base Opening Price"}
            </p>
            <p
              className="m-0 mt-1 tabular-nums text-5xl font-bold text-[#f7dbb3]"
              style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
            >
              {hasLeader ? `${formatPoints(currentBid)} PTS` : "100 PTS"}
            </p>

            <div className="mt-3 flex items-center justify-center gap-2 rounded-lg border border-[#5eead4]/75 bg-gradient-to-r from-[#072c3c] via-[#135c6e] to-[#072c3c] px-4 py-2">
              <span className="text-sm font-bold uppercase tracking-wide text-[#7ce4f2]">
                LEADING:
              </span>
              <span
                className="text-lg font-bold uppercase text-[#f5f7f0]"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                {leadingTeam ? leadingTeam.name : "AWAITING BID"}
              </span>
              {leadingTeam && (
                <img src={leadingTeam.crest_url} alt={leadingTeam.name} className="h-6 w-6 object-contain" />
              )}
            </div>

            <p className="m-0 mt-3 text-sm font-semibold text-[#fff2dc] tabular-nums">
              NEXT BID (+100): <span className="text-[#f6ce6c]">{formatPoints(nextBidAmount)} PTS</span>
            </p>
          </div>
        </div>

        {/* Mobile Bid History */}
        <div className="rounded-xl border border-[#c99031]/70 bg-[#0e0b22] p-4">
          <h3
            className="m-0 mb-2 text-lg font-bold uppercase tracking-wider text-[#f6ce6c]"
            style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
          >
            Live Bid History (+100 Sequence)
          </h3>
          {activeBids.length === 0 ? (
            <p className="m-0 text-sm text-[#cab6a6]">No bids placed on the current lot yet.</p>
          ) : (
            <div className="space-y-1.5">
              {activeBids.slice(0, 6).map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm"
                >
                  <span className="font-semibold text-[#f6f1e2]">{b.team_name}</span>
                  <span className="tabular-nums font-bold text-[#67e8f9]">
                    {formatPoints(b.amount)} PTS
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Mobile 5 Building Purse Strip */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {teams.map((team) => {
            const isLeader = team.id === leadingTeam?.id;
            return (
              <div
                key={team.id}
                className={`flex items-center gap-3 rounded-xl border p-3 ${
                  isLeader
                    ? "border-[#67e8f9] bg-gradient-to-b from-[#0f2c40] to-[#081726]"
                    : "border-[#c99031]/75 bg-[#120d22]"
                }`}
              >
                <img src={team.crest_url} alt={team.name} className="h-11 w-11 shrink-0 object-contain" />
                <div className="min-w-0 flex-1">
                  <p
                    className={`m-0 truncate text-lg font-bold ${
                      isLeader ? "text-[#93e5f7]" : "text-[#f6f4f1]"
                    }`}
                    style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                  >
                    {team.name}
                  </p>
                  <p className="m-0 text-xs tabular-nums text-[#d6cec5]">
                    {formatPoints(team.remaining_purse)} Pts · {team.players_bought}/{team.max_squad_size} · Max{" "}
                    {formatPoints(team.max_possible_bid)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
