"use client";

import {
  AlertCircle,
  CheckCircle2,
  Gavel,
  KeyRound,
  LogOut,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { SoldCelebrationModal } from "@/components/SoldCelebrationModal";
import { StageHeader } from "@/components/StageHeader";
import { SpotlightPortraitFrame } from "@/components/StageSpotlights";
import { AuctionProvider, useAuction } from "@/lib/auction-store";
import {
  BUILDING_CONFIGS,
  evaluateBidEligibility,
  findBuildingConfig,
  formatLotNumber,
  formatPoints,
  formatRoleLabel,
  getBuildingLeadership,
  getRetainedRoleBadge,
  isRetainedPlayer,
} from "@/lib/bidding-engine";

function BidderConsoleInner({ lockedTeamSlug }: { lockedTeamSlug?: string }) {
  const { snapshot, connected, user, authReady, login, logout, placeBid } = useAuction();

  const lockedConfig = lockedTeamSlug
    ? findBuildingConfig(lockedTeamSlug)
    : null;
  const lockedTeamId = lockedConfig?.id ?? lockedTeamSlug;

  const [selectedSlug, setSelectedSlug] = useState(lockedTeamSlug || "");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [bidding, setBidding] = useState(false);
  const [bidFeedback, setBidFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    if (lockedTeamSlug) {
      setSelectedSlug(lockedTeamSlug);
    }
  }, [lockedTeamSlug]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSigningIn(true);
    try {
      const target = lockedTeamSlug || selectedSlug;
      if (!target) {
        setAuthError("Please select your participating building.");
        setSigningIn(false);
        return;
      }
      await login({ role: "bidder", username: target, password });
      setPassword("");
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Invalid building passcode.");
    } finally {
      setSigningIn(false);
    }
  };

  const teams = snapshot?.teams ?? [];
  const players = snapshot?.players ?? [];
  const session = snapshot?.session;
  const activePlayer = snapshot?.activePlayer ?? null;
  const activeBids = snapshot?.activeBids ?? [];

  // When using a dedicated building URL (/bidder/<slug>), enforce session belongs to that building
  const isAuthorizedForView =
    user?.role === "bidder" &&
    (!lockedTeamId || user.teamId === lockedTeamId);

  const myTeam = isAuthorizedForView
    ? teams.find((t) => t.id === user.teamId) ?? null
    : null;

  const leadingTeam = session?.highest_team_id
    ? teams.find((t) => t.id === session.highest_team_id) ?? null
    : null;

  const mySquad = myTeam
    ? players.filter((p) => p.status === "SOLD" && p.winning_team_id === myTeam.id)
    : [];

  const roleCounts = {
    BATSMAN: mySquad.filter((p) => p.role === "BATSMAN").length,
    BOWLER: mySquad.filter((p) => p.role === "BOWLER").length,
    ALL_ROUNDER: mySquad.filter((p) => p.role === "ALL_ROUNDER").length,
    WICKET_KEEPER: mySquad.filter((p) => p.role === "WICKET_KEEPER").length,
  };

  const eligibility =
    myTeam && session
      ? evaluateBidEligibility(myTeam, session)
      : { allowed: false, nextBid: 100, reason: "Loading building session..." };

  const handlePlaceBid = async () => {
    if (!myTeam) return;
    setBidding(true);
    setBidFeedback(null);
    try {
      const res = await placeBid(myTeam.id);
      setBidFeedback({
        type: "ok",
        msg: `Bid accepted! ${myTeam.name} now leads at ${formatPoints(res.amount)} PTS.`,
      });
    } catch (err) {
      setBidFeedback({
        type: "err",
        msg: err instanceof Error ? err.message : "Bid rejected by server lock.",
      });
    } finally {
      setBidding(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b0918] text-[#f6f1e2]">
      <StageHeader
        activeRoute="bidder"
        session={session}
        connected={connected}
        backend={snapshot?.backend}
        persistent={snapshot?.persistent}
        isolatedTitle={lockedConfig ? lockedConfig.name : myTeam?.name || "Team Bidder Portal"}
      />

      <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
        {snapshot && !snapshot.persistent && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-[#f43f5e]/75 bg-[#4c0d1b] px-4 py-3 text-sm text-[#fecdd3]"
          >
            <strong>Cloud Database Not Connected:</strong> Persistent cloud database is required on Vercel before live bidding can save bids permanently.
          </div>
        )}
        {!authReady ? (
          <div className="rounded-xl border border-[#c99031]/50 bg-[#120d22] p-8 text-center text-sm text-[#cab6a6]">
            {lockedConfig
              ? `Verifying ${lockedConfig.name} session · Captain: ${lockedConfig.captain_name} · Owner: ${lockedConfig.owner_name}...`
              : "Verifying Building Bidder session..."}
          </div>
        ) : !isAuthorizedForView || !myTeam ? (
          <div className="mx-auto max-w-md pt-4">
            <div className="rounded-2xl border-2 border-[#c99031]/80 bg-gradient-to-b from-[#17112a] to-[#0c0918] p-6 shadow-[0_18px_45px_rgba(0,0,0,0.7)] sm:p-8">
              <div className="mb-5 flex items-center gap-3.5 border-b border-[#c99031]/30 pb-4">
                {lockedConfig ? (
                  <img
                    src={lockedConfig.crest_url}
                    alt={lockedConfig.name}
                    className="h-12 w-12 shrink-0 object-contain"
                  />
                ) : (
                  <KeyRound className="h-8 w-8 text-[#67e8f9]" />
                )}
                <div>
                  <h1
                    className="m-0 text-3xl font-bold uppercase text-[#f6ce6c]"
                    style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                  >
                    {lockedConfig ? `${lockedConfig.name} Login` : "Building Bidder Login"}
                  </h1>
                  {lockedConfig && (
                    <p className="m-0 mt-0.5 text-xs font-semibold text-[#a5f3fc]">
                      Captain: {lockedConfig.captain_name} · Owner: {lockedConfig.owner_name}
                    </p>
                  )}
                  <p className="m-0 text-xs text-[#cab6a6]">
                    Enter your assigned building passcode to access live +100 bidding and your team roster.
                  </p>
                </div>
              </div>

              {user?.role === "bidder" && lockedTeamId && user.teamId !== lockedTeamId && (
                <div className="mb-4 rounded-lg border border-[#fbbf24]/60 bg-[#362409] px-3 py-2 text-xs text-[#fde68a]">
                  Currently signed in as{" "}
                  <strong>{(user.teamId && findBuildingConfig(user.teamId)?.name) || user.teamName}</strong>. Enter
                  the passcode for <strong>{lockedConfig?.name}</strong> below to switch.
                </div>
              )}

              <form onSubmit={handleLogin} autoComplete="off" className="space-y-4">
                {!lockedConfig && (
                  <div>
                    <label htmlFor="buildingSelect" className="block text-sm font-semibold text-[#f6f1e2]">
                      Participating Building
                    </label>
                    <select
                      id="buildingSelect"
                      required
                      value={selectedSlug}
                      onChange={(e) => setSelectedSlug(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#c99031]/65 bg-[#090714] px-3.5 py-2.5 text-sm text-[#f6f1e2] focus:border-[#67e8f9] focus:outline-none"
                    >
                      <option value="" disabled>
                        Select your building...
                      </option>
                      {BUILDING_CONFIGS.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label htmlFor="bidderPassword" className="block text-sm font-semibold text-[#f6f1e2]">
                    Passcode
                  </label>
                  <input
                    id="bidderPassword"
                    name="building_passcode"
                    type="password"
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter building passcode"
                    className="mt-1.5 w-full rounded-lg border border-[#c99031]/65 bg-[#090714] px-3.5 py-2.5 text-sm text-[#f6f1e2] focus:border-[#67e8f9] focus:outline-none"
                  />
                </div>

                {authError && (
                  <p
                    role="alert"
                    className="m-0 rounded-lg border border-[#f43f5e]/60 bg-[#4c0d1b] px-3 py-2 text-xs text-[#fecdd3]"
                  >
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full rounded-xl border border-[#67e8f9] bg-gradient-to-r from-[#0b3e52] via-[#12627a] to-[#0b3e52] px-5 py-3 text-sm font-bold uppercase tracking-wider text-[#f5f7f0] shadow-[0_0_20px_rgba(34,211,238,0.28)] transition hover:brightness-110 disabled:opacity-60"
                >
                  {signingIn ? "Connecting..." : `Sign In to ${lockedConfig?.name || "Bidder Console"}`}
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Authenticated Building Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-[#67e8f9]/70 bg-gradient-to-r from-[#0b2738] via-[#121029] to-[#0e0b21] p-4 sm:p-5">
              <div className="flex items-center gap-3.5">
                <img
                  src={myTeam.crest_url}
                  alt={myTeam.name}
                  className="h-14 w-14 shrink-0 object-contain"
                />
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#67e8f9]">
                    Authenticated Building Console · Connected to Admin Stage
                  </span>
                  <h1
                    className="m-0 text-3xl font-bold uppercase text-[#f7f4e7]"
                    style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                  >
                    {myTeam.name}
                  </h1>
                  {(() => {
                    const lead = getBuildingLeadership(myTeam.id);
                    return lead ? (
                      <p className="m-0 mt-0.5 text-xs font-semibold text-[#f6ce6c]">
                        Captain: {lead.captain} · Owner: {lead.owner}
                      </p>
                    ) : null;
                  })()}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="rounded-lg border border-[#c99031]/55 bg-[#0a0818] px-3.5 py-2 text-center">
                  <p className="m-0 text-[10px] font-semibold uppercase tracking-wider text-[#cab6a6]">
                    Remaining Purse
                  </p>
                  <p
                    className="m-0 tabular-nums text-xl font-bold text-[#f6ce6c]"
                    style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                  >
                    {formatPoints(myTeam.remaining_purse)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#c99031]/55 bg-[#0a0818] px-3.5 py-2 text-center">
                  <p className="m-0 text-[10px] font-semibold uppercase tracking-wider text-[#cab6a6]">
                    Players Bought
                  </p>
                  <p
                    className="m-0 tabular-nums text-xl font-bold text-[#f6f1e2]"
                    style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                  >
                    {myTeam.players_bought}/{myTeam.max_squad_size}
                  </p>
                </div>
                <div className="rounded-lg border border-[#67e8f9]/55 bg-[#08222e] px-3.5 py-2 text-center">
                  <p className="m-0 text-[10px] font-semibold uppercase tracking-wider text-[#a5f3fc]">
                    Max Possible Bid
                  </p>
                  <p
                    className="m-0 tabular-nums text-xl font-bold text-[#67e8f9]"
                    style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                  >
                    {formatPoints(myTeam.max_possible_bid)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-3 py-2 text-xs font-semibold text-[#e2dad1] hover:border-[#fb7185] hover:text-[#fecdd3]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            </div>

            {/* Main Grid: Active Lot + Big Bid Button vs History & Rival Purse Ticker */}
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="space-y-4 lg:col-span-2">
                <div
                  className={`rounded-2xl border-2 p-5 transition-colors duration-500 ${
                    activePlayer && leadingTeam && session?.state === "LIVE"
                      ? "border-[#67e8f9] bg-gradient-to-b from-[#0d2436] via-[#150f29] to-[#0b0918]"
                      : "border-[#d4a44a] bg-gradient-to-b from-[#17112a] to-[#0b0918]"
                  }`}
                >
                  {activePlayer ? (
                    <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                      <SpotlightPortraitFrame
                        src={activePlayer.photo_url}
                        alt={activePlayer.full_name}
                        hasPlayer
                        energized={Boolean(leadingTeam && session?.state === "LIVE")}
                        bidAmount={session?.highest_bid ?? 0}
                        playerId={activePlayer.id}
                        accentColor={leadingTeam?.badge_color ?? null}
                        sizeClass="h-36 w-36 self-center"
                      />
                      <div className="flex-1 text-center sm:text-left">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f6ce6c]/60 bg-[#2a1026] px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-[#f6ce6c]">
                          <Sparkles className="h-3.5 w-3.5" />
                          {formatLotNumber(activePlayer.lot_number)} · Round {session?.current_round ?? 1}
                        </span>
                        <h2
                          className="m-0 mt-2 text-3xl font-bold uppercase text-[#f7f4e7]"
                          style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                        >
                          {activePlayer.full_name}
                        </h2>
                        <p className="m-0 mt-1 text-sm font-medium text-[#d6cec5]">
                          {formatRoleLabel(activePlayer.role)} · {activePlayer.batting_style} Bat ·{" "}
                          {activePlayer.bowling_style} Bowl
                        </p>
                        {activePlayer.bio && (
                          <p className="m-0 mt-2 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-[#cab6a6]">
                            {activePlayer.bio}
                          </p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="py-10 text-center">
                      <img
                        src="/assets/plates/tournament-crest.png"
                        alt="MLV Crest"
                        className="mx-auto mb-3 h-16 w-16 object-contain opacity-85"
                      />
                      <p
                        className="m-0 text-2xl font-bold uppercase text-[#f6ce6c]"
                        style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                      >
                        Awaiting Next Player From Admin Desk
                      </p>
                      <p className="m-0 mt-1 text-sm text-[#cab6a6]">
                        Your dashboard stays synced in real time—the bid trigger activates automatically once Admin brings a player onto stage.
                      </p>
                    </div>
                  )}

                  <div className="mt-5 rounded-xl border-2 border-[#d4a44a] bg-gradient-to-b from-[#6b1523] via-[#4a0c17] to-[#26060d] p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="m-0 text-xs font-semibold uppercase tracking-wider text-[#f5c5a1]">
                          {leadingTeam ? "Current Highest Bid" : "Opening Base Price"}
                        </p>
                        <p
                          className="m-0 tabular-nums text-4xl font-bold text-[#f7dbb3]"
                          style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                        >
                          {leadingTeam ? `${formatPoints(session?.highest_bid ?? 0)} PTS` : "100 PTS"}
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5 rounded-lg border border-[#67e8f9]/70 bg-[#082c3a] px-4 py-2">
                        {leadingTeam ? (
                          <>
                            <img
                              src={leadingTeam.crest_url}
                              alt={leadingTeam.name}
                              className="h-7 w-7 object-contain"
                            />
                            <div>
                              <p className="m-0 text-[10px] font-bold uppercase text-[#7ce4f2]">
                                Leading Building
                              </p>
                              <p
                                className="m-0 text-lg font-bold uppercase text-[#f5f7f0]"
                                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                              >
                                {leadingTeam.id === myTeam.id
                                  ? `${leadingTeam.name} (YOU)`
                                  : leadingTeam.name}
                              </p>
                            </div>
                          </>
                        ) : (
                          <span
                            className="text-base font-bold uppercase text-[#7ce4f2]"
                            style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                          >
                            No Bids Yet — Open at 100
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!eligibility.allowed || bidding}
                      onClick={() => void handlePlaceBid()}
                      className={`mt-4 flex w-full items-center justify-center gap-2.5 rounded-xl border-2 px-6 py-4 text-xl font-extrabold uppercase tracking-wider transition ${
                        eligibility.allowed
                          ? "border-[#f6ce6c] bg-gradient-to-r from-[#d4a44a] via-[#f6ce6c] to-[#c99031] text-[#0b0918] shadow-[0_6px_26px_rgba(246,206,108,0.4)] hover:brightness-105 active:scale-[0.99]"
                          : "cursor-not-allowed border-white/15 bg-[#1b0b12]/80 text-[#cab6a6]/65"
                      }`}
                      style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                    >
                      <Gavel className="h-6 w-6" />
                      {bidding
                        ? "Placing Atomic Bid..."
                        : leadingTeam
                        ? `Bid ${formatPoints(eligibility.nextBid)} PTS (+100)`
                        : `Claim Opening Bid ${formatPoints(eligibility.nextBid)} PTS`}
                    </button>

                    {!eligibility.allowed && eligibility.reason && (
                      <p className="m-0 mt-2.5 flex items-center justify-center gap-1.5 text-center text-xs font-medium text-[#fde68a]">
                        <ShieldAlert className="h-4 w-4 shrink-0" />
                        {eligibility.reason}
                      </p>
                    )}

                    {bidFeedback && (
                      <div
                        className={`mt-3 flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold ${
                          bidFeedback.type === "ok"
                            ? "border-[#22d3ee]/60 bg-[#0b2f3d] text-[#a5f3fc]"
                            : "border-[#f43f5e]/60 bg-[#4c0d1b] text-[#fecdd3]"
                        }`}
                      >
                        {bidFeedback.type === "ok" ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                        ) : (
                          <AlertCircle className="h-4 w-4 shrink-0" />
                        )}
                        {bidFeedback.msg}
                      </div>
                    )}
                  </div>
                </div>

                {/* My Live Squad Table */}
                <div className="rounded-2xl border border-[#c99031]/65 bg-[#100b20] p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#c99031]/25 pb-3">
                    <div className="flex items-center gap-2">
                      <Users className="h-5 w-5 text-[#f6ce6c]" />
                      <h2
                        className="m-0 text-2xl font-bold uppercase text-[#f6ce6c]"
                        style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                      >
                        {myTeam.name} Live Squad ({mySquad.length}/{myTeam.max_squad_size})
                      </h2>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                      <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 text-[#e2dad1]">
                        Bat: {roleCounts.BATSMAN}
                      </span>
                      <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 text-[#e2dad1]">
                        Bowl: {roleCounts.BOWLER}
                      </span>
                      <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 text-[#e2dad1]">
                        All-Round: {roleCounts.ALL_ROUNDER}
                      </span>
                      <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 text-[#e2dad1]">
                        WK: {roleCounts.WICKET_KEEPER}
                      </span>
                    </div>
                  </div>

                  {mySquad.length === 0 ? (
                    <p className="m-0 py-6 text-center text-sm text-[#cab6a6]">
                      No players bought yet. Winning bids confirmed as SOLD by Admin appear here immediately.
                    </p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {mySquad.map((player) => {
                        const retainBadge = getRetainedRoleBadge(player, myTeam.id);
                        return (
                          <div
                            key={player.id}
                            className="flex items-center gap-3 rounded-xl border border-[#c99031]/40 bg-[#150f29] p-3"
                          >
                            <img
                              src={player.photo_url}
                              alt={player.full_name}
                              className="h-12 w-12 shrink-0 rounded-full border border-[#f6ce6c] object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="m-0 truncate text-sm font-bold text-[#f6f1e2]">
                                {player.full_name}
                              </p>
                              <p className="m-0 text-xs text-[#cab6a6]">
                                {formatRoleLabel(player.role)} · {player.batting_style} Bat
                              </p>
                            </div>
                            <span
                              className={`tabular-nums rounded border px-2.5 py-1 text-xs font-bold ${
                                isRetainedPlayer(player)
                                  ? "border-[#f6ce6c]/60 bg-[#2b1f06] text-[#f6ce6c]"
                                  : "border-[#67e8f9]/50 bg-[#0c3140] text-[#a5f3fc]"
                              }`}
                            >
                              {retainBadge ?? formatPoints(player.final_price ?? 0)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <div className="rounded-2xl border border-[#c99031]/65 bg-[#0f0b20] p-4">
                  <h3
                    className="m-0 mb-3 border-b border-[#c99031]/25 pb-2 text-xl font-bold uppercase text-[#f6ce6c]"
                    style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                  >
                    Live Bid History
                  </h3>
                  {activeBids.length === 0 ? (
                    <p className="m-0 text-xs text-[#cab6a6]">
                      Waiting for the opening 100-point bid on the active player.
                    </p>
                  ) : (
                    <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                      {activeBids.map((b, i) => (
                        <div
                          key={b.id}
                          className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                            i === 0
                              ? "border-[#67e8f9]/70 bg-[#0b2c3a] text-[#a5f3fc]"
                              : "border-white/10 bg-white/5 text-[#e2dad1]"
                          }`}
                        >
                          <span className="font-semibold">{b.team_name}</span>
                          <span className="tabular-nums font-bold">{formatPoints(b.amount)} PTS</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-[#c99031]/65 bg-[#0f0b20] p-4">
                  <h3
                    className="m-0 mb-3 border-b border-[#c99031]/25 pb-2 text-xl font-bold uppercase text-[#f6ce6c]"
                    style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                  >
                    All 5 Building Purses
                  </h3>
                  <div className="space-y-2.5">
                    {teams.map((t) => {
                      const isMe = t.id === myTeam.id;
                      const isLead = t.id === leadingTeam?.id;
                      return (
                        <div
                          key={t.id}
                          className={`flex items-center gap-2.5 rounded-xl border p-2.5 ${
                            isLead
                              ? "border-[#67e8f9] bg-[#0b2836]"
                              : isMe
                              ? "border-[#f6ce6c] bg-[#1a122e]"
                              : "border-white/10 bg-white/5"
                          }`}
                        >
                          <img src={t.crest_url} alt={t.name} className="h-9 w-9 object-contain" />
                          <div className="min-w-0 flex-1">
                            <p className="m-0 truncate text-sm font-bold text-[#f6f1e2]">
                              {t.name} {isMe && "(You)"}
                            </p>
                            {(() => {
                              const lead = getBuildingLeadership(t.id);
                              return lead ? (
                                <p className="m-0 truncate text-[10px] text-[#f6ce6c]/90">
                                  C: {lead.captain} · O: {lead.owner}
                                </p>
                              ) : null;
                            })()}
                            <p className="m-0 tabular-nums text-[11px] text-[#cab6a6]">
                              {formatPoints(t.remaining_purse)} Pts · {t.players_bought}/{t.max_squad_size} · Max{" "}
                              {formatPoints(t.max_possible_bid)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <SoldCelebrationModal banner={session?.last_sold_banner ?? null} />
    </div>
  );
}

export function BidderPortal({ lockedTeamSlug }: { lockedTeamSlug?: string }) {
  return (
    <AuctionProvider scope="public">
      <BidderConsoleInner lockedTeamSlug={lockedTeamSlug} />
    </AuctionProvider>
  );
}
