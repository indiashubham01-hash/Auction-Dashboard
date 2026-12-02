import { NextResponse } from "next/server";
import { getAdminCredentials, getBuildingCredentialsList } from "@/lib/auth-config";

export const dynamic = "force-dynamic";

export async function GET() {
  if (process.env.HIDE_DEMO_CREDENTIALS === "true") {
    return NextResponse.json({ enabled: false, admin: null, buildings: [] });
  }
  const admin = getAdminCredentials();
  const buildings = getBuildingCredentialsList();
  return NextResponse.json({
    enabled: true,
    admin: { username: admin.username, password: admin.password },
    buildings: buildings.map((b) => ({
      teamId: b.teamId,
      teamName: b.teamName,
      username: b.username,
      password: b.password,
      crestUrl: b.crestUrl,
    })),
  });
}
