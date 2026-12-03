"use client";

import { Award, Gavel, Sparkles, X } from "lucide-react";
import { PortraitLightFallOverlay } from "@/components/StageSpotlights";
import type { SoldCelebrationBanner } from "@/lib/auction-types";
import { formatLotNumber, formatPoints, formatRoleLabel } from "@/lib/bidding-engine";

export function SoldCelebrationModal({
  banner,
  onDismiss,
}: {
  banner: SoldCelebrationBanner | null;
  onDismiss?: () => void;
}) {
  if (!banner) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060410]/80 p-4 backdrop-blur-sm animate-[fadeIn_0.25s_ease-out]"
      role="dialog"
      aria-modal="true"
      aria-label="Player Sold Confirmation"
    >
      <div className="relative w-full max-w-xl overflow-hidden rounded-2xl border-2 border-[#f6ce6c] bg-gradient-to-b from-[#6b1523] via-[#4a0b17] to-[#140a21] p-6 text-center shadow-[0_0_70px_rgba(246,206,108,0.45)] sm:p-8">
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="absolute right-4 top-4 rounded-lg border border-[#f6ce6c]/40 bg-[#1a0d22]/80 p-1.5 text-[#f6f1e2] hover:border-[#f6ce6c]"
            aria-label="Dismiss Sold Banner"
          >
            <X className="h-5 w-5" />
          </button>
        )}

        <div className="mx-auto mb-3 inline-flex items-center gap-2 rounded-full border border-[#f6ce6c]/70 bg-[#170b1f]/80 px-4 py-1 text-sm font-bold uppercase tracking-[0.2em] text-[#f6ce6c]">
          <Sparkles className="h-4 w-4" />
          Hammer Down · Official Sale
          <Sparkles className="h-4 w-4" />
        </div>

        <h2
          className="m-0 text-5xl font-extrabold uppercase tracking-[0.06em] text-[#f6ce6c] sm:text-6xl"
          style={{
            fontFamily: "'Barlow Condensed', sans-serif",
            textShadow: "0 4px 20px rgba(0,0,0,0.8)",
          }}
        >
          SOLD!
        </h2>

        <div className="mt-5 flex flex-col items-center gap-4 sm:flex-row sm:justify-center sm:text-left">
          <div className="relative h-32 w-32 shrink-0 overflow-hidden rounded-full border-[3px] border-[#f6ce6c] bg-[#0b0918] shadow-[0_0_24px_rgba(246,206,108,0.4)]">
            <img
              src={banner.player_photo_url}
              alt={banner.player_name}
              className="h-full w-full object-cover"
            />
            <PortraitLightFallOverlay
              hasPlayer
              energized
              playerId={banner.player_id}
              bidAmount={banner.final_price}
              compact
            />
          </div>

          <div className="space-y-1.5">
            <p className="m-0 text-xs font-semibold uppercase tracking-[0.14em] text-[#f5c5a1]">
              {formatLotNumber(banner.lot_number)} · {formatRoleLabel(banner.player_role)}
            </p>
            <h3
              className="m-0 text-3xl font-bold uppercase tracking-[0.02em] text-[#fff6e5]"
              style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
            >
              {banner.player_name}
            </h3>

            <div className="mt-2 inline-flex items-center gap-2.5 rounded-lg border border-[#67e8f9]/70 bg-[#0b2a38] px-3.5 py-2 shadow-[0_0_18px_rgba(34,211,238,0.3)]">
              <img
                src={banner.team_crest_url}
                alt={banner.team_name}
                className="h-7 w-7 object-contain"
              />
              <span
                className="text-lg font-bold uppercase tracking-[0.03em] text-[#a5f3fc]"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                Acquired by {banner.team_name}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-center gap-3 rounded-xl border border-[#f6ce6c]/55 bg-[#0e0819]/85 px-5 py-3.5">
          <Gavel className="h-6 w-6 text-[#f6ce6c]" />
          <span className="text-sm font-semibold uppercase tracking-[0.12em] text-[#cab6a6]">
            Final Hammer Price
          </span>
          <span
            className="tabular-nums text-3xl font-extrabold text-[#f7dbb3]"
            style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
          >
            {formatPoints(banner.final_price)} PTS
          </span>
          <Award className="h-6 w-6 text-[#f6ce6c]" />
        </div>
      </div>
    </div>
  );
}
