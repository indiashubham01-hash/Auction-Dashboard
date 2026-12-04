import crypto from "node:crypto";
import type { AuthSessionUser } from "./auction-types";
import { BUILDING_CONFIGS } from "./bidding-engine";

export const AUTH_COOKIE_NAME = "mlv_auction_session";

const SESSION_SECRET =
  process.env.AUTH_SESSION_SECRET || "mlv-tournament-velvet-podium-secret-2026";

export interface PortalCredentialInfo {
  role: "admin" | "bidder";
  username: string;
  password: string;
  teamId?: string;
  teamName?: string;
  crestUrl?: string;
  badgeColor?: string;
}

export function getAdminCredentials(): PortalCredentialInfo {
  return {
    role: "admin",
    username: process.env.ADMIN_USERNAME || "admin",
    password: process.env.ADMIN_PASSWORD || "mlv-admin-2026",
  };
}

export function getBuildingCredentialsList(): PortalCredentialInfo[] {
  const passcodes: Record<string, string> = {
    "parmeshwar-niwas": process.env.BIDDER_PASS_PARMESHWAR || "9123148715",
    "shiv-niwas": process.env.BIDDER_PASS_SHIV || "9304286013",
    "ganesh-niwas": process.env.BIDDER_PASS_GANESH || "9110020688",
    "new-building": process.env.BIDDER_PASS_KARTIKEYA || process.env.BIDDER_PASS_NEW || "9006663920",
    "mess-building": process.env.BIDDER_PASS_SHANKAR || process.env.BIDDER_PASS_MESS || "8789065405",
  };
  return BUILDING_CONFIGS.map((b) => ({
    role: "bidder",
    username: b.slug,
    password: passcodes[b.id] || "mlv100",
    teamId: b.id,
    teamName: b.name,
    crestUrl: b.crest_url,
    badgeColor: b.badge_color,
  }));
}

export function signAuthCookie(user: AuthSessionUser): string {
  const payload = Buffer.from(
    JSON.stringify({ ...user, iat: Date.now() }),
    "utf8"
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyAuthCookie(token: string | undefined | null): AuthSessionUser | null {
  if (!token || !token.includes(".")) return null;
  const [payload, sig] = token.split(".", 2);
  if (!payload || !sig) return null;
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (parsed.role !== "admin" && parsed.role !== "bidder") return null;
    return {
      role: parsed.role,
      teamId: parsed.teamId,
      teamName: parsed.teamName,
      username: parsed.username,
    };
  } catch {
    return null;
  }
}
