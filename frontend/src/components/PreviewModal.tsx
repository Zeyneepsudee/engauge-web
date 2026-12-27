import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, LineChart, LoaderCircle, X } from 'lucide-react'
import {
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { PreviewModalProps, ProcessedCurve } from '../types/api'
import { formatNumber } from '../utils/project'

type PreviewMode = 'raw' | 'linear' | 'cubic' | 'smooth'

const MODES: { id: PreviewMode; label: string }[] = [
  { id: 'raw', label: 'Ham Veri' },
  { id: 'linear', label: 'Linear İnterpolasyon' },
  { id: 'cubic', label: 'Cubic Spline' },
  { id: 'smooth', label: 'Yumuşat (SavGol)' },
]

const SMOOTH_WINDOWS = [3, 5, 7, 9, 11, 15]

export default function PreviewModal(props: PreviewModalProps) {
  if (!props.isOpen) return null
  return <PreviewModalContent {...props} />
}

function PreviewModalContent({
  onClose,
  calibration,
  curves,
  onRequestProcess,
}: PreviewModalProps) {
  const [mode, setMode] = useState<PreviewMode>('raw')
  const [numPoints, setNumPoints] = useState(100)
  const [windowSize, setWindowSize] = useState(5)
  const [processed, setProcessed] = useState<ProcessedCurve[] | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isLogX = calibration.x_scale === 'log10'
  const isLogY = calibration.y_scale === 'log10'

  // Esc tuşu ile modalı kapat
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  // Ham veri: görünür eğrilerin kalibre edilmiş ve X'e göre sıralı noktaları
  const rawCurves = useMemo<ProcessedCurve[]>(() => {
    return curves
      .filter((curve) => curve.visible)
      .map((curve) => ({
        id: curve.id,
        name: curve.name,
        color_hex: curve.color_hex,
        points: curve.points
          .filter(
            (p) =>
              p.real_x !== null &&
              p.real_y !== null &&
              Number.isFinite(p.real_x) &&
              Number.isFinite(p.real_y),
          )
          .map((p) => ({ x: p.real_x!, y: p.real_y! }))
          .sort((a, b) => a.x - b.x),
      }))
  }, [curves])

  // İşleme modu seçildiyse backend'den işlenmiş eğrileri al
  useEffect(() => {
    if (mode === 'raw') {
      setProcessed(null)
      setError(null)
      setIsLoading(false)
      return
    }

    let cancelled = false
    setIsLoading(true)
    setError(null)

    const timer = setTimeout(async () => {
      try {
        const result =
          mode === 'smooth'
            ? await onRequestProcess('smooth', 'linear', numPoints, windowSize)
            : await onRequestProcess('interpolate', mode, numPoints, windowSize)
        if (!cancelled) setProcessed(result)
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Veri işlenirken hata oluştu.')
          setProcessed(null)
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }, 150)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [mode, numPoints, windowSize, curves, onRequestProcess])

  const activeSeries = mode === 'raw' ? rawCurves : (processed ?? [])

  // Log10 eksenlerde <= 0 değerler Recharts'ı bozmasın diye güvenli filtre
  const { displayCurves, skippedLogCount } = useMemo(() => {
    let skipped = 0
    const filtered = activeSeries.map((curve) => {
      const validPoints = curve.points.filter((pt) => {
        const okX = !isLogX || pt.x > 0
        const okY = !isLogY || pt.y > 0
        if (!okX || !okY) {
          skipped += 1
          return false
        }
        return Number.isFinite(pt.x) && Number.isFinite(pt.y)
      })
      return { ...curve, points: validPoints }
    })
    return { displayCurves: filtered, skippedLogCount: skipped }
  }, [activeSeries, isLogX, isLogY])

  const totalDisplayedPoints = displayCurves.reduce((sum, c) => sum + c.points.length, 0)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="preview-modal-title"
        onClick={(event) => event.stopPropagation()}
        className="flex h-[min(86vh,760px)] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl"
      >
        {/* Başlık */}
        <header className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <LineChart size={18} className="text-cyan-400" />
            <h2 id="preview-modal-title" className="text-base font-semibold">
              Grafik Önizleme ve Doğrulama
            </h2>
            <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
              X: {isLogX ? 'Log10' : 'Lineer'}
            </span>
            <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
              Y: {isLogY ? 'Log10' : 'Lineer'}
            </span>
          </div>

          <button
            type="button"
            aria-label="Önizlemeyi kapat"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <X size={18} />
          </button>
        </header>

        {/* Mod ve parametre çubuğu */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/60 px-5 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {MODES.map((item) => {
              const active = mode === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-cyan-400/60 bg-cyan-400/15 text-cyan-300'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </div>

          {(mode === 'linear' || mode === 'cubic') && (
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <span>Örnek sayısı:</span>
              <input
                type="range"
                min={20}
                max={300}
                step={10}
                value={numPoints}
                onChange={(event) => setNumPoints(Number(event.target.value))}
                className="w-28 accent-cyan-400"
              />
              <span className="num w-8 text-right text-cyan-300">{numPoints}</span>
            </label>
          )}

          {mode === 'smooth' && (
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <span>Pencere boyutu:</span>
              <select
                value={windowSize}
                onChange={(event) => setWindowSize(Number(event.target.value))}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
              >
                {SMOOTH_WINDOWS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {/* Uyarı / Hata şeritleri */}
        {error && (
          <div className="flex items-center gap-2 border-b border-rose-500/30 bg-rose-500/10 px-5 py-2 text-xs text-rose-200">
            <AlertTriangle size={14} className="shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {skippedLogCount > 0 && (
          <div className="flex items-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-5 py-2 text-xs text-amber-200">
            <AlertTriangle size={14} className="shrink-0 text-amber-400" />
            <span>
              Log10 eksende 0 veya negatif değerli {skippedLogCount} nokta grafik dışında bırakıldı.
            </span>
          </div>
        )}

        {/* Grafik alanı */}
        <div className="relative min-h-0 flex-1 p-5">
          {isLoading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-900/70 backdrop-blur-[1px]">
              <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs text-cyan-300 shadow-lg">
                <LoaderCircle size={16} className="animate-spin" />
                Eğriler işleniyor…
              </div>
            </div>
          )}

          {totalDisplayedPoints === 0 && !isLoading ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-700 bg-slate-950/40 p-8 text-center">
              <p className="text-sm font-medium text-slate-300">
                Önizlenecek kalibre edilmiş nokta bulunamadı
              </p>
              <p className="max-w-md text-xs text-slate-500">
                Grafiği görüntülemek için en az 3 eksen noktasıyla kalibrasyon yapın ve görünür bir
                eğriye nokta ekleyin.
              </p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 12, right: 24, bottom: 12, left: 12 }}>
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
                <XAxis
                  type="number"
                  dataKey="x"
                  name="X"
                  scale={isLogX ? 'log' : 'auto'}
                  domain={['auto', 'auto']}
                  stroke="#94a3b8"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickFormatter={(value: number) => formatNumber(value)}
                />
                <YAxis
                  type="number"
                  dataKey="y"
                  name="Y"
                  scale={isLogY ? 'log' : 'auto'}
                  domain={['auto', 'auto']}
                  stroke="#94a3b8"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickFormatter={(value: number) => formatNumber(value)}
                />
                <Tooltip
                  cursor={{ stroke: '#475569', strokeDasharray: '3 3' }}
                  content={<ChartTooltip />}
                />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                {displayCurves.map((curve) => (
                  <Scatter
                    key={curve.id}
                    name={curve.name}
                    data={curve.points}
                    fill={curve.color_hex}
                    line={{ stroke: curve.color_hex, strokeWidth: 2 }}
                    lineType="joint"
                    shape={mode === 'raw' ? 'circle' : <HiddenDot />}
                    isAnimationActive={false}
                  />
                ))}
              </ScatterChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Alt özet */}
        <footer className="flex items-center justify-between border-t border-slate-800 bg-slate-950/60 px-5 py-2.5 text-xs text-slate-400">
          <span>Görünür eğri sayısı: {displayCurves.length}</span>
          <span className="num">Gösterilen nokta: {totalDisplayedPoints}</span>
        </footer>
      </div>
    </div>
  )
}

function HiddenDot() {
  return null
}

interface TooltipPayloadItem {
  name?: string
  color?: string
  payload?: { x?: number; y?: number }
}

function ChartTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: TooltipPayloadItem[]
}) {
  if (!active || !payload || payload.length === 0) return null
  const point = payload[0]?.payload
  if (typeof point?.x !== 'number' || typeof point?.y !== 'number') return null

  return (
    <div className="rounded-md border border-slate-700 bg-slate-900/95 px-3 py-2 text-xs shadow-xl">
      <div className="mb-1 flex items-center gap-1.5 font-medium text-slate-200">
        <span
          className="size-2 rounded-full"
          style={{ backgroundColor: payload[0]?.color ?? '#38bdf8' }}
        />
        <span>{payload[0]?.name ?? 'Nokta'}</span>
      </div>
      <div className="num flex flex-col gap-0.5 text-slate-300">
        <span>X: {formatNumber(point.x)}</span>
        <span className="text-cyan-300">Y: {formatNumber(point.y)}</span>
      </div>
    </div>
  )
}
