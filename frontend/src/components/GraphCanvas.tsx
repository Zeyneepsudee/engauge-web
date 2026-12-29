import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent, PointerEvent } from "react";
import { ImagePlus, Maximize, ZoomIn, ZoomOut } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { CurveSeries, DataPoint, GraphCanvasProps, PointKind } from "../types/api";
import { formatNumber as formatTableNumber } from "../utils/project";
import MagnifierLoupe from "./MagnifierLoupe";

const MIN_SCALE = 0.1;
const MAX_SCALE = 20;
const FIT_MARGIN = 24; // sığdırınca kenarda kalan boşluk
const HIT_RADIUS = 10; // noktayı yakalama mesafesi (ekran pikseli)
const CLICK_TOLERANCE = 4; // bundan az hareket tıklama sayılır
const BUTTON_ZOOM = 1.5;
const ZOOM_DURATION = 160; // ms
const REVEAL_DURATION = 900; // ms
const LOUPE_SIZE = 160;
const LOUPE_GAP = 24; // büyüteç ile imleç arasındaki boşluk
const LOUPE_MAX_SCALE = 4; // grafik bundan fazla büyütüldüyse büyütece gerek kalmaz

// Görselin ekrandaki yeri: ekran = görsel * scale + (tx, ty)
interface View {
  scale: number;
  tx: number;
  ty: number;
}

interface XY {
  x: number;
  y: number;
}

interface Marker {
  kind: PointKind;
  id: string;
  px: number;
  py: number;
}

// Fare basılıyken yapılan iş
type Gesture =
  | { type: "pan"; start: XY; startView: View }
  | { type: "click"; start: XY }
  | { type: "drag"; start: XY; marker: Marker; moved: boolean };

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

// Tam sayı piksel değeri pikselin merkezidir, bu yüzden 0.5 eklenip çıkarılır
const toScreen = (view: View, px: number, py: number): XY => ({
  x: (px + 0.5) * view.scale + view.tx,
  y: (py + 0.5) * view.scale + view.ty,
});
const toPixel = (view: View, point: XY) => ({
  px: (point.x - view.tx) / view.scale - 0.5,
  py: (point.y - view.ty) / view.scale - 0.5,
});

// Ekrandaki bir noktayı sabit tutarak yakınlaştırır
function zoomAt(view: View, anchor: XY, scale: number): View {
  const ratio = scale / view.scale;
  return {
    scale,
    tx: anchor.x - (anchor.x - view.tx) * ratio,
    ty: anchor.y - (anchor.y - view.ty) * ratio,
  };
}

const formatNumber = (value: number) => String(Number(value.toPrecision(6)));

// Kimliği verilen noktayı ve sırasını bulur
function findCurvePoint(curves: CurveSeries[], pointId: string | null) {
  for (const curve of curves) {
    const index = curve.points.findIndex((point) => point.id === pointId);
    if (index !== -1 && curve.visible) return { point: curve.points[index], number: index + 1 };
  }
  return null;
}

export default function GraphCanvas(props: GraphCanvasProps) {
  const {
    imageUrl, cleanImageUrl, maskOverlayBase64, mode, axisPoints, curves, activeCurveId, revealedCurveId, pendingPoint, selectedPointId,
    onAxisPointClick, onCurvePointClick, onColorPickClick,
    onPointMoved, onPointDeleted, onPointSelected, onCursorMove, onImageLoaded,
  } = props;

  const containerRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const animationRef = useRef(0);
  const isFittedRef = useRef(true); // kullanıcı görünümü değiştirmediyse true

  const [view, setView] = useState<View>({ scale: 1, tx: 0, ty: 0 });
  const viewRef = useRef(view); // olay fonksiyonları hep güncel değeri okusun
  const [loaded, setLoaded] = useState<{ url: string; w: number; h: number; image: HTMLImageElement } | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [cursor, setCursor] = useState<XY | null>(null);
  const [dragged, setDragged] = useState<Marker | null>(null);
  const [boxSize, setBoxSize] = useState({ width: 0, height: 0 });
  const [isPanning, setIsPanning] = useState(false);

  // Yeni görsel yüklenene kadar eskisinin boyutunu kullanma
  const size = loaded && loaded.url === imageUrl ? loaded : null;
  const sizeW = size?.w ?? 0;
  const sizeH = size?.h ?? 0;

  // --- Görünüm (zoom ve kaydırma) ---

  const applyView = useCallback(
    (next: View) => {
      // Görsel tamamen ekrandan çıkmasın
      const box = containerRef.current;
      if (box && sizeW) {
        const keep = 40;
        next = {
          scale: next.scale,
          tx: clamp(next.tx, keep - sizeW * next.scale, box.clientWidth - keep),
          ty: clamp(next.ty, keep - sizeH * next.scale, box.clientHeight - keep),
        };
      }
      viewRef.current = next;
      setView(next);
    },
    [sizeW, sizeH],
  );

  // Çok büyük görseller sığsın diye alt sınır gerekirse 0.1'in altına iner
  const getFitScale = useCallback(() => {
    const box = containerRef.current;
    if (!box || !sizeW || !box.clientWidth || !box.clientHeight) return null;
    const scale = Math.min(
      (box.clientWidth - FIT_MARGIN * 2) / sizeW,
      (box.clientHeight - FIT_MARGIN * 2) / sizeH,
    );
    return clamp(scale, 0.01, MAX_SCALE);
  }, [sizeW, sizeH]);

  const limitScale = useCallback(
    (scale: number) => clamp(scale, Math.min(MIN_SCALE, getFitScale() ?? MIN_SCALE), MAX_SCALE),
    [getFitScale],
  );

  const fitToScreen = useCallback(() => {
    const box = containerRef.current;
    const scale = getFitScale();
    if (!box || scale === null) return;
    cancelAnimationFrame(animationRef.current);
    isFittedRef.current = true;
    applyView({
      scale,
      tx: (box.clientWidth - sizeW * scale) / 2,
      ty: (box.clientHeight - sizeH * scale) / 2,
    });
  }, [applyView, getFitScale, sizeW, sizeH]);

  // Düğmeyle zoom: ekranın ortasına doğru yumuşak geçiş
  const animateZoom = useCallback(
    (factor: number) => {
      const box = containerRef.current;
      if (!box || !sizeW) return;
      cancelAnimationFrame(animationRef.current);
      isFittedRef.current = false;
      const from = viewRef.current;
      const target = limitScale(from.scale * factor);
      const center = { x: box.clientWidth / 2, y: box.clientHeight / 2 };
      const startTime = performance.now();
      const step = (now: number) => {
        const t = clamp((now - startTime) / ZOOM_DURATION, 0, 1);
        const eased = 1 - (1 - t) ** 3;
        applyView(zoomAt(from, center, from.scale * (target / from.scale) ** eased));
        if (t < 1) animationRef.current = requestAnimationFrame(step);
      };
      animationRef.current = requestAnimationFrame(step);
    },
    [applyView, limitScale, sizeW],
  );

  // Görsel yüklenince sığdır; pencere boyutu değişince sığdırılmışsa yeniden sığdır
  useEffect(() => {
    const box = containerRef.current;
    if (!box || !sizeW) return;
    fitToScreen();
    const observer = new ResizeObserver(() => {
      setBoxSize({ width: box.clientWidth, height: box.clientHeight });
      if (isFittedRef.current) fitToScreen();
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [imageUrl, fitToScreen, sizeW]);

  useEffect(() => () => cancelAnimationFrame(animationRef.current), []);

  // Tablodan seçilen nokta ekranın dışındaysa ortaya getir
  const selectedPoint = useMemo(() => findCurvePoint(curves, selectedPointId), [curves, selectedPointId]);
  useEffect(() => {
    const box = containerRef.current;
    if (!box || !selectedPoint) return;
    const current = viewRef.current;
    const { x, y } = toScreen(current, selectedPoint.point.px, selectedPoint.point.py);
    if (x >= 0 && y >= 0 && x <= box.clientWidth && y <= box.clientHeight) return;
    isFittedRef.current = false;
    applyView({ ...current, tx: current.tx + box.clientWidth / 2 - x, ty: current.ty + box.clientHeight / 2 - y });
  }, [selectedPoint, applyView]);

  // --- Yardımcılar ---

  const getMousePosition = (event: { clientX: number; clientY: number }): XY => {
    const rect = containerRef.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const reportCursor = useCallback(
    (point: XY) => {
      const { px, py } = toPixel(viewRef.current, point);
      const inside = px >= -0.5 && py >= -0.5 && px <= sizeW - 0.5 && py <= sizeH - 0.5;
      if (inside) onCursorMove(clamp(px, 0, sizeW - 1), clamp(py, 0, sizeH - 1));
      else onCursorMove(null, null);
    },
    [onCursorMove, sizeW, sizeH],
  );

  // Tekerlek: React'in onWheel'i preventDefault'a izin vermediği için elle eklenir
  useEffect(() => {
    const box = containerRef.current;
    if (!box || !sizeW) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (gestureRef.current) return;
      cancelAnimationFrame(animationRef.current);
      isFittedRef.current = false;
      const rect = box.getBoundingClientRect();
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const lines = event.deltaMode === 1 ? 16 : 1; // bazı fareler satır sayısı yollar
      const delta = clamp(event.deltaY * lines, -120, 120);
      const speed = event.ctrlKey ? 0.01 : 0.002; // ctrlKey: trackpad'de iki parmakla açma
      const scale = limitScale(viewRef.current.scale * Math.exp(-delta * speed));
      applyView(zoomAt(viewRef.current, point, scale));
      reportCursor(point);
    };
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => box.removeEventListener("wheel", onWheel);
  }, [applyView, limitScale, reportCursor, sizeW]);

  // İmlece en yakın noktayı bulur; eşitlikte eksen, sonra aktif eğri önceliklidir
  const findMarker = (point: XY, currentView: View): Marker | null => {
    const visible = curves.filter((curve) => curve.visible);
    const ordered = [
      ...visible.filter((curve) => curve.id === activeCurveId),
      ...visible.filter((curve) => curve.id !== activeCurveId),
    ];
    const markers: Marker[] = [
      ...axisPoints.map((p) => ({ kind: "axis" as const, id: p.id, px: p.px, py: p.py })),
      ...ordered.flatMap((curve) =>
        curve.points.map((p) => ({ kind: "curve" as const, id: p.id, px: p.px, py: p.py })),
      ),
    ];
    let best: Marker | null = null;
    let bestDistance = HIT_RADIUS;
    for (const marker of markers) {
      const screen = toScreen(currentView, marker.px, marker.py);
      const distance = Math.hypot(screen.x - point.x, screen.y - point.y);
      if (distance < bestDistance) {
        best = marker;
        bestDistance = distance;
      }
    }
    return best;
  };

  // --- Fare olayları ---

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!size || gestureRef.current) return;
    const point = getMousePosition(event);
    const isLeft = event.button === 0;
    const isMiddle = event.button === 1;
    if (!isLeft && !isMiddle) return;
    event.preventDefault();

    // Renk seçerken altta kalan rengi alabilmek için noktalar yok sayılır
    const marker = isLeft && mode !== "color_pick" ? findMarker(point, viewRef.current) : null;

    if (marker && mode === "erase") {
      onPointDeleted(marker.kind, marker.id);
      return;
    }
    onPointSelected(marker?.kind === "curve" ? marker.id : null);
    if (marker) {
      gestureRef.current = { type: "drag", start: point, marker, moved: false };
    } else if (isMiddle || mode === "pan") {
      cancelAnimationFrame(animationRef.current);
      gestureRef.current = { type: "pan", start: point, startView: viewRef.current };
      setIsPanning(true);
    } else {
      gestureRef.current = { type: "click", start: point };
    }
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!size) return;
    const point = getMousePosition(event);
    setCursor(point);
    reportCursor(point);

    const gesture = gestureRef.current;
    if (!gesture) return;
    const dx = point.x - gesture.start.x;
    const dy = point.y - gesture.start.y;

    // Nokta seçerken fare basılı tutulup çekilirse tıklama değil kaydırma sayılır
    if (gesture.type === "click" && Math.hypot(dx, dy) >= CLICK_TOLERANCE) {
      gestureRef.current = { type: "pan", start: point, startView: viewRef.current };
      setIsPanning(true);
    } else if (gesture.type === "pan") {
      isFittedRef.current = false;
      const { scale, tx, ty } = gesture.startView;
      applyView({ scale, tx: tx + dx, ty: ty + dy });
    } else if (gesture.type === "drag") {
      if (!gesture.moved && Math.hypot(dx, dy) < CLICK_TOLERANCE) return;
      gesture.moved = true;
      const { marker } = gesture;
      const { scale } = viewRef.current;
      setDragged({
        ...marker,
        px: clamp(marker.px + dx / scale, 0, size.w - 1),
        py: clamp(marker.py + dy / scale, 0, size.h - 1),
      });
    }
  };

  const handlePointerUp = () => {
    const gesture = gestureRef.current;
    endGesture();
    if (!gesture || !size) return;

    if (gesture.type === "drag" && gesture.moved && dragged) {
      onPointMoved(dragged.kind, dragged.id, dragged.px, dragged.py);
    }
    if (gesture.type === "click") {
      const { px, py } = toPixel(viewRef.current, gesture.start);
      if (px < -0.5 || py < -0.5 || px > size.w - 0.5 || py > size.h - 0.5) return;
      const x = clamp(px, 0, size.w - 1);
      const y = clamp(py, 0, size.h - 1);
      if (mode === "calibrate") {
        const box = containerRef.current!.getBoundingClientRect();
        onAxisPointClick(x, y, { x: box.left + gesture.start.x, y: box.top + gesture.start.y });
      }
      else if (mode === "manual_point") onCurvePointClick(x, y);
      else if (mode === "color_pick") onColorPickClick(x, y);
    }
  };

  const endGesture = () => {
    gestureRef.current = null;
    setDragged(null);
    setIsPanning(false);
  };

  const handlePointerLeave = () => {
    setCursor(null);
    onCursorMove(null, null);
  };

  // Sağ tık: noktayı sil
  const handleContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!size || gestureRef.current) return;
    const marker = findMarker(getMousePosition(event), viewRef.current);
    if (marker) onPointDeleted(marker.kind, marker.id);
  };

  // --- Çizim ---

  if (!imageUrl) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-paper p-6 text-center">
        <ImagePlus className="h-10 w-10 text-muted" aria-hidden="true" />
        <p className="font-medium text-ink">Henüz görsel yok</p>
        <p className="max-w-xs text-sm text-muted">
          Sayısallaştırmak istediğin grafiğin görselini yükleyerek başla.
        </p>
      </div>
    );
  }

  const hovered = cursor && !dragged && mode !== "color_pick" ? findMarker(cursor, view) : null;
  // Değeri yazılacak nokta: üstüne gelinen, yoksa seçili olan
  const labeled = dragged ? null : (hovered?.kind === "curve" && findCurvePoint(curves, hovered.id)) || selectedPoint;
  const showCrosshair =
    cursor !== null && !isPanning && !pendingPoint && ["calibrate", "manual_point", "color_pick"].includes(mode);

  const pendingScreen = pendingPoint && toScreen(view, pendingPoint.px, pendingPoint.py);
  const cursorPixel = cursor && toPixel(view, cursor);
  const isCursorOnImage =
    cursorPixel !== null && cursorPixel.px >= 0 && cursorPixel.py >= 0 && cursorPixel.px < sizeW && cursorPixel.py < sizeH;

  let cursorStyle = mode === "pan" ? "grab" : mode === "erase" ? "default" : "crosshair";
  if (hovered) cursorStyle = mode === "erase" ? "pointer" : "move";
  if (dragged) cursorStyle = "move";
  if (isPanning) cursorStyle = "grabbing";

  // Sürüklenen nokta, bırakılana kadar geçici konumunda çizilir
  const screenOf = (kind: PointKind, point: { id: string; px: number; py: number }): XY => {
    const source = dragged?.kind === kind && dragged.id === point.id ? dragged : point;
    return toScreen(view, source.px, source.py);
  };
  const isHovered = (kind: PointKind, id: string) =>
    hovered?.kind === kind && hovered.id === id;

  const layerStyle = {
    width: sizeW,
    height: sizeH,
    transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})`,
    transformOrigin: "0 0",
    imageRendering: view.scale >= 3 ? ("pixelated" as const) : ("auto" as const),
    visibility: size ? ("visible" as const) : ("hidden" as const),
  };
  const layerClass = "pointer-events-none absolute left-0 top-0 max-w-none";

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full touch-none select-none overflow-hidden bg-paper"
      style={{ cursor: cursorStyle }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={endGesture}
      onPointerLeave={handlePointerLeave}
      onContextMenu={handleContextMenu}
    >
      <img
        key={imageUrl}
        src={imageUrl}
        alt="Yüklenen grafik"
        draggable={false}
        className={`${layerClass} shadow-lg`}
        style={layerStyle}
        onLoad={(event) => {
          const img = event.currentTarget;
          setLoaded({ url: imageUrl, w: img.naturalWidth, h: img.naturalHeight, image: img });
          onImageLoaded?.(img);
        }}
        onError={() => setFailedUrl(imageUrl)}
      />
      {cleanImageUrl && (
        <img src={cleanImageUrl} alt="" draggable={false} className={layerClass} style={layerStyle} />
      )}
      {maskOverlayBase64 && (
        <img src={maskOverlayBase64} alt="" draggable={false} className={layerClass} style={layerStyle} />
      )}

      {/* İşaretçiler ekran koordinatında çizilir; zoom boyutlarını etkilemez */}
      {size && (
        <svg className="pointer-events-none absolute inset-0 h-full w-full">
          {curves
            .filter((curve) => curve.visible)
            .map((curve) => {
              const isActive = curve.id === activeCurveId;
              const isRevealed = curve.id === revealedCurveId;
              const points = curve.points.map((p) => ({ id: p.id, ...screenOf("curve", p) }));
              return (
                <g key={curve.id} data-curve={curve.id} opacity={isActive ? 1 : 0.6}>
                  <polyline
                    points={points.map((p) => `${p.x},${p.y}`).join(" ")}
                    fill="none"
                    stroke={curve.color_hex}
                    strokeWidth={1.5}
                    pathLength={1}
                    className={isRevealed ? "draw-line" : undefined}
                  />
                  {points.map((p, index) => (
                    <circle
                      key={p.id}
                      data-point={p.id}
                      cx={p.x}
                      cy={p.y}
                      r={isHovered("curve", p.id) || p.id === selectedPointId ? 7 : isActive ? 5 : 4}
                      fill={curve.color_hex}
                      stroke="#1f2529"
                      strokeWidth={1.5}
                      className={isRevealed ? "pop-in" : undefined}
                      style={isRevealed ? { animationDelay: `${(index / points.length) * REVEAL_DURATION}ms` } : undefined}
                    />
                  ))}
                </g>
              );
            })}

          {axisPoints.map((point) => {
            const { x, y } = screenOf("axis", point);
            const r = isHovered("axis", point.id) ? 9 : 7;
            // Sağ kenara yakınsa etiketi sola yaz
            const flip = x > boxSize.width - 120;
            return (
              <g key={point.id} data-point={point.id}>
                <path
                  d={`M${x},${y - r} L${x + r},${y} L${x},${y + r} L${x - r},${y} Z`}
                  fill="#d6301f"
                  stroke="#ffffff"
                  strokeWidth={1.5}
                />
                <text
                  x={flip ? x - 13 : x + 13}
                  y={y - 8}
                  textAnchor={flip ? "end" : "start"}
                  fontSize={12}
                  fontWeight={600}
                  fill="#1f2529"
                  stroke="#ffffff"
                  strokeWidth={3}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                >
                  ({formatNumber(point.real_x)}, {formatNumber(point.real_y)})
                </text>
              </g>
            );
          })}

          {pendingScreen && (
            <g data-pending stroke="#d6301f" strokeWidth={2} fill="none">
              <line x1={0} x2="100%" y1={pendingScreen.y} y2={pendingScreen.y} strokeDasharray="6 4" opacity={0.6} />
              <line y1={0} y2="100%" x1={pendingScreen.x} x2={pendingScreen.x} strokeDasharray="6 4" opacity={0.6} />
              <circle cx={pendingScreen.x} cy={pendingScreen.y} r={10} strokeWidth={3} />
              <circle cx={pendingScreen.x} cy={pendingScreen.y} r={3} fill="#d6301f" />
            </g>
          )}

          {showCrosshair && (
            <g data-crosshair stroke="#0b6e4f" strokeWidth={1} opacity={0.8}>
              <line x1={0} x2="100%" y1={cursor.y} y2={cursor.y} />
              <line y1={0} y2="100%" x1={cursor.x} x2={cursor.x} />
            </g>
          )}
        </svg>
      )}

      {size && labeled && <PointLabel {...labeled} {...toScreen(view, labeled.point.px, labeled.point.py)} boxWidth={boxSize.width} />}

      {!size && (
        <p className="absolute inset-0 flex items-center justify-center text-sm text-muted">
          {failedUrl === imageUrl ? "Görsel yüklenemedi." : "Görsel yükleniyor…"}
        </p>
      )}
      {size && (
        // Düğmelere basınca altındaki grafiğe tıklanmış sayılmasın
        <div
          className="absolute top-3 right-3 flex cursor-default items-center rounded-md border border-line bg-panel text-ink shadow-lg"
          onPointerDown={(event) => event.stopPropagation()}
          onPointerMove={(event) => {
            event.stopPropagation();
            handlePointerLeave();
          }}
        >
          <ZoomButton icon={ZoomOut} label="Uzaklaştır" tip="Grafiği küçültür." onClick={() => animateZoom(1 / BUTTON_ZOOM)} />
          <span className="w-12 text-center text-xs tabular-nums">%{Math.round(view.scale * 100)}</span>
          <ZoomButton
            icon={ZoomIn}
            label="Yakınlaştır"
            tip="Grafiği büyütür. Fare tekerleği veya iki parmakla da olur. Büyüyünce tutup çekerek kaydırırsın."
            onClick={() => animateZoom(BUTTON_ZOOM)}
          />
          <ZoomButton icon={Maximize} label="Sığdır" tip="Grafiğin tamamını ekrana sığdırır." onClick={fitToScreen} />
        </div>
      )}

      {/* Nokta seçerken imlecin yanında duran büyüteç; kenara gelince öbür tarafa geçer */}
      {size && showCrosshair && isCursorOnImage && cursorPixel && view.scale < LOUPE_MAX_SCALE && (
        <div
          className="pointer-events-none absolute shadow-xl"
          style={{
            left: cursor.x + LOUPE_GAP + LOUPE_SIZE > boxSize.width ? cursor.x - LOUPE_GAP - LOUPE_SIZE : cursor.x + LOUPE_GAP,
            top: clamp(cursor.y - LOUPE_GAP - LOUPE_SIZE, 0, Math.max(boxSize.height - LOUPE_SIZE, 0)),
          }}
        >
          <MagnifierLoupe imageElement={size.image} cursorPx={cursorPixel.px} cursorPy={cursorPixel.py} size={LOUPE_SIZE} />
        </div>
      )}
    </div>
  );
}

interface PointLabelProps { point: DataPoint; number: number; x: number; y: number; boxWidth: number }

// Noktanın yanında sırasını ve değerini yazan etiket; sağ kenarda sola geçer
function PointLabel({ point, number, x, y, boxWidth }: PointLabelProps) {
  const isNearRight = x > boxWidth - 220;
  return (
    <div
      data-testid="point-label"
      className={`num pointer-events-none absolute rounded-md bg-ink px-2.5 py-1.5 text-sm whitespace-nowrap text-white shadow-lg ${
        isNearRight ? "-translate-x-full" : ""
      }`}
      style={{ left: isNearRight ? x - 14 : x + 14, top: Math.max(y - 42, 4) }}
    >
      <span className="mr-2 opacity-70">{number}. nokta</span>
      {point.real_x === null || point.real_y === null
        ? "Önce eksenleri tanıt"
        : `X: ${formatTableNumber(point.real_x)}, Y: ${formatTableNumber(point.real_y)}`}
    </div>
  );
}

interface ZoomButtonProps { icon: LucideIcon; label: string; tip: string; onClick: () => void }

function ZoomButton({ icon: Icon, label, tip, onClick }: ZoomButtonProps) {
  return (
    <button type="button" aria-label={label} data-tip={tip} onClick={onClick} className="rounded p-2.5 hover:bg-soft">
      <Icon size={18} />
    </button>
  );
}
