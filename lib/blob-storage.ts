import crypto from "node:crypto";
import { del, put } from "@vercel/blob";

export function hasBlobStorage(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export interface ParsedPhotoData {
  ext: "png" | "jpg" | "webp";
  mime: string;
  bytes: Buffer;
  dataUrl: string;
}

export function parsePhotoDataUrl(dataUrl: string): ParsedPhotoData {
  const trimmed = dataUrl.trim();
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(trimmed);
  if (!match) {
    throw new Error("A valid player photo upload (PNG, JPG, or WebP) is mandatory.");
  }
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length < 200) {
    throw new Error("Uploaded photo appears empty. Please select a valid image.");
  }
  if (bytes.length > 5 * 1024 * 1024) {
    throw new Error("Photo file must be under 5 MB.");
  }
  const rawExt = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
  const ext = (rawExt === "png" || rawExt === "webp" ? rawExt : "jpg") as "png" | "jpg" | "webp";
  const mime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  return { ext, mime, bytes, dataUrl: trimmed };
}

/**
 * Uploads a validated image data URL to Vercel Blob (`public`) when BLOB_READ_WRITE_TOKEN is available.
 * Returns null if Blob is unavailable or fails so callers can safely fall back without blocking registration.
 */
export async function uploadPlayerPhotoBlob(
  dataUrl: string,
  playerIdHint?: string
): Promise<string | null> {
  if (!hasBlobStorage()) return null;
  const parsed = parsePhotoDataUrl(dataUrl);
  try {
    const key = `players/player-${playerIdHint || crypto.randomUUID()}.${parsed.ext}`;
    const res = await put(key, parsed.bytes, {
      access: "public",
      contentType: parsed.mime,
      addRandomSuffix: true,
    });
    return res.url;
  } catch {
    return null;
  }
}

export async function deletePlayerPhotoBlob(photoUrl: string | null | undefined): Promise<void> {
  if (!photoUrl || !hasBlobStorage()) return;
  if (!photoUrl.includes("blob.vercel-storage.com")) return;
  try {
    await del(photoUrl);
  } catch {}
}
