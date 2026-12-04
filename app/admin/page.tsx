"use client";

import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  Gavel,
  HardDriveUpload,
  Lock,
  LogOut,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Shuffle,
  Trash2,
  Unlock,
  UploadCloud,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { PhotoCropUploader } from "@/components/PhotoCropUploader";
import { SoldCelebrationModal } from "@/components/SoldCelebrationModal";
import { StageHeader } from "@/components/StageHeader";
import { SpotlightPortraitFrame } from "@/components/StageSpotlights";
import { AuctionProvider, useAuction } from "@/lib/auction-store";
import type {
  BattingStyle,
  BowlingStyle,
  PlayerBuildingOption,
  PlayerRecord,
  PlayerRole,
  PlayerStatus,
} from "@/lib/auction-types";
import {
  BATTING_STYLES,
  BOWLING_STYLES,
  evaluateBidEligibility,
  formatLotNumber,
  formatPoints,
  formatRoleLabel,
  getBuildingLeadership,
  getRetainedRoleBadge,
  isRetainedPlayer,
  PLAYER_BUILDING_OPTIONS,
  PLAYER_ROLES,
} from "@/lib/bidding-engine";
import {
  exportBuildingRosterCsv,
  exportBuildingRosterExcel,
  exportBuildingRosterPdf,
  exportFullReportCsv,
  exportFullReportExcel,
  exportFullReportPdf,
} from "@/lib/export-reports";

type AdminTab = "live" | "records" | "buildings";

function AdminConsoleInner() {
  const {
    snapshot,
    connected,
    error,
    user,
    authReady,
    login,
    logout,
    placeBid,
    adminAction,
    adminUpdatePlayer,
    adminDeletePlayer,
    registerPlayer,
    refreshSnapshot,
  } = useAuction();

  const [adminUser, setAdminUser] = useState("");
  const [adminPass, setAdminPass] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>("live");
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [actionAlert, setActionAlert] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [legacySourceUrl, setLegacySourceUrl] = useState("");

  // Queue filters
  const [roleFilter, setRoleFilter] = useState<PlayerRole | "ALL">("ALL");
  const [poolTab, setPoolTab] = useState<"VERIFIED" | "UNSOLD">("VERIFIED");

  // Records filters
  const [statusFilter, setStatusFilter] = useState<PlayerStatus | "ALL">("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Edit player modal
  const [editingPlayer, setEditingPlayer] = useState<PlayerRecord | null>(null);
  const [editPatch, setEditPatch] = useState({
    full_name: "",
    role: "ALL_ROUNDER" as PlayerRole,
    batting_style: "Right-hand" as BattingStyle,
    bowling_style: "Medium" as BowlingStyle,
    building: "Parmeshwar Niwas" as PlayerBuildingOption,
    room_number: "",
    phone_number: "",
    bio: "",
  });

  // Add player directly modal (mandatory photo enforced)
  const [showAddModal, setShowAddModal] = useState(false);
  const [newPlayer, setNewPlayer] = useState({
    full_name: "",
    photo_data_url: "",
    role: "ALL_ROUNDER" as PlayerRole,
    batting_style: "Right-hand" as BattingStyle,
    bowling_style: "Medium" as BowlingStyle,
    building: "Parmeshwar Niwas" as PlayerBuildingOption,
    room_number: "",
    phone_number: "",
    bio: "",
  });

  // Safety Confirmation Modals (Pause, Reset, Delete Record)
  const [confirmPauseOpen, setConfirmPauseOpen] = useState(false);
  const [confirmResetModal, setConfirmResetModal] = useState<"soft" | "full" | null>(null);
  const [resetConfirmText, setResetConfirmText] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<PlayerRecord | null>(null);

  const handleConfirmDeletePlayer = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    setBusyMsg(`Deleting ${target.full_name}...`);
    setActionAlert(null);
    try {
      const res = await adminDeletePlayer(target.id);
      const refundText =
        res.refundedAmount > 0
          ? ` Refunded ${formatPoints(res.refundedAmount)} PTS back to winning building.`
          : "";
      setActionAlert({
        type: "ok",
        text: `Deleted player record for ${res.deletedName}.${refundText}`,
      });
    } catch (err) {
      setActionAlert({
        type: "err",
        text: err instanceof Error ? err.message : "Could not delete player record.",
      });
    } finally {
      setBusyMsg(null);
    }
  };

  // Selected building tab in Admin Building Monitor
  const [selectedBuildingId, setSelectedBuildingId] = useState("parmeshwar-niwas");

  useEffect(() => {
    if (user?.role === "admin") {
      void refreshSnapshot("admin");
    }
  }, [user, refreshSnapshot]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSigningIn(true);
    try {
      await login({ role: "admin", username: adminUser, password: adminPass });
      setAdminUser("");
      setAdminPass("");
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Invalid admin credentials");
    } finally {
      setSigningIn(false);
    }
  };

  const runAdminAction = async (
    label: string,
    payload: Record<string, unknown>,
    successMsg?: string
  ) => {
    setBusyMsg(label);
    setActionAlert(null);
    try {
      await adminAction(payload);
      if (successMsg) setActionAlert({ type: "ok", text: successMsg });
    } catch (err) {
      setActionAlert({
        type: "err",
        text: err instanceof Error ? err.message : "Action failed",
      });
    } finally {
      setBusyMsg(null);
    }
  };

  const handleDualBid = async (teamId: string, teamName: string) => {
    setBusyMsg(`Placing bid for ${teamName}...`);
    setActionAlert(null);
    try {
      const res = await placeBid(teamId);
      setActionAlert({
        type: "ok",
        text: `Dual-bid recorded: ${teamName} leads at ${formatPoints(res.amount)} PTS.`,
      });
    } catch (err) {
      setActionAlert({
        type: "err",
        text: err instanceof Error ? err.message : "Bid rejected.",
      });
    } finally {
      setBusyMsg(null);
    }
  };

  const openEditModal = (p: PlayerRecord) => {
    setEditingPlayer(p);
    setEditPatch({
      full_name: p.full_name,
      role: p.role,
      batting_style: p.batting_style,
      bowling_style: p.bowling_style,
      building: p.building,
      room_number: p.room_number || "",
      phone_number: p.phone_number || "",
      bio: p.bio || "",
    });
  };

  const saveEditPlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlayer) return;
    setBusyMsg("Saving record updates...");
    setActionAlert(null);
    try {
      await adminUpdatePlayer(editingPlayer.id, editPatch);
      setEditingPlayer(null);
      setActionAlert({ type: "ok", text: `Updated record for ${editPatch.full_name}.` });
    } catch (err) {
      setActionAlert({ type: "err", text: err instanceof Error ? err.message : "Update failed." });
    } finally {
      setBusyMsg(null);
    }
  };

  const runMigrationAction = async (
    pendingLabel: string,
    payload: Record<string, unknown>,
    formatSuccess: (res: Record<string, unknown>) => string
  ) => {
    setBusyMsg(pendingLabel);
    setActionAlert(null);
    try {
      const res = await fetch("/api/admin/migrate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Migration action failed");
      setActionAlert({ type: "ok", text: formatSuccess(data) });
      await refreshSnapshot("admin", false);
    } catch (err) {
      setActionAlert({
        type: "err",
        text: err instanceof Error ? err.message : "Migration action failed.",
      });
    } finally {
      setBusyMsg(null);
    }
  };

  const handleRestoreBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusyMsg("Importing JSON backup into active database...");
    setActionAlert(null);
    try {
      const text = await file.text();
      const backup = JSON.parse(text);
      const res = await fetch("/api/admin/migrate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore_backup", backup }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Backup restore failed");
      setActionAlert({
        type: "ok",
        text: `Restored ${Number(data.imported || 0)} players (${Number(
          data.skippedDuplicates || 0
        )} already present and preserved).`,
      });
      await refreshSnapshot("admin", false);
    } catch (err) {
      setActionAlert({
        type: "err",
        text: err instanceof Error ? err.message : "Invalid or unreadable backup JSON.",
      });
    } finally {
      setBusyMsg(null);
    }
  };

  const handleCreateDirectPlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlayer.photo_data_url) {
      setActionAlert({ type: "err", text: "Profile photo is mandatory even for Admin entry." });
      return;
    }
    setBusyMsg("Saving verified player...");
    setActionAlert(null);
    try {
      const created = await registerPlayer({ ...newPlayer, autoApprove: true });
      setShowAddModal(false);
      setNewPlayer({
        full_name: "",
        photo_data_url: "",
        role: "ALL_ROUNDER",
        batting_style: "Right-hand",
        bowling_style: "Medium",
        building: "Parmeshwar Niwas",
        room_number: "",
        phone_number: "",
        bio: "",
      });
      setActionAlert({
        type: "ok",
        text: `Registered & verified ${created.full_name} (${formatLotNumber(created.lot_number)}).`,
      });
    } catch (err) {
      setActionAlert({ type: "err", text: err instanceof Error ? err.message : "Failed to save." });
    } finally {
      setBusyMsg(null);
    }
  };

  const session = snapshot?.session;
  const teams = snapshot?.teams ?? [];
  const players = snapshot?.players ?? [];
  const activePlayer = snapshot?.activePlayer ?? null;
  const activeBids = snapshot?.activeBids ?? [];

  const leadingTeam = session?.highest_team_id
    ? teams.find((t) => t.id === session.highest_team_id) ?? null
    : null;

  const pendingPlayers = players.filter((p) => p.status === "PENDING");
  const verifiedQueue = players.filter(
    (p) => p.status === poolTab && (roleFilter === "ALL" || p.role === roleFilter)
  );

  const filteredRecords = players.filter((p) => {
    if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        p.full_name.toLowerCase().includes(q) ||
        p.building.toLowerCase().includes(q) ||
        (p.phone_number || "").includes(q) ||
        (p.room_number || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const monitoredTeam = teams.find((t) => t.id === selectedBuildingId) ?? teams[0] ?? null;
  const monitoredSquad = monitoredTeam
    ? players.filter((p) => p.status === "SOLD" && p.winning_team_id === monitoredTeam.id)
    : [];

  return (
    <div className="min-h-screen bg-[#0b0918] text-[#f6f1e2]">
      <StageHeader
        activeRoute="admin"
        session={session}
        connected={connected}
        backend={snapshot?.backend}
        persistent={snapshot?.persistent}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        {snapshot && !snapshot.persistent && (
          <div
            role="alert"
            className="mb-5 rounded-2xl border-2 border-[#f43f5e] bg-[#4c0d1b]/95 p-4 text-sm text-[#ffe4e6] shadow-[0_10px_30px_rgba(0,0,0,0.6)]"
          >
            <p className="m-0 font-bold uppercase tracking-wide text-[#fda4af]">
              Cloud Database Not Connected on Vercel (Writes Disabled to Prevent Data Loss)
            </p>
            <p className="m-0 mt-1 text-xs leading-relaxed text-[#fecdd3]">
              Vercel serverless functions use temporary <code className="text-white">/tmp</code> storage that resets between requests (which makes records vanish after 1–4 seconds). To store players, photos, and live bids permanently:
              <br />
              <strong>Option 1 (Fastest — 2 clicks in Vercel):</strong> Open your Vercel Project -&gt; <strong>Storage</strong> -&gt; <strong>Create Database</strong> -&gt; connect <strong>Neon Postgres / Postgres</strong> (adds <code className="text-white">POSTGRES_URL</code> / <code className="text-white">DATABASE_URL</code> automatically; tables initialize on first load), then <strong>Redeploy</strong>.
              <br />
              <strong>Option 2 (Supabase):</strong> Run <code className="text-white">supabase/migrations/001_auction_schema.sql</code> in Supabase SQL Editor, add <code className="text-white">NEXT_PUBLIC_SUPABASE_URL</code>, <code className="text-white">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, and <code className="text-white">SUPABASE_SERVICE_ROLE_KEY</code> in Vercel Environment Variables, then <strong>Redeploy</strong>.
            </p>
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="mb-5 rounded-2xl border-2 border-[#f59e0b] bg-[#3b1c07]/95 p-4 text-sm text-[#fef3c7] shadow-[0_10px_30px_rgba(0,0,0,0.6)]"
          >
            <p className="m-0 flex items-center gap-2 font-bold uppercase tracking-wide text-[#fcd34d]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Database Sync / Quota Notice: {error}
            </p>
            <p className="m-0 mt-1.5 text-xs leading-relaxed text-[#fde68a]">
              If your free Neon database reached its transfer quota, all already-saved player records remain safely inside that database. You have two zero-loss recovery options for 200+ players:
              <br />
              <strong>Option A (Keep Existing Neon DB):</strong> Upgrade or unblock the Neon store in Vercel Storage -&gt; Redeploy -&gt; open <strong>5 Connected Buildings &amp; Exports</strong> tab -&gt; click <strong>Offload Inline Photos to Vercel Blob</strong> so 200+ players sync with tiny DB egress.
              <br />
              <strong>Option B (Switch Without Data Loss):</strong> Attach <strong>Prisma Postgres Free (2 GB)</strong> or <strong>Supabase</strong> in Vercel Storage without deleting Neon (save the old URL as <code className="text-white">LEGACY_DATABASE_URL</code>), redeploy to accept 200+ registrations immediately, then click <strong>Import Players From Previous Database</strong> or <strong>Restore JSON Backup</strong> in Tab 3.
            </p>
          </div>
        )}
        {!authReady ? (
          <div className="rounded-xl border border-[#c99031]/50 bg-[#120d22] p-8 text-center text-sm text-[#cab6a6]">
            Checking Admin session...
          </div>
        ) : user?.role !== "admin" ? (
          <div className="mx-auto max-w-md space-y-5 pt-6">
            <div className="rounded-2xl border-2 border-[#c99031]/80 bg-gradient-to-b from-[#17112a] to-[#0c0918] p-6 shadow-[0_18px_45px_rgba(0,0,0,0.75)] sm:p-7">
              <div className="mb-5 flex items-center gap-3 border-b border-[#c99031]/30 pb-4">
                <ShieldCheck className="h-8 w-8 text-[#fb7185]" />
                <div>
                  <h1
                    className="m-0 text-3xl font-bold uppercase text-[#f6ce6c]"
                    style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                  >
                    Admin / Auctioneer Login
                  </h1>
                  <p className="m-0 text-xs text-[#cab6a6]">
                    Protected control room for player record inspection, approvals, live lots, and exports.
                  </p>
                </div>
              </div>

              <form onSubmit={handleAdminLogin} autoComplete="off" className="space-y-4">
                <div>
                  <label htmlFor="adminUsername" className="block text-sm font-semibold text-[#f6f1e2]">
                    Admin Username
                  </label>
                  <input
                    id="adminUsername"
                    name="admin_username"
                    type="text"
                    required
                    autoComplete="off"
                    value={adminUser}
                    onChange={(e) => setAdminUser(e.target.value)}
                    placeholder="Enter admin username"
                    className="mt-1.5 w-full rounded-lg border border-[#c99031]/65 bg-[#090714] px-3.5 py-2.5 text-sm text-[#f6f1e2] focus:border-[#f6ce6c] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="adminPassword" className="block text-sm font-semibold text-[#f6f1e2]">
                    Admin Password
                  </label>
                  <input
                    id="adminPassword"
                    name="admin_passcode"
                    type="password"
                    required
                    autoComplete="new-password"
                    value={adminPass}
                    onChange={(e) => setAdminPass(e.target.value)}
                    placeholder="Enter auctioneer passcode"
                    className="mt-1.5 w-full rounded-lg border border-[#c99031]/65 bg-[#090714] px-3.5 py-2.5 text-sm text-[#f6f1e2] focus:border-[#f6ce6c] focus:outline-none"
                  />
                </div>

                {authError && (
                  <p role="alert" className="m-0 rounded border border-[#f43f5e]/60 bg-[#4c0d1b] px-3 py-2 text-xs text-[#fecdd3]">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full rounded-xl border border-[#f6ce6c] bg-gradient-to-r from-[#d4a44a] via-[#f6ce6c] to-[#c99031] px-5 py-3 text-sm font-extrabold uppercase tracking-wider text-[#0b0918]"
                >
                  {signingIn ? "Authenticating..." : "Enter Admin Dashboard"}
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Admin Command Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-[#c99031]/75 bg-gradient-to-r from-[#17112a] via-[#110d21] to-[#1a0d22] p-4">
              <div>
                <h1
                  className="m-0 text-3xl font-bold uppercase text-[#f6ce6c]"
                  style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                >
                  Admin Control Room &amp; Database Records
                </h1>
                <p className="m-0 mt-0.5 text-xs text-[#cab6a6]">
                  Full verification &amp; privacy view ({players.length} total DB records ·{" "}
                  {pendingPlayers.length} pending review ·{" "}
                  {players.filter((p) => p.status === "VERIFIED").length} verified ·{" "}
                  {players.filter((p) => isRetainedPlayer(p)).length} retained ·{" "}
                  {players.filter((p) => p.status === "SOLD" && !isRetainedPlayer(p)).length} sold)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    void runAdminAction(
                      "Updating registration gate...",
                      { action: "toggle_registrations", open: !session?.registrations_open },
                      `Registrations are now ${!session?.registrations_open ? "OPEN" : "CLOSED"}.`
                    )
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-bold uppercase tracking-wider ${
                    session?.registrations_open
                      ? "border-[#22d3ee]/70 bg-[#0c3140] text-[#a5f3fc]"
                      : "border-[#fb7185]/70 bg-[#4a0b17] text-[#fecdd3]"
                  }`}
                >
                  {session?.registrations_open ? (
                    <>
                      <Unlock className="h-3.5 w-3.5" /> Registrations: OPEN (Click to Close)
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" /> Registrations: CLOSED (Click to Open)
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#f6ce6c] bg-[#f6ce6c] px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider text-[#0b0918]"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Add Player
                </button>

                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-3 py-2 text-xs font-semibold text-[#e2dad1] hover:border-[#fb7185]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            </div>

            {actionAlert && (
              <div
                role="status"
                className={`rounded-xl border px-4 py-3 text-sm font-medium ${
                  actionAlert.type === "ok"
                    ? "border-[#22d3ee]/70 bg-[#0b2a38] text-[#a5f3fc]"
                    : "border-[#f43f5e]/70 bg-[#4c0d1b] text-[#fecdd3]"
                }`}
              >
                {actionAlert.text}
              </div>
            )}

            {/* Tab Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#c99031]/35 pb-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("live")}
                  className={`rounded-lg border px-4 py-2 text-sm font-bold uppercase tracking-wider transition ${
                    activeTab === "live"
                      ? "border-[#f6ce6c] bg-[#f6ce6c] text-[#0b0918]"
                      : "border-[#c99031]/45 bg-[#120d22] text-[#e2dad1]"
                  }`}
                >
                  Live Auction &amp; Dual Bidding
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("records")}
                  className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-bold uppercase tracking-wider transition ${
                    activeTab === "records"
                      ? "border-[#f6ce6c] bg-[#f6ce6c] text-[#0b0918]"
                      : "border-[#c99031]/45 bg-[#120d22] text-[#e2dad1]"
                  }`}
                >
                  <span>All Player Records</span>
                  {pendingPlayers.length > 0 && (
                    <span className="rounded-full bg-[#fb7185] px-2 py-0.5 text-[11px] font-extrabold text-white">
                      {pendingPlayers.length} New
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("buildings")}
                  className={`rounded-lg border px-4 py-2 text-sm font-bold uppercase tracking-wider transition ${
                    activeTab === "buildings"
                      ? "border-[#f6ce6c] bg-[#f6ce6c] text-[#0b0918]"
                      : "border-[#c99031]/45 bg-[#120d22] text-[#e2dad1]"
                  }`}
                >
                  5 Connected Buildings &amp; Exports
                </button>
              </div>

              {busyMsg && <span className="text-xs font-semibold text-[#67e8f9]">{busyMsg}</span>}
            </div>

            {/* TAB 1: LIVE AUCTION CONTROL ROOM */}
            {activeTab === "live" && (
              <div className="grid gap-6 lg:grid-cols-12">
                {/* Left 7 cols: Active Stage + Dual Bidding + Gavel Controls */}
                <div className="space-y-5 lg:col-span-7">
                  {/* Stage Status & Active Lot */}
                  <div className="rounded-2xl border-2 border-[#d4a44a] bg-gradient-to-b from-[#17112a] to-[#0b0918] p-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#f6ce6c]">
                        Active Hammer Stage · Round {session?.current_round ?? 1} ({session?.state})
                      </span>
                      <div className="flex items-center gap-2">
                        {session?.state === "LIVE" ? (
                          <button
                            type="button"
                            onClick={() => setConfirmPauseOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#fbbf24] bg-[#3b2606] px-3 py-1.5 text-xs font-bold text-[#fde68a]"
                          >
                            <Pause className="h-3.5 w-3.5" /> Pause Stage
                          </button>
                        ) : session?.state === "PAUSED" ? (
                          <button
                            type="button"
                            onClick={() =>
                              void runAdminAction("Resuming stage...", {
                                action: "set_play_state",
                                state: "LIVE",
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#22d3ee] bg-[#0b3342] px-3 py-1.5 text-xs font-bold text-[#a5f3fc]"
                          >
                            <Play className="h-3.5 w-3.5" /> Resume LIVE
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => {
                            setResetConfirmText("");
                            setConfirmResetModal("soft");
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#fb7185]/60 bg-[#3a0b16] px-3 py-1.5 text-xs font-bold text-[#fecdd3]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" /> Reset Controls
                        </button>
                      </div>
                    </div>

                    {activePlayer ? (
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                        <SpotlightPortraitFrame
                          src={activePlayer.photo_url}
                          alt={activePlayer.full_name}
                          hasPlayer
                          energized={Boolean(leadingTeam && session?.state === "LIVE")}
                          bidAmount={session?.highest_bid ?? 0}
                          playerId={activePlayer.id}
                          accentColor={leadingTeam?.badge_color ?? null}
                          sizeClass="h-28 w-28"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="m-0 text-xs font-bold uppercase tracking-wider text-[#f6ce6c]">
                            {formatLotNumber(activePlayer.lot_number)} · Home: {activePlayer.building} (Room {activePlayer.room_number})
                          </p>
                          <h2
                            className="m-0 mt-1 text-3xl font-bold uppercase text-[#f7f4e7]"
                            style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                          >
                            {activePlayer.full_name}
                          </h2>
                          <p className="m-0 text-sm text-[#d6cec5]">
                            {formatRoleLabel(activePlayer.role)} · {activePlayer.batting_style} Bat ·{" "}
                            {activePlayer.bowling_style} Bowl
                          </p>
                          <p className="m-0 mt-1 text-xs font-mono text-[#67e8f9]">
                            Admin Contact: {activePlayer.phone_number}
                          </p>
                        </div>

                        <div className="rounded-xl border border-[#d4a44a] bg-[#4c0d1b] px-4 py-3 text-center">
                          <p className="m-0 text-[10px] font-bold uppercase text-[#f5c5a1]">
                            {leadingTeam ? "Current Bid" : "Base Price"}
                          </p>
                          <p
                            className="m-0 tabular-nums text-3xl font-bold text-[#f7dbb3]"
                            style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                          >
                            {leadingTeam ? formatPoints(session?.highest_bid ?? 0) : "100"} PTS
                          </p>
                          <p className="m-0 text-xs font-semibold text-[#7ce4f2]">
                            {leadingTeam ? `Lead: ${leadingTeam.name}` : "No Bids Yet"}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="py-8 text-center">
                        <p
                          className="m-0 text-2xl font-bold uppercase text-[#f6ce6c]"
                          style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                        >
                          No Active Player Under Hammer
                        </p>
                        <p className="m-0 mt-1 text-xs text-[#cab6a6]">
                          Select a verified player from the Queue Manager on the right or click &ldquo;Random Next Player&rdquo;.
                        </p>
                      </div>
                    )}

                    {/* Auctioneer Primary Decision Buttons */}
                    <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <button
                        type="button"
                        disabled={!activePlayer || activeBids.length === 0}
                        onClick={() =>
                          void runAdminAction(
                            "Reverting last bid...",
                            { action: "undo_bid" },
                            "Undid the last bid."
                          )
                        }
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#fbbf24]/70 bg-[#2a1a08] px-4 py-3 text-sm font-bold text-[#fde68a] disabled:opacity-40"
                      >
                        <RotateCcw className="h-4 w-4" /> Undo Last Bid
                      </button>

                      <button
                        type="button"
                        disabled={!activePlayer || !leadingTeam}
                        onClick={() =>
                          void runAdminAction(
                            "Confirming official sale...",
                            { action: "confirm_sale" },
                            "Sale confirmed and saved to building roster!"
                          )
                        }
                        className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#f6ce6c] bg-gradient-to-r from-[#d4a44a] via-[#f6ce6c] to-[#c99031] px-4 py-3 text-sm font-extrabold uppercase tracking-wider text-[#0b0918] disabled:opacity-40"
                      >
                        <Gavel className="h-4 w-4" /> Confirm SOLD
                      </button>

                      <button
                        type="button"
                        disabled={!activePlayer}
                        onClick={() =>
                          void runAdminAction(
                            "Moving to Unsold Pool...",
                            { action: "mark_unsold" },
                            "Player moved to Unsold Pool for Round 2."
                          )
                        }
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#fb7185]/70 bg-[#4c0d1b] px-4 py-3 text-sm font-bold text-[#fecdd3] disabled:opacity-40"
                      >
                        <Ban className="h-4 w-4" /> Mark UNSOLD
                      </button>
                    </div>
                  </div>

                  {/* Dual Bidding Mode Panel (Admin Manual Bid on Behalf of Any Building) */}
                  <div className="rounded-2xl border border-[#c99031]/70 bg-[#100b21] p-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3
                          className="m-0 text-xl font-bold uppercase text-[#f6ce6c]"
                          style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                        >
                          Dual Bidding Mode — Click to Bid on Behalf of Any Building (+100)
                        </h3>
                        <p className="m-0 text-xs text-[#cab6a6]">
                          Use alongside or in place of live Building dashboards if a team&apos;s connection drops.
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {teams.map((t) => {
                        const elig = session
                          ? evaluateBidEligibility(t, session)
                          : { allowed: false, nextBid: 100, reason: "Unavailable" };
                        const isLeader = t.id === leadingTeam?.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            disabled={!elig.allowed}
                            onClick={() => void handleDualBid(t.id, t.name)}
                            className={`flex flex-col justify-between rounded-xl border-2 p-3 text-left transition ${
                              isLeader
                                ? "border-[#67e8f9] bg-[#0a2b38]"
                                : elig.allowed
                                ? "border-[#c99031] bg-[#17112a] hover:border-[#f6ce6c] hover:bg-[#22183f]"
                                : "cursor-not-allowed border-white/10 bg-[#0d0a18] opacity-60"
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <img src={t.crest_url} alt={t.name} className="h-8 w-8 object-contain" />
                              <div className="min-w-0">
                                <p className="m-0 truncate text-sm font-bold text-[#f6f1e2]">{t.name}</p>
                                <p className="m-0 tabular-nums text-[11px] text-[#cab6a6]">
                                  {formatPoints(t.remaining_purse)} · {t.players_bought}/{t.max_squad_size} · Max{" "}
                                  {formatPoints(t.max_possible_bid)}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`mt-2.5 block rounded-md px-2.5 py-1.5 text-center text-xs font-extrabold uppercase tabular-nums ${
                                isLeader
                                  ? "bg-[#67e8f9] text-[#072634]"
                                  : elig.allowed
                                  ? "bg-[#f6ce6c] text-[#0b0918]"
                                  : "bg-white/5 text-[#cab6a6]"
                              }`}
                            >
                              {isLeader
                                ? "Currently Leading"
                                : elig.allowed
                                ? `Bid ${formatPoints(elig.nextBid)} PTS`
                                : elig.reason?.slice(0, 32) || "Locked"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Right 5 cols: Player Queue Manager & Bid Log */}
                <div className="space-y-5 lg:col-span-5">
                  <div className="rounded-2xl border border-[#c99031]/70 bg-[#100b21] p-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3
                        className="m-0 text-xl font-bold uppercase text-[#f6ce6c]"
                        style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                      >
                        Player Queue Manager
                      </h3>
                      <div className="inline-flex rounded-lg border border-[#c99031]/50 bg-[#090714] p-0.5 text-xs">
                        <button
                          type="button"
                          onClick={() => setPoolTab("VERIFIED")}
                          className={`rounded-md px-2.5 py-1 font-semibold ${
                            poolTab === "VERIFIED" ? "bg-[#c99031] text-[#0b0918]" : "text-[#cab6a6]"
                          }`}
                        >
                          Verified ({players.filter((p) => p.status === "VERIFIED").length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setPoolTab("UNSOLD")}
                          className={`rounded-md px-2.5 py-1 font-semibold ${
                            poolTab === "UNSOLD" ? "bg-[#b4193a] text-white" : "text-[#cab6a6]"
                          }`}
                        >
                          Round 2 Unsold ({players.filter((p) => p.status === "UNSOLD").length})
                        </button>
                      </div>
                    </div>

                    <div className="mb-3 flex flex-wrap gap-1.5">
                      {(["ALL", ...PLAYER_ROLES] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setRoleFilter(r)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                            roleFilter === r
                              ? "border-[#67e8f9] bg-[#0c3140] text-[#a5f3fc]"
                              : "border-white/10 bg-white/5 text-[#d6cec5]"
                          }`}
                        >
                          {r === "ALL" ? "All Roles" : formatRoleLabel(r)}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={verifiedQueue.length === 0}
                      onClick={() =>
                        void runAdminAction("Picking random player...", {
                          action: "random_next",
                          roleFilter,
                          fromUnsoldPool: poolTab === "UNSOLD",
                        })
                      }
                      className="mb-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[#67e8f9] bg-gradient-to-r from-[#0b3e52] via-[#12627a] to-[#0b3e52] px-4 py-2.5 text-sm font-bold uppercase tracking-wider text-[#f5f7f0] disabled:opacity-40"
                    >
                      <Shuffle className="h-4 w-4" /> Random Next Player
                    </button>

                    {verifiedQueue.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#c99031]/40 p-6 text-center text-xs text-[#cab6a6]">
                        {poolTab === "VERIFIED"
                          ? "No verified players in this role filter yet. Approve registered players in the All Player Records tab."
                          : "No unsold players waiting for Round 2."}
                      </div>
                    ) : (
                      <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                        {verifiedQueue.map((p) => (
                          <div
                            key={p.id}
                            className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#150f29] p-2.5"
                          >
                            <img
                              src={p.photo_url}
                              alt={p.full_name}
                              loading="lazy"
                              decoding="async"
                              className="h-11 w-11 shrink-0 rounded-full border border-[#f6ce6c] object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="m-0 truncate text-sm font-bold text-[#f6f1e2]">
                                {p.full_name}
                              </p>
                              <p className="m-0 text-[11px] text-[#cab6a6]">
                                {formatLotNumber(p.lot_number)} · {formatRoleLabel(p.role)} · {p.building}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                void runAdminAction(`Staging ${p.full_name}...`, {
                                  action: "set_active_player",
                                  playerId: p.id,
                                  roundNumber: poolTab === "UNSOLD" ? 2 : 1,
                                })
                              }
                              className="shrink-0 rounded-lg border border-[#f6ce6c] bg-[#f6ce6c] px-3 py-1.5 text-xs font-extrabold uppercase text-[#0b0918]"
                            >
                              Stage
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: ALL REGISTERED RECORDS & ADMIN VERIFICATION */}
            {activeTab === "records" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#c99031]/60 bg-[#100b21] p-4">
                  <div className="flex flex-wrap gap-1.5">
                    {(["ALL", "PENDING", "VERIFIED", "SOLD", "UNSOLD", "REJECTED"] as const).map(
                      (st) => {
                        const cnt =
                          st === "ALL"
                            ? players.length
                            : players.filter((p) => p.status === st).length;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setStatusFilter(st)}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-bold uppercase ${
                              statusFilter === st
                                ? "border-[#67e8f9] bg-[#0c3140] text-[#a5f3fc]"
                                : "border-white/10 bg-white/5 text-[#d6cec5]"
                            }`}
                          >
                            {st} ({cnt})
                          </button>
                        );
                      }
                    )}
                  </div>

                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, phone, room, building..."
                    className="w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3.5 py-2 text-sm text-[#f6f1e2] placeholder-[#cab6a6]/60 focus:border-[#f6ce6c] focus:outline-none sm:w-72"
                  />
                </div>

                {filteredRecords.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#c99031]/50 bg-[#0f0b1e] p-12 text-center">
                    <UserCheck className="mx-auto mb-3 h-10 w-10 text-[#f6ce6c]/75" />
                    <p
                      className="m-0 text-2xl font-bold uppercase text-[#f6ce6c]"
                      style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                    >
                      No Player Records in Database Yet
                    </p>
                    <p className="mx-auto mt-1 max-w-md text-sm text-[#cab6a6]">
                      No dummy data is preloaded. Once players submit via the Public Registration Portal (`/register`) or Admin adds them, every record including photo, phone, and room appears here.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-2xl border border-[#c99031]/65 bg-[#0f0b20]">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#c99031]/40 bg-[#17112a] text-xs uppercase tracking-wider text-[#f6ce6c]">
                          <th className="px-4 py-3">Player &amp; Photo</th>
                          <th className="px-4 py-3">Role &amp; Style</th>
                          <th className="px-4 py-3">Private Contact (Admin Only)</th>
                          <th className="px-4 py-3">Status &amp; Result</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {filteredRecords.map((p) => {
                          const wonTeam = p.winning_team_id
                            ? teams.find((t) => t.id === p.winning_team_id)
                            : null;
                          return (
                            <tr key={p.id} className="hover:bg-white/[0.03]">
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  <img
                                    src={p.photo_url}
                                    alt={p.full_name}
                                    loading="lazy"
                                    decoding="async"
                                    className="h-12 w-12 shrink-0 rounded-full border border-[#f6ce6c] object-cover"
                                  />
                                  <div>
                                    <p className="m-0 font-bold text-[#f6f1e2]">
                                      {p.full_name}{" "}
                                      <span className="ml-1 text-xs font-normal text-[#cab6a6]">
                                        ({formatLotNumber(p.lot_number)})
                                      </span>
                                    </p>
                                    {p.bio && (
                                      <p className="m-0 mt-0.5 max-w-xs truncate text-xs text-[#cab6a6]">
                                        {p.bio}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-xs">
                                <p className="m-0 font-semibold text-[#f6ce6c]">
                                  {formatRoleLabel(p.role)}
                                </p>
                                <p className="m-0 text-[#d6cec5]">
                                  {p.batting_style} Bat · {p.bowling_style} Bowl
                                </p>
                              </td>
                              <td className="px-4 py-3 text-xs">
                                <p className="m-0 font-semibold text-[#f6f1e2]">
                                  {p.building} · Room {p.room_number || "—"}
                                </p>
                                <p className="m-0 font-mono text-[#67e8f9]">
                                  {p.phone_number || "—"}
                                </p>
                              </td>
                              <td className="px-4 py-3 text-xs">
                                <span
                                  className={`inline-block rounded-full border px-2.5 py-0.5 font-bold uppercase ${
                                    p.status === "VERIFIED"
                                      ? "border-[#22d3ee]/60 bg-[#0c3140] text-[#a5f3fc]"
                                      : p.status === "PENDING"
                                      ? "border-[#fbbf24]/60 bg-[#3a2808] text-[#fde68a]"
                                      : p.status === "SOLD"
                                      ? "border-[#f6ce6c]/70 bg-[#2b1f06] text-[#f6ce6c]"
                                      : p.status === "UNDER_HAMMER"
                                      ? "border-[#fb7185] bg-[#6b1523] text-white"
                                      : "border-white/20 bg-white/5 text-[#cab6a6]"
                                  }`}
                                >
                                  {isRetainedPlayer(p) ? "RETAINED" : p.status}
                                </span>
                                {wonTeam && p.final_price !== null && (
                                  <p className="m-0 mt-1 tabular-nums text-[11px] text-[#67e8f9]">
                                    {wonTeam.name} ·{" "}
                                    {getRetainedRoleBadge(p, wonTeam.id) ??
                                      `${formatPoints(p.final_price)} Pts`}
                                  </p>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap justify-end gap-1.5">
                                  {p.status === "PENDING" && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void adminUpdatePlayer(p.id, { status: "VERIFIED" })
                                      }
                                      className="inline-flex items-center gap-1 rounded border border-[#22d3ee] bg-[#0b3140] px-2.5 py-1 text-xs font-bold text-[#a5f3fc]"
                                    >
                                      <Check className="h-3.5 w-3.5" /> Approve
                                    </button>
                                  )}
                                  {p.status === "PENDING" || p.status === "VERIFIED" ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void adminUpdatePlayer(p.id, { status: "REJECTED" })
                                      }
                                      className="inline-flex items-center gap-1 rounded border border-[#fb7185]/60 bg-[#3d0a17] px-2 py-1 text-xs font-semibold text-[#fecdd3]"
                                    >
                                      <X className="h-3.5 w-3.5" /> Reject
                                    </button>
                                  ) : p.status === "REJECTED" ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void adminUpdatePlayer(p.id, { status: "VERIFIED" })
                                      }
                                      className="rounded border border-[#22d3ee]/60 px-2 py-1 text-xs text-[#67e8f9]"
                                    >
                                      Restore
                                    </button>
                                  ) : null}

                                  <button
                                    type="button"
                                    onClick={() => openEditModal(p)}
                                    className="inline-flex items-center gap-1 rounded border border-[#c99031]/60 bg-[#17112a] px-2.5 py-1 text-xs font-semibold text-[#f6ce6c]"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" /> Edit
                                  </button>

                                  {(p.status === "VERIFIED" || p.status === "UNSOLD") && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void runAdminAction(`Staging ${p.full_name}...`, {
                                          action: "set_active_player",
                                          playerId: p.id,
                                          roundNumber: p.status === "UNSOLD" ? 2 : 1,
                                        });
                                        setActiveTab("live");
                                      }}
                                      className="rounded border border-[#f6ce6c] bg-[#f6ce6c] px-2.5 py-1 text-xs font-extrabold text-[#0b0918]"
                                    >
                                      Go Live
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(p)}
                                    className="inline-flex items-center gap-1 rounded border border-[#fb7185]/60 bg-[#4a0b17] px-2.5 py-1 text-xs font-semibold text-[#fecdd3] hover:bg-[#6b1523]"
                                    aria-label={`Delete ${p.full_name}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" /> Delete
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: CONNECTED 5 BUILDING MONITORS & EXPORTS */}
            {activeTab === "buildings" && (
              <div className="space-y-6">
                {/* Export Complete Tournament Reports */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#c99031]/70 bg-[#100b21] p-5">
                  <div>
                    <h2
                      className="m-0 text-2xl font-bold uppercase text-[#f6ce6c]"
                      style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                    >
                      One-Click Complete Auction Exports (Admin Includes Private Contact Sheet)
                    </h2>
                    <p className="m-0 mt-1 text-xs text-[#cab6a6]">
                      Download all 5 building squads, purse summaries, and player registry directly from live DB state.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => snapshot && exportFullReportCsv(snapshot, true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#c99031] bg-[#19122e] px-3.5 py-2 text-xs font-bold text-[#f6ce6c] hover:bg-[#241a42]"
                    >
                      <Download className="h-3.5 w-3.5" /> Complete CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => snapshot && exportFullReportExcel(snapshot, true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#67e8f9] bg-[#0b2f3d] px-3.5 py-2 text-xs font-bold text-[#a5f3fc] hover:brightness-110"
                    >
                      <Download className="h-3.5 w-3.5" /> Complete Excel (.xlsx)
                    </button>
                    <button
                      type="button"
                      onClick={() => snapshot && exportFullReportPdf(snapshot, true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#f6ce6c] bg-[#f6ce6c] px-3.5 py-2 text-xs font-extrabold text-[#0b0918]"
                    >
                      <Download className="h-3.5 w-3.5" /> Complete PDF Report
                    </button>
                  </div>
                </div>

                {/* Building Tabs */}
                <div className="grid gap-3 sm:grid-cols-5">
                  {teams.map((t) => {
                    const active = t.id === monitoredTeam?.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedBuildingId(t.id)}
                        className={`flex items-center gap-3 rounded-xl border-2 p-3 text-left transition ${
                          active
                            ? "border-[#67e8f9] bg-[#0b2a38] shadow-[0_0_18px_rgba(34,211,238,0.3)]"
                            : "border-[#c99031]/55 bg-[#120d22] hover:border-[#f6ce6c]"
                        }`}
                      >
                        <img src={t.crest_url} alt={t.name} className="h-10 w-10 shrink-0 object-contain" />
                        <div className="min-w-0">
                          <p className="m-0 truncate text-sm font-bold text-[#f6f1e2]">{t.name}</p>
                          {(() => {
                            const lead = getBuildingLeadership(t.id);
                            return lead ? (
                              <p className="m-0 truncate text-[10px] font-medium text-[#f6ce6c]/90">
                                C: {lead.captain} · O: {lead.owner}
                              </p>
                            ) : null;
                          })()}
                          <p className="m-0 tabular-nums text-[11px] text-[#cab6a6]">
                            {formatPoints(t.remaining_purse)} Pts · {t.players_bought}/{t.max_squad_size}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Selected Building Connected Squad Inspection */}
                {monitoredTeam && (
                  <div className="rounded-2xl border border-[#c99031]/70 bg-[#100b20] p-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                      <div className="flex items-center gap-3">
                        <Users className="h-5 w-5 text-[#67e8f9]" />
                        <div>
                          <h3
                            className="m-0 text-2xl font-bold uppercase text-[#f6ce6c]"
                            style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                          >
                            {monitoredTeam.name} — Synced Roster ({monitoredSquad.length}/{monitoredTeam.max_squad_size})
                          </h3>
                          {(() => {
                            const lead = getBuildingLeadership(monitoredTeam.id);
                            return lead ? (
                              <p className="m-0 mt-0.5 text-xs font-semibold text-[#a5f3fc]">
                                Captain: {lead.captain} · Owner: {lead.owner}
                              </p>
                            ) : null;
                          })()}
                          <p className="m-0 tabular-nums text-xs text-[#cab6a6]">
                            Remaining Purse: {formatPoints(monitoredTeam.remaining_purse)} Pts · Max Bid:{" "}
                            {formatPoints(monitoredTeam.max_possible_bid)} Pts · Total Spent:{" "}
                            {formatPoints(monitoredTeam.total_purse - monitoredTeam.remaining_purse)} Pts
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => exportBuildingRosterCsv(monitoredTeam, players, true)}
                          className="rounded border border-[#c99031]/65 bg-[#19122e] px-3 py-1.5 text-xs font-semibold text-[#f6ce6c]"
                        >
                          CSV
                        </button>
                        <button
                          type="button"
                          onClick={() => exportBuildingRosterExcel(monitoredTeam, players, true)}
                          className="rounded border border-[#67e8f9]/65 bg-[#0b2f3d] px-3 py-1.5 text-xs font-semibold text-[#a5f3fc]"
                        >
                          Excel
                        </button>
                        <button
                          type="button"
                          onClick={() => exportBuildingRosterPdf(monitoredTeam, players, true)}
                          className="rounded border border-[#f6ce6c] bg-[#f6ce6c] px-3 py-1.5 text-xs font-bold text-[#0b0918]"
                        >
                          PDF Roster
                        </button>
                      </div>
                    </div>

                    {monitoredSquad.length === 0 ? (
                      <p className="m-0 py-8 text-center text-sm text-[#cab6a6]">
                        No players assigned to {monitoredTeam.name} yet.
                      </p>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {monitoredSquad.map((p) => (
                          <div
                            key={p.id}
                            className="flex items-center gap-3 rounded-xl border border-[#c99031]/40 bg-[#150f29] p-3"
                          >
                            <img
                              src={p.photo_url}
                              alt={p.full_name}
                              loading="lazy"
                              decoding="async"
                              className="h-12 w-12 shrink-0 rounded-full border border-[#f6ce6c] object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="m-0 truncate text-sm font-bold text-[#f6f1e2]">
                                {p.full_name}
                              </p>
                              <p className="m-0 text-xs text-[#cab6a6]">
                                {formatRoleLabel(p.role)} · Rm {p.room_number}
                              </p>
                              <p className="m-0 text-[11px] font-mono text-[#67e8f9]">
                                {p.phone_number}
                              </p>
                            </div>
                            <div className="flex flex-col items-end gap-1.5">
                              <span
                                className={`tabular-nums rounded border px-2.5 py-1 text-xs font-bold ${
                                  isRetainedPlayer(p)
                                    ? "border-[#67e8f9]/55 bg-[#0b2f3d] text-[#a5f3fc]"
                                    : "border-[#f6ce6c]/50 bg-[#2b1f06] text-[#f6ce6c]"
                                }`}
                              >
                                {getRetainedRoleBadge(p, monitoredTeam.id) ??
                                  formatPoints(p.final_price ?? 0)}
                              </span>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(p)}
                                className="inline-flex items-center gap-1 rounded border border-[#fb7185]/55 bg-[#4a0b17] px-2 py-0.5 text-[11px] font-semibold text-[#fecdd3] hover:bg-[#6b1523]"
                              >
                                <Trash2 className="h-3 w-3" /> Delete
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Database Scale (200+ Players), Vercel Blob Photos & Legacy Data Recovery */}
                <div className="rounded-2xl border-2 border-[#67e8f9]/45 bg-[#0f0b20] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
                    <div>
                      <h3
                        className="m-0 flex items-center gap-2 text-2xl font-bold uppercase text-[#67e8f9]"
                        style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                      >
                        <Database className="h-5 w-5" />
                        Database Scale (200+ Players), Blob Photo Offload &amp; Backup Recovery
                      </h3>
                      <p className="m-0 mt-1 text-xs text-[#cab6a6]">
                        Active backend:{" "}
                        <strong className="uppercase text-[#f6ce6c]">
                          {snapshot?.backend || "checking"}
                        </strong>{" "}
                        · {players.length} players stored · Photos serve from Vercel Blob or cached{" "}
                        <code className="text-[#a5f3fc]">/api/players/[id]/photo</code> so live state
                        polls stay tiny even beyond 200+ members.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href="/api/admin/migrate"
                        download
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#f6ce6c] bg-[#2a1f07] px-3.5 py-2 text-xs font-bold text-[#f6ce6c] hover:brightness-110"
                      >
                        <Download className="h-3.5 w-3.5" /> Download JSON Backup
                      </a>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#34d399] bg-[#0b3326] px-3.5 py-2 text-xs font-bold text-[#a7f3d0] hover:brightness-110">
                        <HardDriveUpload className="h-3.5 w-3.5" />
                        Restore JSON Backup
                        <input
                          type="file"
                          accept=".json,application/json"
                          onChange={handleRestoreBackupFile}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={Boolean(busyMsg)}
                        onClick={() =>
                          void runMigrationAction(
                            "Offloading inline DB photos to Vercel Blob...",
                            { action: "offload_photos" },
                            (res) =>
                              `Offloaded ${Number(res.migrated || 0)} inline photos to Vercel Blob (${Number(
                                res.skipped || 0
                              )} already external or skipped).`
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#67e8f9] bg-[#0b2f3d] px-3.5 py-2 text-xs font-bold text-[#a5f3fc] hover:brightness-110 disabled:opacity-60"
                      >
                        <UploadCloud className="h-3.5 w-3.5" /> Offload Inline Photos to Vercel Blob
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col gap-3 rounded-xl border border-white/10 bg-[#150f29] p-4 sm:flex-row sm:items-end">
                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor="legacyDbUrl"
                        className="block text-xs font-bold uppercase tracking-wider text-[#f6ce6c]"
                      >
                        Recover Players From Previous Postgres / Neon Database (Optional URL)
                      </label>
                      <p className="m-0 mt-0.5 text-[11px] text-[#cab6a6]">
                        Merges missing players, buildings, session state, and photos from an older DB into the active one without overwriting existing records. Leave blank to auto-use Vercel&apos;s <code className="text-white">LEGACY_DATABASE_URL</code> / <code className="text-white">NEON_DATABASE_URL</code>.
                      </p>
                      <input
                        id="legacyDbUrl"
                        type="password"
                        autoComplete="off"
                        value={legacySourceUrl}
                        onChange={(e) => setLegacySourceUrl(e.target.value)}
                        placeholder="postgres://... (optional — leave blank to use Vercel env)"
                        className="mt-2 w-full rounded-lg border border-[#c99031]/65 bg-[#090714] px-3 py-2 text-xs text-[#f6f1e2] focus:border-[#67e8f9] focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(busyMsg)}
                      onClick={() =>
                        void runMigrationAction(
                          "Importing players from previous database...",
                          {
                            action: "recover_legacy",
                            ...(legacySourceUrl.trim()
                              ? { sourceUrl: legacySourceUrl.trim() }
                              : {}),
                          },
                          (res) =>
                            `Imported ${Number(res.imported || 0)} players from previous DB (${Number(
                              res.skippedDuplicates || 0
                            )} duplicates preserved).`
                        )
                      }
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#f6ce6c] bg-[#f6ce6c] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#0b0918] disabled:opacity-60"
                    >
                      <Database className="h-3.5 w-3.5" /> Import Players From Previous DB
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Edit Player Modal */}
      {editingPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={saveEditPlayer}
            className="w-full max-w-lg space-y-4 rounded-2xl border-2 border-[#f6ce6c] bg-[#120c22] p-6"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3
                className="m-0 text-2xl font-bold uppercase text-[#f6ce6c]"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                Edit Player Record · {formatLotNumber(editingPlayer.lot_number)}
              </h3>
              <button
                type="button"
                onClick={() => setEditingPlayer(null)}
                className="rounded p-1 text-[#cab6a6] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#e2dad1]">Full Name</label>
                <input
                  type="text"
                  required
                  value={editPatch.full_name}
                  onChange={(e) => setEditPatch({ ...editPatch, full_name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#e2dad1]">Role</label>
                <select
                  value={editPatch.role}
                  onChange={(e) => setEditPatch({ ...editPatch, role: e.target.value as PlayerRole })}
                  className="mt-1 w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3 py-2 text-sm text-white"
                >
                  {PLAYER_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {formatRoleLabel(r)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#e2dad1]">Home Building</label>
                <select
                  value={editPatch.building}
                  onChange={(e) => setEditPatch({ ...editPatch, building: e.target.value as PlayerBuildingOption })}
                  className="mt-1 w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3 py-2 text-sm text-white"
                >
                  {PLAYER_BUILDING_OPTIONS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#e2dad1]">Batting</label>
                <select
                  value={editPatch.batting_style}
                  onChange={(e) =>
                    setEditPatch({ ...editPatch, batting_style: e.target.value as BattingStyle })
                  }
                  className="mt-1 w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3 py-2 text-sm text-white"
                >
                  {BATTING_STYLES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#e2dad1]">Bowling</label>
                <select
                  value={editPatch.bowling_style}
                  onChange={(e) =>
                    setEditPatch({ ...editPatch, bowling_style: e.target.value as BowlingStyle })
                  }
                  className="mt-1 w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3 py-2 text-sm text-white"
                >
                  {BOWLING_STYLES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#e2dad1]">Room Number</label>
                <input
                  type="text"
                  required
                  value={editPatch.room_number}
                  onChange={(e) => setEditPatch({ ...editPatch, room_number: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#e2dad1]">Phone Number</label>
                <input
                  type="tel"
                  required
                  value={editPatch.phone_number}
                  onChange={(e) => setEditPatch({ ...editPatch, phone_number: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#e2dad1]">Short Bio</label>
                <input
                  type="text"
                  maxLength={140}
                  value={editPatch.bio}
                  onChange={(e) => setEditPatch({ ...editPatch, bio: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingPlayer(null)}
                className="rounded-lg border border-white/20 px-4 py-2 text-sm text-[#d6cec5]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg border border-[#f6ce6c] bg-[#f6ce6c] px-5 py-2 text-sm font-extrabold text-[#0b0918]"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Direct Verified Player Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreateDirectPlayer}
            className="my-8 w-full max-w-2xl space-y-4 rounded-2xl border-2 border-[#f6ce6c] bg-[#120c22] p-6"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3
                className="m-0 text-2xl font-bold uppercase text-[#f6ce6c]"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                Add &amp; Verify Player Directly (Admin Entry)
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded p-1 text-[#cab6a6] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <PhotoCropUploader
              value={newPlayer.photo_data_url}
              onChange={(photo_data_url) => setNewPlayer({ ...newPlayer, photo_data_url })}
              required
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#e2dad1]">Full Name *</label>
                <input
                  type="text"
                  required
                  value={newPlayer.full_name}
                  onChange={(e) => setNewPlayer({ ...newPlayer, full_name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#e2dad1]">Role *</label>
                <select
                  value={newPlayer.role}
                  onChange={(e) => setNewPlayer({ ...newPlayer, role: e.target.value as PlayerRole })}
                  className="mt-1 w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3 py-2 text-sm text-white"
                >
                  {PLAYER_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {formatRoleLabel(r)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#e2dad1]">Building *</label>
                <select
                  value={newPlayer.building}
                  onChange={(e) =>
                    setNewPlayer({ ...newPlayer, building: e.target.value as PlayerBuildingOption })
                  }
                  className="mt-1 w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3 py-2 text-sm text-white"
                >
                  {PLAYER_BUILDING_OPTIONS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#e2dad1]">Room No *</label>
                <input
                  type="text"
                  required
                  value={newPlayer.room_number}
                  onChange={(e) => setNewPlayer({ ...newPlayer, room_number: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#e2dad1]">Phone Number *</label>
                <input
                  type="tel"
                  required
                  value={newPlayer.phone_number}
                  onChange={(e) => setNewPlayer({ ...newPlayer, phone_number: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#e2dad1]">Bio (Optional)</label>
                <input
                  type="text"
                  maxLength={140}
                  value={newPlayer.bio}
                  onChange={(e) => setNewPlayer({ ...newPlayer, bio: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg border border-white/20 px-4 py-2 text-sm text-[#d6cec5]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#f6ce6c] bg-[#f6ce6c] px-5 py-2 text-sm font-extrabold text-[#0b0918]"
              >
                <CheckCircle2 className="h-4 w-4" /> Save &amp; Verify Player
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirmation Prompt: Pause Live Auction */}
      {confirmPauseOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border-2 border-[#fbbf24] bg-[#140e24] p-6">
            <h3
              className="m-0 text-2xl font-bold uppercase text-[#fde68a]"
              style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
            >
              Pause Live Bidding?
            </h3>
            <p className="mt-2 text-sm text-[#d6cec5]">
              All 5 Building Bidder dashboards and Dual Bidding buttons will lock immediately until you resume.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmPauseOpen(false)}
                className="rounded-lg border border-white/20 px-4 py-2 text-sm text-[#e2dad1]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmPauseOpen(false);
                  void runAdminAction("Pausing stage...", {
                    action: "set_play_state",
                    state: "PAUSED",
                  });
                }}
                className="rounded-lg border border-[#fbbf24] bg-[#fbbf24] px-4 py-2 text-sm font-extrabold text-[#0b0918]"
              >
                Yes, Pause Stage
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Prompt: Reset Auction */}
      {confirmResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border-2 border-[#fb7185] bg-[#1a0b16] p-6">
            <h3
              className="m-0 text-2xl font-bold uppercase text-[#fecdd3]"
              style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
            >
              Confirm Auction Reset
            </h3>
            <p className="mt-2 text-sm text-[#e2dad1]">
              Choose whether to reset auction bids/sales only (preserving verified registered players) or wipe every record completely.
            </p>

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setConfirmResetModal("soft")}
                className={`rounded-xl border p-3 text-left text-xs ${
                  confirmResetModal === "soft"
                    ? "border-[#fbbf24] bg-[#362409] text-[#fde68a]"
                    : "border-white/15 bg-white/5 text-[#d6cec5]"
                }`}
              >
                <p className="m-0 font-bold uppercase">Soft Reset Auction</p>
                <p className="m-0 mt-1 opacity-85">
                  Restores purses to 10,000, clears auction bids &amp; purchases, keeps retained &amp; verified players.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetModal("full")}
                className={`rounded-xl border p-3 text-left text-xs ${
                  confirmResetModal === "full"
                    ? "border-[#fb7185] bg-[#4a0b17] text-[#fecdd3]"
                    : "border-white/15 bg-white/5 text-[#d6cec5]"
                }`}
              >
                <p className="m-0 font-bold uppercase">Full Wipe Database</p>
                <p className="m-0 mt-1 opacity-85">
                  Deletes all registered players, photos, bids, and resets purses to 10,000.
                </p>
              </button>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-semibold text-[#fecdd3]">
                Type <strong>RESET</strong> to confirm this irreversible action:
              </label>
              <input
                type="text"
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
                placeholder="RESET"
                className="mt-1.5 w-full rounded-lg border border-[#fb7185]/60 bg-[#0b0918] px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmResetModal(null)}
                className="rounded-lg border border-white/20 px-4 py-2 text-sm text-[#e2dad1]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetConfirmText.trim().toUpperCase() !== "RESET"}
                onClick={() => {
                  const mode = confirmResetModal;
                  setConfirmResetModal(null);
                  void runAdminAction(
                    "Resetting auction...",
                    { action: "reset_auction", mode },
                    mode === "full"
                      ? "Full database wiped to clean empty tournament state."
                      : "Auction progress reset while preserving verified player records."
                  );
                }}
                className="rounded-lg border border-[#fb7185] bg-[#fb7185] px-4 py-2 text-sm font-extrabold text-[#1a050b] disabled:opacity-40"
              >
                Execute Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Prompt: Delete Player Record */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border-2 border-[#fb7185] bg-[#1a0b16] p-6">
            <div className="flex items-center gap-3 border-b border-white/10 pb-3">
              <img
                src={deleteTarget.photo_url}
                alt={deleteTarget.full_name}
                className="h-12 w-12 shrink-0 rounded-full border border-[#fb7185] object-cover"
              />
              <div>
                <h3
                  className="m-0 text-2xl font-bold uppercase text-[#fecdd3]"
                  style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                >
                  Delete Player Record?
                </h3>
                <p className="m-0 text-xs text-[#e2dad1]">
                  {deleteTarget.full_name} · {formatLotNumber(deleteTarget.lot_number)} ({deleteTarget.status})
                </p>
              </div>
            </div>

            <p className="mt-3 text-sm text-[#e2dad1]">
              This permanently removes the player record, bid history, and uploaded photo from the database.
            </p>

            {deleteTarget.status === "SOLD" && deleteTarget.winning_team_id && (deleteTarget.final_price ?? 0) > 0 && (
              <div className="mt-3 rounded-lg border border-[#f6ce6c]/60 bg-[#2b1c07] p-3 text-xs text-[#fde68a]">
                <strong>Confirmed Purchase Refund:</strong>{" "}
                {teams.find((t) => t.id === deleteTarget.winning_team_id)?.name ?? deleteTarget.winning_team_id}{" "}
                will automatically be refunded{" "}
                <strong className="tabular-nums">{formatPoints(deleteTarget.final_price ?? 0)} PTS</strong>{" "}
                and this player will be removed from their squad.
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-white/20 px-4 py-2 text-sm text-[#e2dad1]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeletePlayer()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#fb7185] bg-[#fb7185] px-4 py-2 text-sm font-extrabold text-[#1a050b]"
              >
                <Trash2 className="h-4 w-4" /> Confirm Delete Record
              </button>
            </div>
          </div>
        </div>
      )}

      <SoldCelebrationModal
        banner={session?.last_sold_banner ?? null}
        onDismiss={() => void runAdminAction("Clearing banner...", { action: "dismiss_banner" })}
      />
    </div>
  );
}

export default function AdminPage() {
  return (
    <AuctionProvider scope="admin">
      <AdminConsoleInner />
    </AuctionProvider>
  );
}
