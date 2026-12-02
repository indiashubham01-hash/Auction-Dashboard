import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, verifyAuthCookie } from "@/lib/auth-config";
import {
  confirmSale,
  dismissSoldBanner,
  EphemeralStorageError,
  markUnsold,
  pickRandomNextPlayer,
  resetAuction,
  setActivePlayer,
  setAuctionPlayState,
  toggleRegistrations,
  undoLastBid,
} from "@/lib/db-adapter";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const user = verifyAuthCookie(cookieStore.get(AUTH_COOKIE_NAME)?.value);
  if (user?.role !== "admin") {
    return NextResponse.json({ error: "Admin authentication required." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const action = String(body?.action || "");

    switch (action) {
      case "toggle_registrations": {
        const open = await toggleRegistrations(Boolean(body.open));
        return NextResponse.json({ ok: true, registrations_open: open });
      }
      case "set_play_state": {
        const state = body.state === "PAUSED" ? "PAUSED" : "LIVE";
        await setAuctionPlayState(state);
        return NextResponse.json({ ok: true, state });
      }
      case "set_active_player": {
        const player = await setActivePlayer(
          String(body.playerId || ""),
          typeof body.roundNumber === "number" ? body.roundNumber : undefined
        );
        return NextResponse.json({ ok: true, player });
      }
      case "random_next": {
        const player = await pickRandomNextPlayer({
          roleFilter: body.roleFilter || "ALL",
          fromUnsoldPool: Boolean(body.fromUnsoldPool),
        });
        return NextResponse.json({ ok: true, player });
      }
      case "undo_bid": {
        const result = await undoLastBid();
        return NextResponse.json({ ok: true, ...result });
      }
      case "confirm_sale": {
        const banner = await confirmSale();
        return NextResponse.json({ ok: true, banner });
      }
      case "mark_unsold": {
        await markUnsold();
        return NextResponse.json({ ok: true });
      }
      case "dismiss_banner": {
        await dismissSoldBanner();
        return NextResponse.json({ ok: true });
      }
      case "reset_auction": {
        const mode = body.mode === "full" ? "full" : "soft";
        await resetAuction(mode);
        return NextResponse.json({ ok: true, mode });
      }
      default:
        return NextResponse.json({ error: "Unknown admin action." }, { status: 400 });
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Action failed." },
      { status: err instanceof EphemeralStorageError ? 503 : 400 }
    );
  }
}
