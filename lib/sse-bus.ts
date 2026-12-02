import { EventEmitter } from "node:events";

declare global {
  var __mlvAuctionBus: EventEmitter | undefined;
}

function getBus(): EventEmitter {
  if (!globalThis.__mlvAuctionBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    globalThis.__mlvAuctionBus = emitter;
  }
  return globalThis.__mlvAuctionBus;
}

export function emitAuctionUpdate(reason = "update"): void {
  getBus().emit("auction_change", { reason, ts: Date.now() });
}

export function subscribeAuctionUpdates(
  listener: (payload: { reason: string; ts: number }) => void
): () => void {
  const bus = getBus();
  bus.on("auction_change", listener);
  return () => {
    bus.off("auction_change", listener);
  };
}
