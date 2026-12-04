import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  getAdminCredentials,
  getBuildingCredentialsList,
  signAuthCookie,
  verifyAuthCookie,
} from "@/lib/auth-config";

export async function GET() {
  const cookieStore = await cookies();
  const user = verifyAuthCookie(cookieStore.get(AUTH_COOKIE_NAME)?.value);
  return NextResponse.json({ user });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const role = body?.role as "admin" | "bidder";
    const username = String(body?.username || "").trim();
    const password = String(body?.password || "");

    if (role === "admin") {
      const admin = getAdminCredentials();
      if (username !== admin.username || password !== admin.password) {
        return NextResponse.json({ error: "Invalid Admin username or passcode." }, { status: 401 });
      }
      const user = { role: "admin" as const, username: admin.username };
      const token = signAuthCookie(user);
      const res = NextResponse.json({ user });
      res.cookies.set(AUTH_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 12,
      });
      return res;
    }

    if (role === "bidder") {
      const buildings = getBuildingCredentialsList();
      const normalizedPass = password.replace(/[\s-]+/g, "");
      const matched = buildings.find(
        (b) =>
          (b.teamId === username || b.username === username) &&
          (b.password === password ||
            b.password.replace(/[\s-]+/g, "") === normalizedPass)
      );
      if (!matched) {
        return NextResponse.json({ error: "Invalid Building credentials." }, { status: 401 });
      }
      const user = {
        role: "bidder" as const,
        teamId: matched.teamId,
        teamName: matched.teamName,
        username: matched.username,
      };
      const token = signAuthCookie(user);
      const res = NextResponse.json({ user });
      res.cookies.set(AUTH_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 12,
      });
      return res;
    }

    return NextResponse.json({ error: "Invalid login role." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Login failed" },
      { status: 400 }
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(AUTH_COOKIE_NAME);
  return res;
}
