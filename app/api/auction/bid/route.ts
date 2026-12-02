import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, verifyAuthCookie } from "@/lib/auth-config";
import { EphemeralStorageError, placeBid } from "@/lib/db-adapter";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const user = verifyAuthCookie(cookieStore.get(AUTH_COOKIE_NAME)?.value);
  if (!user) {
    return NextResponse.json({ error: "Building or Admin login required to bid." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const requestedTeamId = String(body?.teamId || "");

    const targetTeamId =
      user.role === "admin" ? requestedTeamId : user.teamId || "";

    if (!targetTeamId) {
      return NextResponse.json({ error: "Target participating building is required." }, { status: 400 });
    }
    if (user.role === "bidder" && requestedTeamId && requestedTeamId !== user.teamId) {
      return NextResponse.json(
        { error: "Building dashboard can only place bids for its own building." },
        { status: 403 }
      );
    }

    const result = await placeBid(targetTeamId);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Bid rejected." },
      { status: err instanceof EphemeralStorageError ? 503 : 409 }
    );
  }
}
