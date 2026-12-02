import { notFound } from "next/navigation";
import { BidderPortal } from "@/components/BidderPortal";
import { BUILDING_CONFIGS } from "@/lib/bidding-engine";

export default async function BuildingBidderPage(context: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await context.params;
  const exists = BUILDING_CONFIGS.some((b) => b.slug === slug);
  if (!exists) {
    notFound();
  }
  return <BidderPortal lockedTeamSlug={slug} />;
}
