import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, verifyAuthCookie } from "@/lib/auth-config";
import { getSnapshot } from "@/lib/db-adapter";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const requestedScope = url.searchParams.get("scope") === "admin" ? "admin" : "public";
    const clientSig = url.searchParams.get("sig") || undefined;

    const cookieStore = await cookies();
    const user = verifyAuthCookie(cookieStore.get(AUTH_COOKIE_NAME)?.value);

    const effectiveScope: "public" | "admin" =
      requestedScope === "admin" && user?.role === "admin" ? "admin" : "public";

    const snapshot = await getSnapshot(effectiveScope, clientSig);
    return NextResponse.json(snapshot, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load auction state" },
      { status: 500 }
    );
  }
}
