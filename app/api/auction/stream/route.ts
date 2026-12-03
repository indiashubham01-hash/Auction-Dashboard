import { subscribeAuctionUpdates } from "@/lib/sse-bus";

export const dynamic = "force-dynamic";

export async function GET() {
  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;
  const isServerless = Boolean(process.env.VERCEL);

  const stream = new ReadableStream({
    start(controller) {
      const sendEvent = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {}
      };

      sendEvent("connected", { ts: Date.now() });

      const unsub = subscribeAuctionUpdates((payload) => {
        sendEvent("auction_update", payload);
      });

      const keepAlive = setInterval(() => {
        sendEvent("ping", { ts: Date.now() });
      }, 15000);

      // Avoid hanging Vercel Serverless Functions until the 300s hard timeout
      const closeTimer = isServerless
        ? setTimeout(() => {
            cleanup?.();
            try {
              controller.close();
            } catch {}
          }, 20000)
        : null;

      cleanup = () => {
        clearInterval(keepAlive);
        if (closeTimer) clearTimeout(closeTimer);
        unsub();
      };
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
