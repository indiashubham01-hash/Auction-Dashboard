"use client";

import React, { useId } from "react";

interface SpotlightProps {
  /** True when a player is currently under the hammer / displayed in the spot */
  hasPlayer: boolean;
  /** True when Option B stadium cyan+gold cross-beams kick in (e.g. LIVE with leading bid) */
  energized: boolean;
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
      {/* Overhead mount bracket */}
      <rect x="13" y="2" width="12" height="6" rx="2" fill="#926620" />
      <path d="M19 8 L23 20" stroke="#c99031" strokeWidth="3.5" strokeLinecap="round" />
      {/* Angled brass can */}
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

/**
 * Adaptive Hybrid Stage Lighting (Option C):
 * - Warm Twin Brass Theatre Spotlights always frame and softly bathe the stage & arch
 * - When LIVE with a leading bid (`energized`), IPL-style Stadium Floodlights & cyan cross-beams fade in
 */
export function ProsceniumSpotlights({ hasPlayer, energized }: SpotlightProps) {
  const beamIntensity = hasPlayer ? (energized ? 1 : 0.85) : 0.45;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Overhead Warm Theatre Cones falling across the stage & proscenium */}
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
        className="absolute left-1/2 top-[43%] h-[42%] w-[26%] -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl transition-all duration-500"
        style={{
          opacity: hasPlayer ? (energized ? 0.9 : 0.65) : 0.3,
          background: energized
            ? "radial-gradient(circle, rgba(255,244,204,0.45) 0%, rgba(103,232,249,0.28) 46%, rgba(0,0,0,0) 74%)"
            : "radial-gradient(circle, rgba(246,206,108,0.42) 0%, rgba(212,164,74,0.16) 52%, rgba(0,0,0,0) 76%)",
        }}
      />

      {/* Adaptive Option B: Stadium Cyan Cross-Beams when LIVE with an active highest bidder */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${energized ? "spotlight-beam-live opacity-100" : "opacity-0"}`}
        style={{
          background: [
            "conic-gradient(from 126deg at 30.8% 15%, rgba(103,232,249,0) 0deg, rgba(103,232,249,0.28) 12deg, rgba(34,211,238,0.18) 21deg, rgba(103,232,249,0) 33deg, transparent 360deg)",
            "conic-gradient(from 201deg at 69.2% 15%, rgba(103,232,249,0) 0deg, rgba(34,211,238,0.18) 12deg, rgba(103,232,249,0.28) 21deg, rgba(103,232,249,0) 33deg, transparent 360deg)",
          ].join(", "),
          maskImage: "linear-gradient(180deg, rgba(0,0,0,1) 12%, rgba(0,0,0,0.55) 60%, rgba(0,0,0,0) 82%)",
        }}
      />

      {/* Stage Floor Pillar Gleam */}
      <div
        className="absolute left-1/2 top-[76%] h-[7%] w-[42%] -translate-x-1/2 rounded-full blur-xl transition-opacity duration-500"
        style={{
          opacity: hasPlayer ? (energized ? 0.95 : 0.72) : 0.38,
          background: energized
            ? "radial-gradient(ellipse, rgba(103,232,249,0.34) 0%, rgba(246,206,108,0.36) 45%, rgba(0,0,0,0) 75%)"
            : "radial-gradient(ellipse, rgba(246,206,108,0.4) 0%, rgba(201,144,49,0.16) 50%, rgba(0,0,0,0) 75%)",
        }}
      />

      {/* Brass Theatre Spotlight Hardware Cans above arch shoulders */}
      <BrassTheatreFixture
        className="absolute z-30 h-[5.2cqw] w-[5.2cqw] -translate-x-1/2 drop-shadow-[0_0_12px_rgba(246,206,108,0.65)]"
        style={{ left: "34.8%", top: "11.5%" }}
      />
      <BrassTheatreFixture
        flip
        className="absolute z-30 h-[5.2cqw] w-[5.2cqw] -translate-x-1/2 drop-shadow-[0_0_12px_rgba(246,206,108,0.65)]"
        style={{ left: "65.2%", top: "11.5%" }}
      />

      {/* Adaptive Stadium LED Floodlight Rigs (smoothly illuminate when energized) */}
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
 * Foreground falling-light beam layer placed DIRECTLY ON TOP of the player's portrait image
 * (`mix-blend-mode: screen`) so twin warm stage rays & adaptive cyan bid cross-rays fall visibly
 * onto the player's shoulders, face, and backdrop.
 */
export function PortraitLightFallOverlay({
  hasPlayer,
  energized,
  compact = false,
}: SpotlightProps & { compact?: boolean }) {
  if (!hasPlayer && compact) return null;

  const goldOpacity = hasPlayer ? (energized ? 0.92 : 0.78) : 0.42;

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{ mixBlendMode: "screen" }}
      aria-hidden="true"
    >
      {/* Twin diagonal gold-ivory rays pouring down onto player */}
      <div
        className="absolute -inset-x-[15%] -top-[18%] bottom-0 transition-opacity duration-500"
        style={{
          opacity: goldOpacity,
          background: [
            "conic-gradient(from 144deg at 20% 0%, rgba(255,248,225,0) 0deg, rgba(255,244,205,0.44) 11deg, rgba(246,206,108,0.22) 22deg, rgba(255,248,225,0) 34deg, transparent 360deg)",
            "conic-gradient(from 182deg at 80% 0%, rgba(255,248,225,0) 0deg, rgba(246,206,108,0.22) 12deg, rgba(255,244,205,0.44) 23deg, rgba(255,248,225,0) 34deg, transparent 360deg)",
            "radial-gradient(ellipse 68% 54% at 50% 24%, rgba(255,248,225,0.28) 0%, rgba(246,206,108,0.08) 56%, rgba(0,0,0,0) 85%)",
          ].join(", "),
        }}
      />

      {/* Adaptive cyan stadium cross-fill & subtle floating dust shimmer when LIVE & Leading */}
      <div
        className={`absolute -inset-x-[12%] -top-[12%] bottom-0 transition-opacity duration-500 ${
          energized ? "opacity-100" : "opacity-0"
        }`}
        style={{
          background: [
            "conic-gradient(from 138deg at 8% 0%, rgba(103,232,249,0) 0deg, rgba(103,232,249,0.28) 12deg, rgba(34,211,238,0.12) 22deg, rgba(103,232,249,0) 32deg, transparent 360deg)",
            "conic-gradient(from 190deg at 92% 0%, rgba(103,232,249,0) 0deg, rgba(34,211,238,0.12) 10deg, rgba(103,232,249,0.28) 20deg, rgba(103,232,249,0) 32deg, transparent 360deg)",
          ].join(", "),
        }}
      />

      {/* Subtle warm top rim light & stage dust motes */}
      <div
        className={`spotlight-motes-live absolute inset-0 transition-opacity duration-500 ${
          hasPlayer ? (energized ? "opacity-90" : "opacity-55") : "opacity-25"
        }`}
        style={{
          backgroundImage: [
            "radial-gradient(circle at 34% 26%, rgba(255,250,232,0.55) 0, rgba(255,250,232,0.55) 1px, transparent 2px)",
            "radial-gradient(circle at 64% 34%, rgba(255,244,200,0.45) 0, rgba(255,244,200,0.45) 1.2px, transparent 2.4px)",
            "radial-gradient(circle at 48% 18%, rgba(255,255,255,0.5) 0, rgba(255,255,255,0.5) 1px, transparent 2px)",
            "radial-gradient(circle at 28% 52%, rgba(165,243,252,0.45) 0, rgba(165,243,252,0.45) 1px, transparent 2.2px)",
            "radial-gradient(circle at 72% 48%, rgba(165,243,252,0.45) 0, rgba(165,243,252,0.45) 1px, transparent 2.2px)",
          ].join(", "),
        }}
      />
    </div>
  );
}

/**
 * Framed player portrait box with built-in adaptive stage spotlights for compact cards
 * (Mobile Proscenium, Team Bidder Console, Admin Live Desk).
 */
export function SpotlightPortraitFrame({
  src,
  alt,
  hasPlayer,
  energized,
  sizeClass = "h-36 w-36",
  children,
}: {
  src?: string;
  alt?: string;
  hasPlayer: boolean;
  energized: boolean;
  sizeClass?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-2xl border-2 bg-[#090713] transition-all duration-500 ${sizeClass} ${
        energized
          ? "border-[#67e8f9] shadow-[0_0_32px_rgba(34,211,238,0.42),0_0_20px_rgba(246,206,108,0.3)]"
          : "border-[#f6ce6c] shadow-[0_0_24px_rgba(246,206,108,0.28)]"
      }`}
    >
      {/* Subtle overhead light source glow bar */}
      {hasPlayer && (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-6"
          style={{
            background: energized
              ? "linear-gradient(180deg, rgba(165,243,252,0.45) 0%, rgba(246,206,108,0.2) 55%, rgba(0,0,0,0) 100%)"
              : "linear-gradient(180deg, rgba(255,244,205,0.42) 0%, rgba(0,0,0,0) 100%)",
          }}
          aria-hidden="true"
        />
      )}

      {src ? (
        <img src={src} alt={alt || "Active player"} className="h-full w-full object-cover object-top" />
      ) : (
        children
      )}

      <PortraitLightFallOverlay hasPlayer={hasPlayer} energized={energized} compact />
    </div>
  );
}
