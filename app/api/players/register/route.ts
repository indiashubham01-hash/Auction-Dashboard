import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, verifyAuthCookie } from "@/lib/auth-config";
import { EphemeralStorageError, registerPlayer } from "@/lib/db-adapter";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const cookieStore = await cookies();
    const user = verifyAuthCookie(cookieStore.get(AUTH_COOKIE_NAME)?.value);
    const isAdmin = user?.role === "admin";

    const player = await registerPlayer(
      {
        full_name: String(body.full_name || ""),
        photo_data_url: String(body.photo_data_url || ""),
        role: body.role,
        batting_style: body.batting_style,
        bowling_style: body.bowling_style,
        building: body.building,
        room_number: String(body.room_number || ""),
        phone_number: String(body.phone_number || ""),
        bio: body.bio ? String(body.bio) : "",
      },
      {
        autoApprove: isAdmin && Boolean(body.autoApprove),
        bypassClosedGate: isAdmin,
      }
    );

    const safePlayer = isAdmin
      ? player
      : { ...player, room_number: undefined, phone_number: undefined };

    return NextResponse.json({ player: safePlayer }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Registration failed.";
    const status =
      err instanceof EphemeralStorageError
        ? 503
        : message.includes("Duplicate") || message.includes("already registered")
        ? 409
        : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
