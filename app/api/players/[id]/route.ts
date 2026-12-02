import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, verifyAuthCookie } from "@/lib/auth-config";
import { adminUpdatePlayer, deletePlayer, EphemeralStorageError } from "@/lib/db-adapter";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const cookieStore = await cookies();
  const user = verifyAuthCookie(cookieStore.get(AUTH_COOKIE_NAME)?.value);
  if (user?.role !== "admin") {
    return NextResponse.json({ error: "Admin authentication required." }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const player = await adminUpdatePlayer(id, body);
    return NextResponse.json({ player });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Update failed." },
      { status: err instanceof EphemeralStorageError ? 503 : 400 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const cookieStore = await cookies();
  const user = verifyAuthCookie(cookieStore.get(AUTH_COOKIE_NAME)?.value);
  if (user?.role !== "admin") {
    return NextResponse.json({ error: "Admin authentication required." }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const deleted = await deletePlayer(id);
    return NextResponse.json({ ok: true, ...deleted });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Delete failed." },
      { status: err instanceof EphemeralStorageError ? 503 : 400 }
    );
  }
}
