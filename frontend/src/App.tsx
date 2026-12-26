// GEÇİCİ DENEME SAYFASI: Kişi 4'ün bileşenlerini backend olmadan dener.
// Kişi 5 kendi App.tsx dosyasını bunun yerine koyacak.
import { useCallback, useState } from "react";
import AxisPointModal from "./components/AxisPointModal";
import GraphCanvas from "./components/GraphCanvas";
import MagnifierLoupe from "./components/MagnifierLoupe";
import type { AxisPoint, DataPoint, InteractionMode, PointKind, ZoomRequest } from "./types/api";

const MODES: { value: InteractionMode; label: string }[] = [
  { value: "pan", label: "Kaydır" },
  { value: "calibrate", label: "Eksen kalibre" },
  { value: "manual_point", label: "Manuel nokta" },
  { value: "color_pick", label: "Renk seç" },
  { value: "erase", label: "Silgi" },
];
const BUTTON = "rounded-md border border-slate-700 px-3 py-1.5 hover:bg-slate-800";

export default function App() {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [mode, setMode] = useState<InteractionMode>("pan");
  const [axisPoints, setAxisPoints] = useState<AxisPoint[]>([]);
  const [points, setPoints] = useState<DataPoint[]>([]);
  const [zoom, setZoom] = useState<ZoomRequest | null>(null);
  const [pending, setPending] = useState<{ px: number; py: number } | null>(null);
  const [cursor, setCursor] = useState<{ px: number | null; py: number | null }>({ px: null, py: null });
  const [message, setMessage] = useState("");

  const handleCursor = useCallback(
    (px: number | null, py: number | null) => setCursor({ px, py }),
    [],
  );
  const requestZoom = (action: ZoomRequest["action"]) =>
    setZoom((old) => ({ action, seq: (old?.seq ?? 0) + 1 }));

  const movePoint = (kind: PointKind, id: string, px: number, py: number) => {
    if (kind === "axis") setAxisPoints((all) => all.map((p) => (p.id === id ? { ...p, px, py } : p)));
    else setPoints((all) => all.map((p) => (p.id === id ? { ...p, px, py } : p)));
  };
  const deletePoint = (kind: PointKind, id: string) => {
    if (kind === "axis") setAxisPoints((all) => all.filter((p) => p.id !== id));
    else setPoints((all) => all.filter((p) => p.id !== id));
  };

  return (
    <div className="flex h-screen flex-col bg-slate-950 text-sm text-slate-100">
      <header className="flex flex-wrap items-center gap-2 border-b border-slate-800 bg-slate-900 px-4 py-2">
        <label className={`${BUTTON} cursor-pointer`}>
          Görsel seç
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              setImageUrl(URL.createObjectURL(file));
              setAxisPoints([]);
              setPoints([]);
            }}
          />
        </label>
        {MODES.map(({ value, label }) => (
          <button
            key={value}
            onClick={() => setMode(value)}
            className={`${BUTTON} ${mode === value ? "bg-slate-700 text-cyan-300" : ""}`}
          >
            {label}
          </button>
        ))}
        <button className={BUTTON} aria-label="Uzaklaştır" onClick={() => requestZoom("out")}>−</button>
        <button className={BUTTON} aria-label="Yakınlaştır" onClick={() => requestZoom("in")}>+</button>
        <button className={BUTTON} onClick={() => requestZoom("fit")}>Sığdır</button>
        <span className="text-slate-400">{message}</span>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="border-r border-slate-800 bg-slate-900 p-4">
          <MagnifierLoupe imageElement={image} cursorPx={cursor.px} cursorPy={cursor.py} />
        </aside>
        <main className="min-w-0 flex-1">
          <GraphCanvas
            imageUrl={imageUrl}
            maskOverlayBase64={null}
            mode={mode}
            axisPoints={axisPoints}
            curves={[{ id: "c1", name: "Eğri 1", color_hex: "#22c55e", visible: true, points }]}
            activeCurveId="c1"
            zoomRequest={zoom}
            onAxisPointClick={(px, py) => setPending({ px, py })}
            onCurvePointClick={(px, py) =>
              setPoints((all) => [
                ...all,
                { id: crypto.randomUUID(), px, py, real_x: null, real_y: null, is_auto: false },
              ])
            }
            onColorPickClick={(px, py) => setMessage(`Renk seçildi: ${px.toFixed(1)}, ${py.toFixed(1)}`)}
            onPointMoved={movePoint}
            onPointDeleted={deletePoint}
            onCursorMove={handleCursor}
            onImageLoaded={setImage}
          />
        </main>
      </div>

      <AxisPointModal
        isOpen={pending !== null}
        px={pending?.px ?? 0}
        py={pending?.py ?? 0}
        pointIndex={axisPoints.length}
        onCancel={() => setPending(null)}
        onConfirm={(real_x, real_y) => {
          if (pending) setAxisPoints((all) => [...all, { id: crypto.randomUUID(), ...pending, real_x, real_y }]);
          setPending(null);
        }}
      />
    </div>
  );
}
