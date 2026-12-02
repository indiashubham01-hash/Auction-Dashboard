"use client";

import { CheckCircle2, Lock, Shield, Sparkles, UserPlus } from "lucide-react";
import Link from "next/link";
import React, { useState } from "react";
import { PhotoCropUploader } from "@/components/PhotoCropUploader";
import { StageHeader } from "@/components/StageHeader";
import { AuctionProvider, useAuction } from "@/lib/auction-store";
import type {
  BattingStyle,
  BowlingStyle,
  BuildingName,
  PlayerRecord,
  PlayerRole,
} from "@/lib/auction-types";
import {
  BATTING_STYLES,
  BOWLING_STYLES,
  BUILDING_NAMES,
  formatLotNumber,
  formatRoleLabel,
  normalizePhone,
  PLAYER_ROLES,
} from "@/lib/bidding-engine";

function RegisterFormInner() {
  const { snapshot, connected, loading, registerPlayer } = useAuction();
  const registrationsOpen = snapshot?.session?.registrations_open ?? true;

  const [fullName, setFullName] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState("");
  const [role, setRole] = useState<PlayerRole>("ALL_ROUNDER");
  const [battingStyle, setBattingStyle] = useState<BattingStyle>("Right-hand");
  const [bowlingStyle, setBowlingStyle] = useState<BowlingStyle>("Medium");
  const [building, setBuilding] = useState<BuildingName>("Parmeshwar Niwas");
  const [roomNumber, setRoomNumber] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [bio, setBio] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedPlayer, setSubmittedPlayer] = useState<PlayerRecord | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError("Please enter your Full Name.");
      return;
    }
    if (!photoDataUrl) {
      setError("Profile photo upload is mandatory before submitting registration.");
      return;
    }
    if (!roomNumber.trim()) {
      setError("Please enter your Room Number.");
      return;
    }
    if (normalizePhone(phoneNumber).length < 10) {
      setError("Please enter a valid 10-digit Phone Number (used to prevent duplicate entries).");
      return;
    }

    setSubmitting(true);
    try {
      const created = await registerPlayer({
        full_name: fullName.trim(),
        photo_data_url: photoDataUrl,
        role,
        batting_style: battingStyle,
        bowling_style: bowlingStyle,
        building,
        room_number: roomNumber.trim(),
        phone_number: phoneNumber.trim(),
        bio: bio.trim(),
      });
      setSubmittedPlayer(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save registration.");
    } finally {
      setSubmitting(false);
    }
  };

  const resetForAnother = () => {
    setSubmittedPlayer(null);
    setFullName("");
    setPhotoDataUrl("");
    setRoomNumber("");
    setPhoneNumber("");
    setBio("");
    setError(null);
  };

  return (
    <div className="min-h-screen bg-[#0b0918] text-[#f6f1e2]">
      <StageHeader activeRoute="register" session={snapshot?.session} connected={connected} />

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#c99031]/35 pb-4">
          <div>
            <h1
              className="m-0 text-3xl font-bold uppercase tracking-wide text-[#f6ce6c] sm:text-4xl"
              style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
            >
              Player Registration Portal
            </h1>
            <p className="m-0 mt-1 text-sm text-[#cab6a6]">
              Register once with your photo, role, and room contact. Submissions are stored directly in the tournament database for Admin verification.
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-bold uppercase tracking-wider ${
              registrationsOpen
                ? "border-[#22d3ee]/60 bg-[#0d3342] text-[#a5f3fc]"
                : "border-[#f43f5e]/60 bg-[#4c0d1b] text-[#fecdd3]"
            }`}
          >
            {registrationsOpen ? (
              <>
                <Sparkles className="h-3.5 w-3.5" /> Registrations Open
              </>
            ) : (
              <>
                <Lock className="h-3.5 w-3.5" /> Registrations Closed
              </>
            )}
          </span>
        </div>

        {!loading && !registrationsOpen ? (
          <div className="rounded-2xl border-2 border-[#f43f5e]/60 bg-gradient-to-b from-[#3d0a17] to-[#14091b] p-8 text-center">
            <Lock className="mx-auto mb-3 h-10 w-10 text-[#fb7185]" />
            <h2
              className="m-0 text-3xl font-bold uppercase text-[#fff2f5]"
              style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
            >
              Player Registrations Are Closed
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-[#f3d1d9]">
              The Tournament Admin has closed new player entries and locked the pool for live auction rounds.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/"
                className="rounded-lg border border-[#f6ce6c] bg-[#f6ce6c] px-5 py-2.5 text-sm font-bold text-[#0b0918] no-underline"
              >
                Watch Live Auction Stage
              </Link>
              <Link
                href="/squads"
                className="rounded-lg border border-[#c99031] bg-[#160f28] px-5 py-2.5 text-sm font-semibold text-[#f6ce6c] no-underline"
              >
                View Teams &amp; Squads
              </Link>
            </div>
          </div>
        ) : submittedPlayer ? (
          <div className="rounded-2xl border-2 border-[#22d3ee]/70 bg-gradient-to-b from-[#0e2a3a] to-[#0a0f1f] p-6 sm:p-8">
            <div className="flex flex-col items-center gap-5 sm:flex-row">
              <img
                src={submittedPlayer.photo_url}
                alt={submittedPlayer.full_name}
                className="h-28 w-28 shrink-0 rounded-full border-2 border-[#f6ce6c] object-cover shadow-[0_0_24px_rgba(246,206,108,0.3)]"
              />
              <div className="text-center sm:text-left">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#22d3ee]/60 bg-[#0c394a] px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-[#a5f3fc]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Stored in Database · {formatLotNumber(submittedPlayer.lot_number)}
                </span>
                <h2
                  className="m-0 mt-2 text-3xl font-bold uppercase text-[#f6f1e2]"
                  style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                >
                  {submittedPlayer.full_name}
                </h2>
                <p className="m-0 mt-1 text-sm text-[#cab6a6]">
                  {formatRoleLabel(submittedPlayer.role)} · {submittedPlayer.batting_style} Bat ·{" "}
                  {submittedPlayer.bowling_style} Bowl · {submittedPlayer.building}
                </p>
                <p className="m-0 mt-2 text-xs text-[#93e5f7]">
                  Status: <strong>PENDING ADMIN APPROVAL</strong> — Your record is now visible inside the Admin Dashboard for verification into the Auction Pool.
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-3 border-t border-white/10 pt-5">
              <button
                type="button"
                onClick={resetForAnother}
                className="inline-flex items-center gap-2 rounded-lg border border-[#f6ce6c] bg-[#f6ce6c] px-4 py-2.5 text-sm font-bold text-[#0b0918] transition hover:brightness-105"
              >
                <UserPlus className="h-4 w-4" />
                Register Another Player
              </button>
              <Link
                href="/"
                className="inline-flex items-center gap-2 rounded-lg border border-[#c99031] bg-[#130d24] px-4 py-2.5 text-sm font-semibold text-[#f6ce6c] no-underline"
              >
                Go to Live Auction Stage
              </Link>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-6 rounded-2xl border-2 border-[#c99031]/75 bg-gradient-to-b from-[#150f29]/95 to-[#0b0918] p-5 shadow-[0_18px_48px_rgba(0,0,0,0.65)] sm:p-7"
          >
            {/* 1. Mandatory Photo Upload with Auto-Cropper */}
            <PhotoCropUploader value={photoDataUrl} onChange={setPhotoDataUrl} required />

            {/* 2. Identity & Role */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="fullName" className="block text-sm font-semibold text-[#f6f1e2]">
                  Full Name <span className="text-[#fb7185]">*</span>
                </label>
                <input
                  id="fullName"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter player's full name"
                  className="mt-1.5 w-full rounded-lg border border-[#c99031]/65 bg-[#090714] px-3.5 py-2.5 text-sm text-[#f6f1e2] placeholder-[#cab6a6]/50 focus:border-[#f6ce6c] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <span className="block text-sm font-semibold text-[#f6f1e2]">
                  Primary Playing Role <span className="text-[#fb7185]">*</span>
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {PLAYER_ROLES.map((r) => {
                    const active = role === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRole(r)}
                        className={`rounded-lg border px-3 py-2.5 text-sm font-semibold transition ${
                          active
                            ? "border-[#67e8f9] bg-[#0e394a] text-[#a5f3fc] shadow-[0_0_14px_rgba(34,211,238,0.3)]"
                            : "border-[#c99031]/45 bg-[#0d0a1a] text-[#d6cec5] hover:border-[#f6ce6c]"
                        }`}
                      >
                        {formatRoleLabel(r)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="battingStyle" className="block text-sm font-semibold text-[#f6f1e2]">
                  Batting Style
                </label>
                <select
                  id="battingStyle"
                  value={battingStyle}
                  onChange={(e) => setBattingStyle(e.target.value as BattingStyle)}
                  className="mt-1.5 w-full rounded-lg border border-[#c99031]/65 bg-[#090714] px-3.5 py-2.5 text-sm text-[#f6f1e2] focus:border-[#f6ce6c] focus:outline-none"
                >
                  {BATTING_STYLES.map((s) => (
                    <option key={s} value={s}>
                      {s} Bat
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="bowlingStyle" className="block text-sm font-semibold text-[#f6f1e2]">
                  Bowling Style
                </label>
                <select
                  id="bowlingStyle"
                  value={bowlingStyle}
                  onChange={(e) => setBowlingStyle(e.target.value as BowlingStyle)}
                  className="mt-1.5 w-full rounded-lg border border-[#c99031]/65 bg-[#090714] px-3.5 py-2.5 text-sm text-[#f6f1e2] focus:border-[#f6ce6c] focus:outline-none"
                >
                  {BOWLING_STYLES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 3. Admin-Only Contact Details */}
            <div className="rounded-xl border border-[#c99031]/40 bg-[#0d091c] p-4">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#f6ce6c]">
                <Shield className="h-4 w-4 text-[#67e8f9]" />
                Hostel &amp; Contact Details (Strictly Visible to Admin Only)
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="building" className="block text-xs font-semibold text-[#e2dad1]">
                    Hostel / Building <span className="text-[#fb7185]">*</span>
                  </label>
                  <select
                    id="building"
                    value={building}
                    onChange={(e) => setBuilding(e.target.value as BuildingName)}
                    className="mt-1.5 w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3 py-2.5 text-sm text-[#f6f1e2] focus:border-[#f6ce6c] focus:outline-none"
                  >
                    {BUILDING_NAMES.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="roomNumber" className="block text-xs font-semibold text-[#e2dad1]">
                    Room Number <span className="text-[#fb7185]">*</span>
                  </label>
                  <input
                    id="roomNumber"
                    type="text"
                    required
                    value={roomNumber}
                    onChange={(e) => setRoomNumber(e.target.value)}
                    placeholder="e.g., 204"
                    className="mt-1.5 w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3 py-2.5 text-sm text-[#f6f1e2] placeholder-[#cab6a6]/50 focus:border-[#f6ce6c] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="phoneNumber" className="block text-xs font-semibold text-[#e2dad1]">
                    Phone Number (Unique) <span className="text-[#fb7185]">*</span>
                  </label>
                  <input
                    id="phoneNumber"
                    type="tel"
                    required
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="mt-1.5 w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3 py-2.5 text-sm text-[#f6f1e2] placeholder-[#cab6a6]/50 focus:border-[#f6ce6c] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* 4. Optional Bio */}
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="bio" className="block text-sm font-semibold text-[#f6f1e2]">
                  Short Bio / Past Achievements (Optional)
                </label>
                <span className="text-xs tabular-nums text-[#cab6a6]">{bio.length}/140</span>
              </div>
              <input
                id="bio"
                type="text"
                maxLength={140}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="e.g., Top wicket-taker in MLV Cup 2025 · Finisher"
                className="mt-1.5 w-full rounded-lg border border-[#c99031]/60 bg-[#090714] px-3.5 py-2.5 text-sm text-[#f6f1e2] placeholder-[#cab6a6]/50 focus:border-[#f6ce6c] focus:outline-none"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-[#f43f5e]/70 bg-[#4c0d1b] px-4 py-3 text-sm font-medium text-[#fecdd3]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#f6ce6c] bg-gradient-to-r from-[#d4a44a] via-[#f6ce6c] to-[#c99031] px-6 py-3.5 text-base font-extrabold uppercase tracking-wider text-[#0b0918] shadow-[0_6px_24px_rgba(246,206,108,0.3)] transition hover:brightness-105 disabled:opacity-60"
            >
              <UserPlus className="h-5 w-5" />
              {submitting ? "Saving Record to Database..." : "Submit Player Registration"}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <AuctionProvider scope="public">
      <RegisterFormInner />
    </AuctionProvider>
  );
}
