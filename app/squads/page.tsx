"use client";

import { Award, Ban, Download, TrendingUp, Trophy, Users } from "lucide-react";
import { useState } from "react";
import { StageHeader } from "@/components/StageHeader";
import { AuctionProvider, useAuction } from "@/lib/auction-store";
import {
  formatLotNumber,
  formatPoints,
  formatRoleLabel,
  getBuildingLeadership,
  getRetainedRoleBadge,
  isRetainedPlayer,
} from "@/lib/bidding-engine";
import {
  exportBuildingRosterCsv,
  exportBuildingRosterExcel,
  exportBuildingRosterPdf,
  exportFullReportCsv,
  exportFullReportExcel,
  exportFullReportPdf,
} from "@/lib/export-reports";

function SquadsDashboardInner() {
  const { snapshot, connected } = useAuction();
  const [selectedTeamId, setSelectedTeamId] = useState("parmeshwar-niwas");

  const teams = snapshot?.teams ?? [];
  const players = snapshot?.players ?? [];
  const session = snapshot?.session;

  const soldPlayers = players.filter((p) => p.status === "SOLD");
  const retainedPlayers = soldPlayers.filter((p) => isRetainedPlayer(p));
  const auctionSoldPlayers = soldPlayers.filter((p) => !isRetainedPlayer(p));
  const remainingPool = players.filter((p) => p.status === "VERIFIED" || p.status === "UNDER_HAMMER");
  const unsoldPool = players.filter((p) => p.status === "UNSOLD");

  const totalSpent = teams.reduce((sum, t) => sum + (t.total_purse - t.remaining_purse), 0);
  const topPlayer =
    auctionSoldPlayers.length > 0
      ? auctionSoldPlayers.reduce((best, cur) =>
          (cur.final_price ?? 0) > (best.final_price ?? 0) ? cur : best
        )
      : null;
  const topTeam = topPlayer?.winning_team_id
    ? teams.find((t) => t.id === topPlayer.winning_team_id) ?? null
    : null;

  const activeTeam = teams.find((t) => t.id === selectedTeamId) ?? teams[0] ?? null;
  const teamRoster = activeTeam
    ? soldPlayers.filter((p) => p.winning_team_id === activeTeam.id)
    : [];

  const roleBreakdown = {
    BATSMAN: teamRoster.filter((p) => p.role === "BATSMAN").length,
    BOWLER: teamRoster.filter((p) => p.role === "BOWLER").length,
    ALL_ROUNDER: teamRoster.filter((p) => p.role === "ALL_ROUNDER").length,
    WICKET_KEEPER: teamRoster.filter((p) => p.role === "WICKET_KEEPER").length,
  };

  return (
    <div className="min-h-screen bg-[#0b0918] text-[#f6f1e2]">
      <StageHeader
        activeRoute="squads"
        session={session}
        connected={connected}
        backend={snapshot?.backend}
        persistent={snapshot?.persistent}
      />

      <main className="mx-auto max-w-[1440px] space-y-7 px-4 py-7 sm:px-6">
        {/* Top Bar + Complete Auction Export Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#c99031]/35 pb-4">
          <div>
            <h1
              className="m-0 text-3xl font-bold uppercase tracking-wide text-[#f6ce6c] sm:text-4xl"
              style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
            >
              Building Squads, Analytics &amp; Official Exports
            </h1>
            <p className="m-0 mt-1 text-sm text-[#cab6a6]">
              Real-time squad rosters, role breakdowns, purse spend, and public CSV / Excel / PDF reports across all 5 hostel buildings.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => snapshot && exportFullReportCsv(snapshot, false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#c99031] bg-[#161029] px-3.5 py-2 text-xs font-bold text-[#f6ce6c] hover:bg-[#23183d]"
            >
              <Download className="h-3.5 w-3.5" /> Full Report CSV
            </button>
            <button
              type="button"
              onClick={() => snapshot && exportFullReportExcel(snapshot, false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#67e8f9] bg-[#0b2f3d] px-3.5 py-2 text-xs font-bold text-[#a5f3fc]"
            >
              <Download className="h-3.5 w-3.5" /> Full Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => snapshot && exportFullReportPdf(snapshot, false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#f6ce6c] bg-[#f6ce6c] px-3.5 py-2 text-xs font-extrabold text-[#0b0918]"
            >
              <Download className="h-3.5 w-3.5" /> Full Report PDF
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#c99031]/65 bg-gradient-to-b from-[#17112a] to-[#0d0a1a] p-4">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#f6ce6c]">
              <span>Most Expensive Player</span>
              <Trophy className="h-4 w-4" />
            </div>
            {topPlayer ? (
              <div className="mt-3 flex items-center gap-3">
                <img
                  src={topPlayer.photo_url}
                  alt={topPlayer.full_name}
                  className="h-12 w-12 shrink-0 rounded-full border border-[#f6ce6c] object-cover"
                />
                <div className="min-w-0">
                  <p className="m-0 truncate text-base font-bold text-[#f6f1e2]">
                    {topPlayer.full_name}
                  </p>
                  <p className="m-0 tabular-nums text-xs text-[#67e8f9]">
                    {formatPoints(topPlayer.final_price ?? 0)} Pts · {topTeam?.name}
                  </p>
                </div>
              </div>
            ) : (
              <p className="m-0 mt-3 text-sm text-[#cab6a6]">No players sold yet.</p>
            )}
          </div>

          <div className="rounded-2xl border border-[#c99031]/65 bg-gradient-to-b from-[#17112a] to-[#0d0a1a] p-4">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#cab6a6]">
              <span>Total Points Spent</span>
              <TrendingUp className="h-4 w-4 text-[#f6ce6c]" />
            </div>
            <p
              className="m-0 mt-2 tabular-nums text-4xl font-bold text-[#f6ce6c]"
              style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
            >
              {formatPoints(totalSpent)} <span className="text-base font-medium text-[#cab6a6]">PTS</span>
            </p>
          </div>

          <div className="rounded-2xl border border-[#c99031]/65 bg-gradient-to-b from-[#17112a] to-[#0d0a1a] p-4">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#cab6a6]">
              <span>Players Sold vs Remaining</span>
              <Award className="h-4 w-4 text-[#67e8f9]" />
            </div>
            <p
              className="m-0 mt-2 tabular-nums text-4xl font-bold text-[#67e8f9]"
              style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
            >
              {auctionSoldPlayers.length}{" "}
              <span className="text-lg font-medium text-[#cab6a6]">
                Sold{retainedPlayers.length > 0 ? ` · ${retainedPlayers.length} Retained` : ""} /{" "}
                {remainingPool.length} Ready
              </span>
            </p>
          </div>

          <div className="rounded-2xl border border-[#c99031]/65 bg-gradient-to-b from-[#17112a] to-[#0d0a1a] p-4">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#cab6a6]">
              <span>Unsold Pool (Round 2)</span>
              <Ban className="h-4 w-4 text-[#fb7185]" />
            </div>
            <p
              className="m-0 mt-2 tabular-nums text-4xl font-bold text-[#fecdd3]"
              style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
            >
              {unsoldPool.length} <span className="text-base font-medium text-[#cab6a6]">Players</span>
            </p>
          </div>
        </div>

        {/* Dedicated 5 Building Roster Tabs */}
        <div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {teams.map((t) => {
              const active = t.id === activeTeam?.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTeamId(t.id)}
                  className={`flex items-center gap-3 rounded-xl border-2 p-3 text-left transition ${
                    active
                      ? "border-[#67e8f9] bg-gradient-to-b from-[#0e3242] to-[#081726] shadow-[0_0_20px_rgba(34,211,238,0.35)]"
                      : "border-[#c99031]/65 bg-[#120d22] hover:border-[#f6ce6c]"
                  }`}
                >
                  <img src={t.crest_url} alt={t.name} className="h-11 w-11 shrink-0 object-contain" />
                  <div className="min-w-0">
                    <p
                      className={`m-0 truncate text-lg font-bold ${
                        active ? "text-[#a5f3fc]" : "text-[#f6f1e2]"
                      }`}
                      style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                    >
                      {t.name}
                    </p>
                    <p className="m-0 tabular-nums text-xs text-[#cab6a6]">
                      {formatPoints(t.remaining_purse)} Pts · {t.players_bought}/{t.max_squad_size}
                    </p>
                    {(() => {
                      const lead = getBuildingLeadership(t.id);
                      return lead ? (
                        <p className="m-0 truncate text-[10px] font-medium text-[#f6ce6c]/90">
                          Capt: {lead.captain} · Own: {lead.owner}
                        </p>
                      ) : null;
                    })()}
                  </div>
                </button>
              );
            })}
          </div>

          {activeTeam && (
            <div className="mt-4 rounded-2xl border-2 border-[#c99031]/75 bg-[#100b20] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
                <div className="flex items-center gap-3.5">
                  <img
                    src={activeTeam.crest_url}
                    alt={activeTeam.name}
                    className="h-12 w-12 object-contain"
                  />
                  <div>
                    <h2
                      className="m-0 text-3xl font-bold uppercase text-[#f6ce6c]"
                      style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                    >
                      {activeTeam.name} Squad Roster
                    </h2>
                    {(() => {
                      const lead = getBuildingLeadership(activeTeam.id);
                      return lead ? (
                        <p className="m-0 mt-0.5 text-xs font-semibold text-[#a5f3fc]">
                          Captain: {lead.captain} · Owner: {lead.owner}
                        </p>
                      ) : null;
                    })()}
                    <p className="m-0 tabular-nums text-xs text-[#cab6a6]">
                      Remaining: {formatPoints(activeTeam.remaining_purse)} Pts · Bought:{" "}
                      {activeTeam.players_bought}/{activeTeam.max_squad_size} · Max Safe Bid:{" "}
                      {formatPoints(activeTeam.max_possible_bid)} Pts
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => exportBuildingRosterCsv(activeTeam, players, false)}
                    className="rounded-lg border border-[#c99031] bg-[#161029] px-3 py-1.5 text-xs font-semibold text-[#f6ce6c]"
                  >
                    Download CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => exportBuildingRosterExcel(activeTeam, players, false)}
                    className="rounded-lg border border-[#67e8f9] bg-[#0b2f3d] px-3 py-1.5 text-xs font-semibold text-[#a5f3fc]"
                  >
                    Download Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => exportBuildingRosterPdf(activeTeam, players, false)}
                    className="rounded-lg border border-[#f6ce6c] bg-[#f6ce6c] px-3 py-1.5 text-xs font-extrabold text-[#0b0918]"
                  >
                    Download PDF
                  </button>
                </div>
              </div>

              {/* Role Breakdown */}
              <div className="my-4 flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5 text-[#cab6a6]">
                  <Users className="h-4 w-4 text-[#f6ce6c]" /> Role Breakdown:
                </span>
                <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[#f6f1e2]">
                  Batsmen: <strong className="tabular-nums text-[#67e8f9]">{roleBreakdown.BATSMAN}</strong>
                </span>
                <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[#f6f1e2]">
                  Bowlers: <strong className="tabular-nums text-[#67e8f9]">{roleBreakdown.BOWLER}</strong>
                </span>
                <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[#f6f1e2]">
                  All-Rounders:{" "}
                  <strong className="tabular-nums text-[#67e8f9]">{roleBreakdown.ALL_ROUNDER}</strong>
                </span>
                <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[#f6f1e2]">
                  Wicket-Keepers:{" "}
                  <strong className="tabular-nums text-[#67e8f9]">{roleBreakdown.WICKET_KEEPER}</strong>
                </span>
              </div>

              {teamRoster.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#c99031]/40 py-10 text-center text-sm text-[#cab6a6]">
                  No players bought by {activeTeam.name} yet.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {teamRoster.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center gap-3 rounded-xl border border-[#c99031]/50 bg-[#150f29] p-3.5"
                    >
                      <img
                        src={p.photo_url}
                        alt={p.full_name}
                        loading="lazy"
                        decoding="async"
                        className="h-14 w-14 shrink-0 rounded-full border-2 border-[#f6ce6c] object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="m-0 text-[11px] font-bold uppercase text-[#cab6a6]">
                          {formatLotNumber(p.lot_number)}
                        </p>
                        <p className="m-0 truncate text-base font-bold text-[#f6f1e2]">
                          {p.full_name}
                        </p>
                        <p className="m-0 text-xs text-[#cab6a6]">
                          {formatRoleLabel(p.role)} · {p.batting_style} Bat
                        </p>
                      </div>
                      <span
                        className={`tabular-nums rounded-lg border px-3 py-1.5 text-sm font-bold ${
                          isRetainedPlayer(p)
                            ? "border-[#67e8f9]/60 bg-[#0b2f3d] text-[#a5f3fc]"
                            : "border-[#f6ce6c]/60 bg-[#2a1f07] text-[#f6ce6c]"
                        }`}
                        style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                      >
                        {getRetainedRoleBadge(p, activeTeam.id) ?? `${formatPoints(p.final_price ?? 0)} PTS`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Unsold Players List */}
        <section className="rounded-2xl border border-[#c99031]/55 bg-[#0f0b20] p-5">
          <h2
            className="m-0 mb-3 text-2xl font-bold uppercase text-[#fecdd3]"
            style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
          >
            Unsold Players Pool ({unsoldPool.length})
          </h2>
          {unsoldPool.length === 0 ? (
            <p className="m-0 text-sm text-[#cab6a6]">
              No unsold players yet. Players marked Unsold during Round 1 move here for Admin Round 2 Accelerated Auction.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {unsoldPool.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center gap-3 rounded-xl border border-[#fb7185]/45 bg-[#1b0b16] p-3"
                >
                  <img
                    src={p.photo_url}
                    alt={p.full_name}
                    loading="lazy"
                    decoding="async"
                    className="h-11 w-11 shrink-0 rounded-full border border-[#fb7185]/60 object-cover"
                  />
                  <div className="min-w-0">
                    <p className="m-0 truncate text-sm font-bold text-[#fff2f5]">{p.full_name}</p>
                    <p className="m-0 text-xs text-[#f3d1d9]">
                      {formatRoleLabel(p.role)} · Base 100 Pts
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default function SquadsPage() {
  return (
    <AuctionProvider scope="public">
      <SquadsDashboardInner />
    </AuctionProvider>
  );
}
