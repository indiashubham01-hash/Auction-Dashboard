"use client";

import { Camera, RotateCcw, Upload, UserCheck, ZoomIn } from "lucide-react";
import React, { useCallback, useEffect, useRef, useState } from "react";

interface PhotoCropUploaderProps {
  value: string;
  onChange: (dataUrl: string) => void;
  required?: boolean;
}

export function PhotoCropUploader({
  value,
  onChange,
  required = true,
}: PhotoCropUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [previewShape, setPreviewShape] = useState<"circle" | "square">("circle");
  const [fileError, setFileError] = useState<string | null>(null);

  const renderCropped = useCallback(
    (img: HTMLImageElement, curZoom: number, curOffset: { x: number; y: number }) => {
      const size = 320;
      const canvas = canvasRef.current || document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.fillStyle = "#0b0918";
      ctx.fillRect(0, 0, size, size);

      const minSide = Math.min(img.width, img.height);
      const baseScale = size / minSide;
      const drawW = img.width * baseScale * curZoom;
      const drawH = img.height * baseScale * curZoom;

      const x = (size - drawW) / 2 + curOffset.x;
      const y = (size - drawH) / 2 + curOffset.y;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, x, y, drawW, drawH);

      const out = canvas.toDataURL("image/jpeg", 0.84);
      onChange(out);
    },
    [onChange]
  );

  useEffect(() => {
    if (!sourceImg) return;
    renderCropped(sourceImg, zoom, offset);
  }, [sourceImg, zoom, offset, renderCropped]);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    setFileError(null);
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setFileError("Please upload a valid PNG, JPG, or WebP photo.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setFileError("Selected photo is too large (max 10 MB before crop).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setZoom(1);
        setOffset({ x: 0, y: 0 });
        setSourceImg(img);
      };
      img.onerror = () => setFileError("Could not decode image file.");
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="rounded-xl border border-[#c99031]/65 bg-[#0f0b21]/90 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#c99031]/25">
        <div className="flex items-center gap-2">
          <Camera className="h-4 w-4 text-[#f6ce6c]" />
          <span className="text-sm font-semibold text-[#f6f1e2]">
            Player Profile Photo {required && <span className="text-[#fb7185]">* Mandatory</span>}
          </span>
        </div>
        <div className="inline-flex rounded-md border border-[#c99031]/50 bg-[#0b0818] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setPreviewShape("circle")}
            className={`rounded px-2.5 py-1 font-medium transition ${
              previewShape === "circle" ? "bg-[#c99031] text-[#0b0918]" : "text-[#cab6a6]"
            }`}
          >
            Circle Stage Crop
          </button>
          <button
            type="button"
            onClick={() => setPreviewShape("square")}
            className={`rounded px-2.5 py-1 font-medium transition ${
              previewShape === "square" ? "bg-[#c99031] text-[#0b0918]" : "text-[#cab6a6]"
            }`}
          >
            Square Card Crop
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row">
        {/* Interactive Cropped Preview */}
        <div className="relative flex flex-col items-center gap-2">
          <div
            onPointerDown={(e) => {
              if (!sourceImg) return;
              setDragging(true);
              setDragStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
            }}
            onPointerMove={(e) => {
              if (!dragging || !sourceImg) return;
              setOffset({
                x: Math.max(-140, Math.min(140, e.clientX - dragStart.x)),
                y: Math.max(-140, Math.min(140, e.clientY - dragStart.y)),
              });
            }}
            onPointerUp={() => setDragging(false)}
            onPointerLeave={() => setDragging(false)}
            className={`relative h-40 w-40 overflow-hidden border-2 border-[#f6ce6c] bg-[#0b0918] shadow-[0_0_24px_rgba(246,206,108,0.2)] select-none ${
              previewShape === "circle" ? "rounded-full" : "rounded-xl"
            } ${sourceImg ? "cursor-grab active:cursor-grabbing" : ""}`}
          >
            {value ? (
              <img
                src={value}
                alt="Player Crop Preview"
                className="h-full w-full object-cover pointer-events-none"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center text-[#cab6a6]">
                <svg
                  viewBox="0 0 48 48"
                  className="mb-1.5 h-12 w-12 text-[#c99031]/75"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                >
                  <circle cx="24" cy="17" r="7" />
                  <path d="M10 40c0-7.2 6.3-12 14-12s14 4.8 14 12" />
                </svg>
                <span className="text-xs font-medium text-[#e2dad1]">
                  Photo Required
                </span>
              </div>
            )}
          </div>
          {sourceImg && (
            <span className="text-[11px] text-[#cab6a6]">Drag photo inside frame to adjust</span>
          )}
        </div>

        {/* Upload & Zoom Controls */}
        <div className="flex flex-1 flex-col gap-3 w-full">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => handleFile(e.target.files?.[0])}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[#f6ce6c]/75 bg-[#1b112d] px-4 py-3 text-sm font-semibold text-[#f7dbb3] transition hover:border-[#f6ce6c] hover:bg-[#271841]"
          >
            <Upload className="h-4 w-4" />
            {value ? "Change Uploaded Photo" : "Upload Player Photo (PNG / JPG / WebP)"}
          </button>

          {sourceImg && (
            <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#0b0818] px-3 py-2">
              <ZoomIn className="h-4 w-4 shrink-0 text-[#f6ce6c]" />
              <label htmlFor="crop-zoom" className="text-xs font-medium text-[#cab6a6]">
                Zoom
              </label>
              <input
                id="crop-zoom"
                type="range"
                min={1}
                max={2.4}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="flex-1 accent-[#f6ce6c]"
              />
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }}
                className="inline-flex items-center gap-1 rounded border border-[#c99031]/50 px-2 py-1 text-xs text-[#e2dad1] hover:border-[#f6ce6c]"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            </div>
          )}

          {value ? (
            <p className="m-0 flex items-center gap-1.5 text-xs font-medium text-[#67e8f9]">
              <UserCheck className="h-4 w-4 shrink-0" />
              Photo cropped cleanly (384×384 px) and ready to store in database.
            </p>
          ) : (
            <p className="m-0 text-xs text-[#cab6a6]">
              Auto-crops cleanly for the Proscenium Auction Arch and Squad Cards. Registration cannot proceed without a player photo.
            </p>
          )}

          {fileError && (
            <p className="m-0 rounded border border-[#f43f5e]/60 bg-[#4c0d1b] px-3 py-1.5 text-xs text-[#fecdd3]">
              {fileError}
            </p>
          )}
        </div>
      </div>

      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}
