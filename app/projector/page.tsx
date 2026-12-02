"use client";

import { ProsceniumStage } from "@/components/ProsceniumStage";
import { SoldCelebrationModal } from "@/components/SoldCelebrationModal";
import { AuctionProvider, useAuction } from "@/lib/auction-store";

function ProjectorInner() {
  const { snapshot, connected } = useAuction();
  return (
    <main className="flex min-h-screen w-full flex-col justify-center bg-[#0b0918] text-[#f6f1e2]">
      <ProsceniumStage snapshot={snapshot} connected={connected} mode="projector" />
      <SoldCelebrationModal banner={snapshot?.session?.last_sold_banner ?? null} />
    </main>
  );
}

export default function ProjectorPage() {
  return (
    <AuctionProvider scope="public">
      <ProjectorInner />
    </AuctionProvider>
  );
}
