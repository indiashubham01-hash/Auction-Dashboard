"use client";

import React, { useEffect, useId, useRef, useState } from "react";

export interface SpotlightProps {
  /** True when a player is currently under the hammer / displayed in the spot */
  hasPlayer: boolean;
  /** True when Option B stadium cyan+gold cross-beams kick in (e.g. LIVE with leading bid) */
  energized: boolean;
  /** Current highest bid points — bumps trigger real-time 3D moving-head lock-on pulse */
  bidAmount?: number;
  /** Active player ID — player changes trigger fresh 3D top-down lock-on entrance */
  playerId?: string | null;
  /** Leading building badge color hex for real-time team beam accents */
  accentColor?: string | null;
}

const BRIGHT_TEAM_RGB: Record<string, string> = {
  "#2563eb": "96, 165, 250", // Parmeshwar Niwas (royal sky-blue glow)
  "#0891b2": "34, 211, 238", // Shiv Niwas (electric cyan glow)
  "#b91c1c": "251, 113, 133", // Ganesh Niwas (crimson-rose glow)
  "#0f766e": "45, 212, 191", // Kartikeya Niwas (emerald-teal glow)
  "#b45309": "251, 191, 36", // Shankar Niwas (amber-gold glow)
};

function resolveAccentRgb(hex?: string | null): string {
  if (!hex) return "34, 211, 238";
  const norm = hex.trim().toLowerCase();
  if (BRIGHT_TEAM_RGB[norm]) return BRIGHT_TEAM_RGB[norm];
  const m = /^#([0-9a-f]{6})$/i.exec(norm);
  if (!m) return "34, 211, 238";
  const r = Math.min(255, Math.round(parseInt(m[1].slice(0, 2), 16) * 1.25));
  const g = Math.min(255, Math.round(parseInt(m[1].slice(2, 4), 16) * 1.25));
  const b = Math.min(255, Math.round(parseInt(m[1].slice(4, 6), 16) * 1.25));
  return `${r}, ${g}, ${b}`;
}

function useBidSurge(playerId?: string | null, bidAmount?: number) {
  const [surgeKey, setSurgeKey] = useState(0);
  const [surging, setSurging] = useState(false);
  const prevRef = useRef<{ p: string | null | undefined; b: number | undefined } | null>(null);

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = { p: playerId, b: bidAmount };
    if (!prev) {
      if (playerId) {
        setSurgeKey((k) => k + 1);
        setSurging(true);
      }
      return;
    }
    const playerChanged = Boolean(playerId && playerId !== prev.p);
    const bidIncreased = Boolean(playerId && (bidAmount ?? 0) > (prev.b ?? 0));
    if (playerChanged || bidIncreased) {
      setSurgeKey((k) => k + 1);
      setSurging(true);
    }
  }, [playerId, bidAmount]);

  useEffect(() => {
    if (!surging) return;
    const t = setTimeout(() => setSurging(false), 1250);
    return () => clearTimeout(t);
  }, [surgeKey, surging]);

  return { surgeKey, surging };
}

function BrassTheatreFixture({
  className,
  style,
  flip = false,
}: {
  className?: string;
  style?: React.CSSProperties;
  flip?: boolean;
}) {
  const uid = useId();
  const housingId = `brassHousing-${uid}`;
  const lensId = `lampLens-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      style={{
        ...style,
        transform: `${style?.transform ?? ""} ${flip ? "scaleX(-1)" : ""}`.trim(),
      }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={housingId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="45%" stopColor="#c99031" />
          <stop offset="100%" stopColor="#664310" />
        </linearGradient>
        <radialGradient id={lensId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#fef08a" />
          <stop offset="100%" stopColor="#d97706" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="13" y="2" width="12" height="6" rx="2" fill="#926620" />
      <path d="M19 8 L23 20" stroke="#c99031" strokeWidth="3.5" strokeLinecap="round" />
      <g transform="rotate(34 28 28)">
        <rect
          x="12"
          y="16"
          width="28"
          height="22"
          rx="4"
          fill={`url(#${housingId})`}
          stroke="#f6ce6c"
          strokeWidth="1.2"
        />
        <path d="M40 14 L50 10 L50 44 L40 40 Z" fill="#8b5d16" stroke="#f6ce6c" strokeWidth="1" />
        <ellipse cx="48" cy="27" rx="5" ry="13" fill={`url(#${lensId})`} />
      </g>
    </svg>
  );
}

function StadiumFloodRig({
  className,
  style,
  flip = false,
}: {
  className?: string;
  style?: React.CSSProperties;
  flip?: boolean;
}) {
  const uid = useId();
  const ledId = `ledGlow-${uid}`;

  return (
    <svg
      viewBox="0 0 72 56"
      className={className}
      style={{
        ...style,
        transform: `${style?.transform ?? ""} ${flip ? "scaleX(-1)" : ""}`.trim(),
      }}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={ledId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="65%" stopColor="#67e8f9" />
          <stop offset="100%" stopColor="#0891b2" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g transform="rotate(26 36 28)">
        <rect
          x="10"
          y="10"
          width="52"
          height="32"
          rx="5"
          fill="#0c1528"
          stroke="#67e8f9"
          strokeOpacity="0.7"
          strokeWidth="1.5"
        />
        {[0, 1, 2, 3].map((col) =>
          [0, 1, 2].map((row) => (
            <circle
              key={`${col}-${row}`}
              cx={19 + col * 11.3}
              cy={17.5 + row * 8.5}
              r="3.2"
              fill={`url(#${ledId})`}
            />
          ))
        )}
      </g>
    </svg>
  );
}

function OverheadMovingHeadRig({ accentRgb, energized }: { accentRgb: string; energized: boolean }) {
  const uid = useId();
  const centerGlowId = `mhCenter-${uid}`;
  const sideGlowId = `mhSide-${uid}`;

  return (
    <svg
      viewBox="0 0 280 34"
      className="pointer-events-none absolute left-1/2 top-[9.4%] z-30 h-[2.5cqw] w-[21cqw] -translate-x-1/2 drop-shadow-[0_2px_10px_rgba(246,206,108,0.45)]"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={centerGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="45%" stopColor="#fde68a" />
          <stop offset="100%" stopColor="#c99031" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={sideGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="50%" stopColor={`rgb(${accentRgb})`} />
          <stop offset="100%" stopColor={`rgba(${accentRgb}, 0)`} />
        </radialGradient>
      </defs>
      {/* 3D Dark Violet & Brass Truss Bar */}
      <rect
        x="18"
        y="4"
        width="244"
        height="7"
        rx="3.5"
        fill="#1e1535"
        stroke="#c99031"
        strokeOpacity="0.7"
        strokeWidth="1.2"
      />
      {/* Left Moving Head Pod */}
      <g transform="translate(56, 11)">
        <rect x="-12" y="0" width="24" height="10" rx="3" fill="#171029" stroke="#f6ce6c" strokeWidth="1" />
        <ellipse cx="0" cy="14" rx="13" ry="8" fill={energized ? `url(#${sideGlowId})` : `url(#${centerGlowId})`} />
      </g>
      {/* Center Primary Moving Head */}
      <g transform="translate(140, 10)">
        <rect x="-15" y="0" width="30" height="11" rx="3.5" fill="#23163b" stroke="#fde68a" strokeWidth="1.2" />
        <ellipse cx="0" cy="15" rx="16" ry="9" fill={`url(#${centerGlowId})`} />
      </g>
      {/* Right Moving Head Pod */}
      <g transform="translate(224, 11)">
        <rect x="-12" y="0" width="24" height="10" rx="3" fill="#171029" stroke="#f6ce6c" strokeWidth="1" />
        <ellipse cx="0" cy="14" rx="13" ry="8" fill={energized ? `url(#${sideGlowId})` : `url(#${centerGlowId})`} />
      </g>
    </svg>
  );
}

/**
 * Adaptive Hybrid Stage Lighting (Option C) + Mode 2 Real-Time 3D Moving-Head Bid Lock (zero snowfall):
 * - Keeps Twin Brass Theatre Spotlights + Stadium Floodlight Rigs enabled
 * - Adds 3D top-to-down overhead moving-head beams that sweep in 3D space and snap dead-center on every live +100 bid
 * - Projects a 3D perspective stage floor ring & expanding ripple beneath the player arch
 */
export function ProsceniumSpotlights({
  hasPlayer,
  energized,
  bidAmount,
  playerId,
  accentColor,
}: SpotlightProps) {
  const beamIntensity = hasPlayer ? (energized ? 1 : 0.88) : 0.45;
  const accentRgb = resolveAccentRgb(accentColor);
  const { surgeKey, surging } = useBidSurge(playerId, bidAmount);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Option C Overhead Warm Theatre Cones */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          opacity: beamIntensity,
          background: [
            "conic-gradient(from 134deg at 34.8% 12%, rgba(255,244,206,0) 0deg, rgba(255,238,185,0.34) 11deg, rgba(255,222,140,0.22) 20deg, rgba(255,244,206,0) 32deg, transparent 360deg)",
            "conic-gradient(from 194deg at 65.2% 12%, rgba(255,244,206,0) 0deg, rgba(255,222,140,0.22) 12deg, rgba(255,238,185,0.34) 21deg, rgba(255,244,206,0) 32deg, transparent 360deg)",
          ].join(", "),
          maskImage: "linear-gradient(180deg, rgba(0,0,0,1) 10%, rgba(0,0,0,0.65) 55%, rgba(0,0,0,0) 80%)",
        }}
      />

      {/* Luminous Halo Ring behind the player arch */}
      <div
        className="absolute left-1/2 top-[43%] h-[42%] w-[28%] -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl transition-all duration-500"
        style={{
          opacity: hasPlayer ? (surging ? 1 : energized ? 0.92 : 0.68) : 0.3,
          background: energized
            ? `radial-gradient(circle, rgba(255,248,215,0.48) 0%, rgba(${accentRgb},0.34) 48%, rgba(0,0,0,0) 76%)`
            : "radial-gradient(circle, rgba(246,206,108,0.44) 0%, rgba(212,164,74,0.18) 52%, rgba(0,0,0,0) 76%)",
        }}
      />

      {/* Mode 2 Dual 3D Moving-Head Top-to-Down Stage Depth Beams (Behind Arch) */}
      {hasPlayer && (
        <div className="absolute inset-0" style={{ mixBlendMode: "screen" }}>
          <div
            className={`absolute inset-0 ${
              energized || surging ? "moving-head-locked opacity-95" : "moving-head-left"
            }`}
            style={{
              background: `conic-gradient(from 154deg at 43.5% 11%, rgba(255,248,225,0) 0deg, rgba(255,244,205,0.34) 10deg, rgba(${accentRgb},0.28) 18deg, rgba(255,248,225,0) 29deg, transparent 360deg)`,
              maskImage: "linear-gradient(180deg, rgba(0,0,0,1) 8%, rgba(0,0,0,0.75) 55%, rgba(0,0,0,0) 82%)",
            }}
          />
          <div
            className={`absolute inset-0 ${
              energized || surging ? "moving-head-locked opacity-95" : "moving-head-right"
            }`}
            style={{
              background: `conic-gradient(from 177deg at 56.5% 11%, rgba(255,248,225,0) 0deg, rgba(${accentRgb},0.28) 11deg, rgba(255,244,205,0.34) 19deg, rgba(255,248,225,0) 29deg, transparent 360deg)`,
              maskImage: "linear-gradient(180deg, rgba(0,0,0,1) 8%, rgba(0,0,0,0.75) 55%, rgba(0,0,0,0) 82%)",
            }}
          />
        </div>
      )}

      {/* Adaptive Option B: Stadium Cross-Beams when LIVE with an active highest bidder */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${energized ? "spotlight-beam-live opacity-100" : "opacity-0"}`}
        style={{
          background: [
            `conic-gradient(from 126deg at 30.8% 15%, rgba(${accentRgb},0) 0deg, rgba(${accentRgb},0.28) 12deg, rgba(${accentRgb},0.18) 21deg, rgba(${accentRgb},0) 33deg, transparent 360deg)`,
            `conic-gradient(from 201deg at 69.2% 15%, rgba(${accentRgb},0) 0deg, rgba(${accentRgb},0.18) 12deg, rgba(${accentRgb},0.28) 21deg, rgba(${accentRgb},0) 33deg, transparent 360deg)`,
          ].join(", "),
          maskImage: "linear-gradient(180deg, rgba(0,0,0,1) 12%, rgba(0,0,0,0.55) 60%, rgba(0,0,0,0) 82%)",
        }}
      />

      {/* 3D Perspective Stage Floor Halo Disc beneath the Player Arch */}
      <div
        className="absolute left-1/2 top-[72%] h-[9%] w-[32%] rounded-full transition-all duration-500"
        style={{
          transform: "translateX(-50%) perspective(520px) rotateX(70deg)",
          opacity: hasPlayer ? (surging ? 1 : energized ? 0.92 : 0.72) : 0.35,
          border: energized
            ? `2px solid rgba(${accentRgb}, 0.78)`
            : "2px solid rgba(246, 206, 108, 0.58)",
          background: energized
            ? `radial-gradient(ellipse, rgba(255,248,225,0.44) 0%, rgba(${accentRgb},0.34) 48%, rgba(0,0,0,0) 76%)`
            : "radial-gradient(ellipse, rgba(246,206,108,0.42) 0%, rgba(201,144,49,0.16) 54%, rgba(0,0,0,0) 78%)",
          boxShadow: energized
            ? `0 0 28px rgba(${accentRgb}, 0.45), inset 0 0 18px rgba(255,248,220,0.35)`
            : "0 0 22px rgba(246,206,108,0.32)",
        }}
      />

      {/* Real-Time Expanding 3D Stage Floor Shockwave Ripple on every +100 bid / player drop */}
      {surgeKey > 0 && hasPlayer && (
        <div
          key={`floor-ripple-${surgeKey}`}
          className="floor-ripple-3d pointer-events-none absolute left-1/2 top-[72%] h-[9%] w-[32%] rounded-full"
          style={{
            border: `2.5px solid rgba(${accentRgb}, 0.9)`,
            boxShadow: `0 0 24px rgba(${accentRgb}, 0.65)`,
          }}
        />
      )}

      {/* Overhead 3D Center Moving-Head Truss */}
      <OverheadMovingHeadRig accentRgb={accentRgb} energized={energized || surging} />

      {/* Option C Brass Theatre Spotlight Hardware Cans above arch shoulders */}
      <BrassTheatreFixture
        className="absolute z-30 h-[5.2cqw] w-[5.2cqw] -translate-x-1/2 drop-shadow-[0_0_12px_rgba(246,206,108,0.65)]"
        style={{ left: "34.8%", top: "11.5%" }}
      />
      <BrassTheatreFixture
        flip
        className="absolute z-30 h-[5.2cqw] w-[5.2cqw] -translate-x-1/2 drop-shadow-[0_0_12px_rgba(246,206,108,0.65)]"
        style={{ left: "65.2%", top: "11.5%" }}
      />

      {/* Option C Adaptive Stadium LED Floodlight Rigs */}
      <StadiumFloodRig
        className={`absolute z-30 h-[4.4cqw] w-[5.4cqw] -translate-x-1/2 drop-shadow-[0_0_14px_rgba(34,211,238,0.75)] transition-opacity duration-500 ${
          energized ? "opacity-95" : "opacity-0"
        }`}
        style={{ left: "30.8%", top: "14.2%" }}
      />
      <StadiumFloodRig
        flip
        className={`absolute z-30 h-[4.4cqw] w-[5.4cqw] -translate-x-1/2 drop-shadow-[0_0_14px_rgba(34,211,238,0.75)] transition-opacity duration-500 ${
          energized ? "opacity-95" : "opacity-0"
        }`}
        style={{ left: "69.2%", top: "14.2%" }}
      />
    </div>
  );
}

/**
 * Foreground 3D Moving-Head Top-to-Down Light Cone Overlay placed DIRECTLY IN FRONT of the player's
 * portrait (`mix-blend-mode: screen`) with zero snowfall dots — sweeps overhead rays in 3D space
 * and snaps dead-center onto the player in real time whenever a bid lands or player appears.
 */
export function PortraitLightFallOverlay({
  hasPlayer,
  energized,
  bidAmount,
  playerId,
  accentColor,
  compact = false,
}: SpotlightProps & { compact?: boolean }) {
  const accentRgb = resolveAccentRgb(accentColor);
  const { surgeKey, surging } = useBidSurge(playerId, bidAmount);

  if (!hasPlayer && compact) return null;

  const locked = energized || surging;
  const baseOpacity = hasPlayer ? (locked ? 0.98 : 0.84) : 0.44;

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{ mixBlendMode: "screen" }}
      aria-hidden="true"
    >
      {/* Top 3D Lamp Hood Glow */}
      <div
        className="pointer-events-none absolute left-1/2 top-0 h-5 w-3/4 -translate-x-1/2 rounded-b-full blur-[5px] transition-opacity duration-300"
        style={{
          opacity: hasPlayer ? (locked ? 0.95 : 0.72) : 0.35,
          background: locked
            ? `radial-gradient(ellipse at 50% 0%, rgba(255,255,255,0.92) 0%, rgba(${accentRgb},0.65) 55%, rgba(0,0,0,0) 100%)`
            : "radial-gradient(ellipse at 50% 0%, rgba(255,250,232,0.85) 0%, rgba(246,206,108,0.5) 55%, rgba(0,0,0,0) 100%)",
        }}
      />

      {/* Left Moving-Head 3D Top-to-Down Beam (Sweeps gently until LIVE bid locks it center) */}
      <div
        className={`absolute -inset-x-[18%] -top-[10%] bottom-0 transition-opacity duration-300 ${
          hasPlayer && !locked ? "moving-head-left" : "moving-head-locked"
        }`}
        style={{
          opacity: baseOpacity,
          background: `conic-gradient(from 148deg at 24% 0%, rgba(255,248,225,0) 0deg, rgba(255,244,205,0.46) 11deg, rgba(246,206,108,0.24) 22deg, rgba(255,248,225,0) 35deg, transparent 360deg)`,
        }}
      />

      {/* Right Moving-Head 3D Top-to-Down Beam (Sweeps gently until LIVE bid locks it center) */}
      <div
        className={`absolute -inset-x-[18%] -top-[10%] bottom-0 transition-opacity duration-300 ${
          hasPlayer && !locked ? "moving-head-right" : "moving-head-locked"
        }`}
        style={{
          opacity: baseOpacity,
          background: `conic-gradient(from 177deg at 76% 0%, rgba(255,248,225,0) 0deg, rgba(246,206,108,0.24) 12deg, rgba(255,244,205,0.46) 23deg, rgba(255,248,225,0) 35deg, transparent 360deg)`,
        }}
      />

      {/* Dead-Center Top-to-Down Key Light Cone + Team Accent Rim Fill */}
      <div
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: locked ? 1 : hasPlayer ? 0.65 : 0.3,
          background: [
            `conic-gradient(from 164deg at 50% -2%, rgba(255,250,235,0) 0deg, rgba(${accentRgb},0.28) 9deg, rgba(255,250,235,0.46) 16deg, rgba(${accentRgb},0.28) 23deg, rgba(255,250,235,0) 32deg, transparent 360deg)`,
            `radial-gradient(ellipse 68% 52% at 50% 22%, rgba(255,248,225,0.28) 0%, rgba(${accentRgb},0.12) 55%, rgba(0,0,0,0) 86%)`,
          ].join(", "),
        }}
      />

      {/* Real-Time Top-to-Down Lock-On Surge Flash on every +100 bid / player drop (zero dots!) */}
      {surgeKey > 0 && hasPlayer && (
        <div
          key={`portrait-surge-${surgeKey}`}
          className="moving-head-bid-surge pointer-events-none absolute -inset-x-[10%] -top-[6%] bottom-0"
          style={{
            background: [
              `conic-gradient(from 165deg at 50% -2%, rgba(255,255,255,0) 0deg, rgba(${accentRgb},0.5) 10deg, rgba(255,252,240,0.72) 15deg, rgba(${accentRgb},0.5) 20deg, rgba(255,255,255,0) 30deg, transparent 360deg)`,
              `linear-gradient(180deg, rgba(${accentRgb},0.35) 0%, rgba(255,248,225,0.18) 52%, rgba(0,0,0,0) 100%)`,
            ].join(", "),
          }}
        />
      )}
    </div>
  );
}

/**
 * Framed player portrait box with built-in 3D Moving-Head Bid Lock lights for compact cards
 * (Mobile Proscenium, Team Bidder Console, Admin Live Desk).
 */
export function SpotlightPortraitFrame({
  src,
  alt,
  hasPlayer,
  energized,
  bidAmount,
  playerId,
  accentColor,
  sizeClass = "h-36 w-36",
  children,
}: SpotlightProps & {
  src?: string;
  alt?: string;
  sizeClass?: string;
  children?: React.ReactNode;
}) {
  const accentRgb = resolveAccentRgb(accentColor);
  const { surging } = useBidSurge(playerId, bidAmount);
  const lit = energized || surging;

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-2xl border-2 bg-[#090713] transition-all duration-300 ${sizeClass}`}
      style={{
        borderColor: lit ? accentColor || "#67e8f9" : "#f6ce6c",
        boxShadow: lit
          ? `0 0 34px rgba(${accentRgb}, 0.5), 0 0 18px rgba(246, 206, 108, 0.35)`
          : "0 0 24px rgba(246, 206, 108, 0.28)",
      }}
    >
      {/* Overhead 3D Truss Pod + Rim Light Glow Bar */}
      {hasPlayer && (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-7"
          style={{
            background: lit
              ? `linear-gradient(180deg, rgba(${accentRgb},0.52) 0%, rgba(255,248,225,0.24) 45%, rgba(0,0,0,0) 100%)`
              : "linear-gradient(180deg, rgba(255,244,205,0.45) 0%, rgba(0,0,0,0) 100%)",
          }}
          aria-hidden="true"
        />
      )}

      {src ? (
        <img src={src} alt={alt || "Active player"} className="h-full w-full object-cover object-top" />
      ) : (
        children
      )}

      <PortraitLightFallOverlay
        hasPlayer={hasPlayer}
        energized={energized}
        bidAmount={bidAmount}
        playerId={playerId}
        accentColor={accentColor}
        compact
      />

      {/* Subtle 3D bottom stage floor reflection rim inside portrait box */}
      {hasPlayer && (
        <div
          className="pointer-events-none absolute inset-x-3 bottom-0 z-10 h-3 rounded-t-full blur-[4px] transition-opacity duration-300"
          style={{
            opacity: lit ? 0.9 : 0.5,
            background: lit
              ? `radial-gradient(ellipse at 50% 100%, rgba(${accentRgb},0.7), rgba(246,206,108,0.25) 60%, transparent 100%)`
              : "radial-gradient(ellipse at 50% 100%, rgba(246,206,108,0.55), transparent 100%)",
          }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
