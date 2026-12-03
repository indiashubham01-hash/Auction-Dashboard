import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { parsePhotoDataUrl } from "@/lib/blob-storage";
import { getPlayerPhotoUrl } from "@/lib/db-adapter";
import { getUploadFilePath } from "@/lib/server-db";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const photoUrl = await getPlayerPhotoUrl(id);
    if (!photoUrl) {
      return new Response("Not found", { status: 404 });
    }

    if (photoUrl.startsWith("http://") || photoUrl.startsWith("https://")) {
      return NextResponse.redirect(photoUrl, {
        status: 307,
        headers: {
          "Cache-Control": "public, max-age=86400, s-maxage=86400",
        },
      });
    }

    if (photoUrl.startsWith("data:image/")) {
      const parsed = parsePhotoDataUrl(photoUrl);
      return new Response(new Uint8Array(parsed.bytes), {
        status: 200,
        headers: {
          "Content-Type": parsed.mime,
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    }

    if (photoUrl.startsWith("/api/uploads/")) {
      const fileName = photoUrl.slice("/api/uploads/".length);
      const fullPath = getUploadFilePath(fileName);
      if (!fullPath) return new Response("Not found", { status: 404 });
      const ext = path.extname(fullPath).toLowerCase();
      const contentType =
        ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
      return new Response(fs.readFileSync(fullPath), {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    }

    return new Response("Not found", { status: 404 });
  } catch {
    return new Response("Error loading photo", { status: 500 });
  }
}
