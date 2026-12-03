import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, verifyAuthCookie } from "@/lib/auth-config";
import type { PortableAuctionBackup } from "@/lib/auction-types";
import {
  EphemeralStorageError,
  exportFullBackup,
  importFullBackup,
  offloadPhotosToBlob,
  recoverFromLegacyPostgres,
} from "@/lib/db-adapter";

export const dynamic = "force-dynamic";

export async function GET() {
  const cookieStore = await cookies();
  const user = verifyAuthCookie(cookieStore.get(AUTH_COOKIE_NAME)?.value);
  if (user?.role !== "admin") {
    return NextResponse.json({ error: "Admin authentication required." }, { status: 403 });
  }

  try {
    const backup = await exportFullBackup();
    return new NextResponse(JSON.stringify(backup, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="mlv-auction-backup-${new Date()
          .toISOString()
          .slice(0, 10)}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to export backup." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const user = verifyAuthCookie(cookieStore.get(AUTH_COOKIE_NAME)?.value);
  if (user?.role !== "admin") {
    return NextResponse.json({ error: "Admin authentication required." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const action = String(body?.action || "");

    if (action === "offload_photos") {
      const res = await offloadPhotosToBlob();
      return NextResponse.json({ ok: true, ...res });
    }

    if (action === "recover_legacy") {
      const sourceUrl = body?.sourceUrl ? String(body.sourceUrl) : undefined;
      const res = await recoverFromLegacyPostgres(sourceUrl);
      return NextResponse.json({ ok: true, ...res });
    }

    if (action === "restore_backup") {
      const backup = body?.backup as PortableAuctionBackup;
      const res = await importFullBackup(backup);
      return NextResponse.json({ ok: true, ...res });
    }

    return NextResponse.json({ error: "Unknown migration action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Migration failed." },
      { status: err instanceof EphemeralStorageError ? 503 : 400 }
    );
  }
}
