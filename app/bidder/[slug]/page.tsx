import { notFound } from "next/navigation";
import { BidderPortal } from "@/components/BidderPortal";
import { findBuildingConfig } from "@/lib/bidding-engine";

export default async function BuildingBidderPage(context: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await context.params;
  const config = findBuildingConfig(slug);
  if (!config) {
    notFound();
  }
  return <BidderPortal lockedTeamSlug={config.slug} />;
}
