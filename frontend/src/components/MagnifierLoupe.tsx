import { useEffect, useRef } from "react";
import type { MagnifierLoupeProps } from "../types/api";

export default function MagnifierLoupe({
  imageElement,
  cursorPx,
  cursorPy,
  zoomFactor = 5,
  size = 160,
}: MagnifierLoupeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    // Retina ekranlarda da keskin görünsün
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#020617";
    ctx.fillRect(0, 0, size, size);

    if (!imageElement?.naturalWidth || cursorPx === null || cursorPy === null) return;

    // Büyütecin gösterdiği bölge (+0.5: tam sayı değer pikselin merkezi)
    const span = size / zoomFactor;
    const left = cursorPx + 0.5 - span / 2;
    const top = cursorPy + 0.5 - span / 2;

    // Yalnızca görselin içinde kalan kısmı çiz
    const sx = Math.max(0, Math.floor(left));
    const sy = Math.max(0, Math.floor(top));
    const sw = Math.min(imageElement.naturalWidth, Math.ceil(left + span)) - sx;
    const sh = Math.min(imageElement.naturalHeight, Math.ceil(top + span)) - sy;
    if (sw > 0 && sh > 0) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        imageElement,
        sx, sy, sw, sh,
        (sx - left) * zoomFactor, (sy - top) * zoomFactor, sw * zoomFactor, sh * zoomFactor,
      );
    }

    // Artı işareti: açık ve koyu zeminde görünsün diye iki kat çizilir
    const c = size / 2;
    const gap = 5;
    const drawCross = (color: string, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(0, c); ctx.lineTo(c - gap, c);
      ctx.moveTo(c + gap, c); ctx.lineTo(size, c);
      ctx.moveTo(c, 0); ctx.lineTo(c, c - gap);
      ctx.moveTo(c, c + gap); ctx.lineTo(c, size);
      ctx.stroke();
    };
    drawCross("rgba(2, 6, 23, 0.6)", 3);
    drawCross("#22d3ee", 1);
  }, [imageElement, cursorPx, cursorPy, zoomFactor, size]);

  const hasCursor = cursorPx !== null && cursorPy !== null;

  return (
    <div className="inline-block overflow-hidden rounded-md border border-slate-700 bg-slate-900">
      <canvas ref={canvasRef} style={{ width: size, height: size }} className="block" />
      <div className="border-t border-slate-700 py-1 text-center text-xs text-slate-300 tabular-nums">
        {hasCursor ? `${cursorPx.toFixed(1)}, ${cursorPy.toFixed(1)} px` : "– , – px"}
      </div>
    </div>
  );
}
