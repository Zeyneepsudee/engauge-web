import { Eye, EyeOff, LoaderCircle, Pipette, Plus, Trash2, WandSparkles } from 'lucide-react'
import type { AxisScale, BGR, CalibrationConfig, CurveSeries } from '../types/api'
import { useCursorPosition } from '../utils/cursorStore'
import { formatNumber, pixelToReal } from '../utils/project'
import MagnifierLoupe from './MagnifierLoupe'

// Otomatik algılama ayarları
export interface TraceSettings {
  target: { bgr: BGR; hex: string } | null
  tolerance: number
  numSamples: number
  removeGrid: boolean
  showMask: boolean
  snapEnabled: boolean
  insideAxesOnly: boolean
}

interface ControlSidebarProps {
  imageElement: HTMLImageElement | null
  calibration: CalibrationConfig
  matrix: number[][] | null
  rmsError: number | null
  calibrationError: string | null
  curves: CurveSeries[]
  activeCurveId: string | null
  settings: TraceSettings
  isPickingColor: boolean
  isTracing: boolean
  onScaleChange: (axis: 'x_scale' | 'y_scale', scale: AxisScale) => void
  onClearAxes: () => void
  onSelectCurve: (curveId: string) => void
  onAddCurve: () => void
  onUpdateCurve: (curveId: string, changes: Partial<CurveSeries>) => void
  onDeleteCurve: (curveId: string) => void
  onSettingsChange: (changes: Partial<TraceSettings>) => void
  onPickColor: () => void
  onAutoTrace: () => void
}

export default function ControlSidebar(props: ControlSidebarProps) {
  return (
    <aside className="flex w-[300px] shrink-0 flex-col overflow-y-auto border-r border-slate-800 bg-slate-900">
      <CursorReadout imageElement={props.imageElement} matrix={props.matrix} calibration={props.calibration} />
      <CalibrationSection {...props} />
      <CurvesSection {...props} />
      <TraceSection {...props} />
    </aside>
  )
}

// --- Büyüteç ve canlı koordinat ---

type CursorReadoutProps = Pick<ControlSidebarProps, 'imageElement' | 'matrix' | 'calibration'>

function CursorReadout({ imageElement, matrix, calibration }: CursorReadoutProps) {
  const { px, py } = useCursorPosition()
  const isOnImage = px !== null && py !== null
  const real = isOnImage && matrix ? pixelToReal(matrix, calibration, px, py) : null

  return (
    <div className="flex flex-col items-center gap-3 p-4">
      <MagnifierLoupe imageElement={imageElement} cursorPx={px} cursorPy={py} />
      <dl className="num grid w-full grid-cols-[auto_1fr_1fr] gap-x-3 gap-y-1 text-right text-xs">
        <dt className="text-left font-sans text-slate-400">Piksel</dt>
        <dd>{isOnImage ? px.toFixed(1) : '–'}</dd>
        <dd>{isOnImage ? py.toFixed(1) : '–'}</dd>
        <dt className="text-left font-sans text-slate-400">Gerçek</dt>
        <dd className="text-cyan-300">{real ? formatNumber(real.x) : '–'}</dd>
        <dd className="text-cyan-300">{real ? formatNumber(real.y) : '–'}</dd>
      </dl>
    </div>
  )
}

// --- 1. Kalibrasyon ---

function CalibrationSection(props: ControlSidebarProps) {
  const { calibration, matrix, rmsError, calibrationError } = props
  const pointCount = calibration.axis_points.length

  let status = `${pointCount}/3 eksen noktası`
  let statusColor = 'text-slate-400'
  if (calibrationError) {
    status = calibrationError
    statusColor = 'text-amber-300'
  } else if (matrix) {
    status = `Kalibre edildi, RMS hata ${rmsError?.toFixed(2)} px`
    statusColor = 'text-emerald-400'
  }

  return (
    <Section title="Kalibrasyon">
      <ScaleSelect label="X ekseni" value={calibration.x_scale} onChange={(s) => props.onScaleChange('x_scale', s)} />
      <ScaleSelect label="Y ekseni" value={calibration.y_scale} onChange={(s) => props.onScaleChange('y_scale', s)} />
      <p role="status" className={`text-xs ${statusColor}`}>{status}</p>
      <button type="button" disabled={pointCount === 0} onClick={props.onClearAxes} className={BUTTON_STYLE}>
        <Trash2 size={14} />
        Eksenleri Temizle
      </button>
    </Section>
  )
}

interface ScaleSelectProps { label: string; value: AxisScale; onChange: (scale: AxisScale) => void }

function ScaleSelect({ label, value, onChange }: ScaleSelectProps) {
  return (
    <label className="flex items-center justify-between text-xs text-slate-300">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as AxisScale)}
        className="w-36 rounded border border-slate-700 bg-slate-950 px-2 py-1.5"
      >
        <option value="linear">Lineer</option>
        <option value="log10">Log10</option>
      </select>
    </label>
  )
}

// --- 2. Eğriler ---

function CurvesSection(props: ControlSidebarProps) {
  return (
    <Section title="Eğriler">
      <ul className="flex flex-col gap-1">
        {props.curves.map((curve) => (
          <li
            key={curve.id}
            className={`flex items-center gap-2 rounded px-2 py-1 ${curve.id === props.activeCurveId ? 'bg-slate-800' : ''}`}
          >
            <input
              type="radio"
              name="active-curve"
              aria-label={`${curve.name} eğrisini aktif yap`}
              checked={curve.id === props.activeCurveId}
              onChange={() => props.onSelectCurve(curve.id)}
              className="accent-cyan-400"
            />
            <input
              type="color"
              aria-label={`${curve.name} rengi`}
              value={curve.color_hex}
              onChange={(event) => props.onUpdateCurve(curve.id, { color_hex: event.target.value })}
              className="h-5 w-6 shrink-0 cursor-pointer bg-transparent"
            />
            <input
              type="text"
              aria-label="Eğri adı"
              value={curve.name}
              onChange={(event) => props.onUpdateCurve(curve.id, { name: event.target.value })}
              className="min-w-0 flex-1 rounded bg-transparent px-1 py-0.5 text-xs hover:bg-slate-950 focus:bg-slate-950"
            />
            <span className="num text-xs text-slate-400" title="Nokta sayısı">{curve.points.length}</span>
            <button
              type="button"
              aria-label={curve.visible ? `${curve.name} eğrisini gizle` : `${curve.name} eğrisini göster`}
              onClick={() => props.onUpdateCurve(curve.id, { visible: !curve.visible })}
              className="text-slate-400 hover:text-white"
            >
              {curve.visible ? <Eye size={15} /> : <EyeOff size={15} />}
            </button>
            <button
              type="button"
              aria-label={`${curve.name} eğrisini sil`}
              disabled={props.curves.length === 1}
              onClick={() => props.onDeleteCurve(curve.id)}
              className="text-slate-400 hover:text-rose-400 disabled:opacity-30"
            >
              <Trash2 size={15} />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={props.onAddCurve} className={BUTTON_STYLE}>
        <Plus size={14} />
        Eğri Ekle
      </button>
    </Section>
  )
}

// --- 3. Otomatik algılama ---

function TraceSection(props: ControlSidebarProps) {
  const { settings, onSettingsChange, isTracing } = props
  const hasImage = props.imageElement !== null

  return (
    <Section title="Otomatik Algılama">
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={!hasImage}
          aria-pressed={props.isPickingColor}
          onClick={props.onPickColor}
          className={`${BUTTON_STYLE} flex-1 ${props.isPickingColor ? 'text-cyan-300' : ''}`}
        >
          <Pipette size={14} />
          Görselden Renk Seç
        </button>
        <span
          className="size-7 rounded border border-slate-700"
          style={{ backgroundColor: settings.target?.hex ?? 'transparent' }}
        />
        <span className="num w-16 text-xs text-slate-400">{settings.target?.hex ?? 'Seçilmedi'}</span>
      </div>

      <button
        type="button"
        disabled={!hasImage || !settings.target || isTracing}
        onClick={props.onAutoTrace}
        className="flex items-center justify-center gap-2 rounded-md bg-emerald-400 py-2 text-xs font-medium text-slate-950 hover:bg-emerald-300 disabled:opacity-40"
      >
        {isTracing ? <LoaderCircle size={15} className="animate-spin" /> : <WandSparkles size={15} />}
        {isTracing ? 'Çıkarılıyor…' : 'Otomatik Eğri Çıkar'}
      </button>

      <details>
        <summary className="cursor-pointer text-xs text-slate-300 hover:text-white">Gelişmiş ayarlar</summary>
        <div className="mt-3 flex flex-col gap-3">
          <Slider label="Tolerans" min={5} max={80} value={settings.tolerance}
            onChange={(tolerance) => onSettingsChange({ tolerance })} />
          <Slider label="Örnek sayısı" min={10} max={250} value={settings.numSamples}
            onChange={(numSamples) => onSettingsChange({ numSamples })} />
          <Toggle label="Grid Temizle" checked={settings.removeGrid}
            onChange={(removeGrid) => onSettingsChange({ removeGrid })} />
          <Toggle label="Sadece eksenlerin içini tara" checked={settings.insideAxesOnly}
            onChange={(insideAxesOnly) => onSettingsChange({ insideAxesOnly })} />
          <Toggle label="Maskeyi Önizle" checked={settings.showMask}
            onChange={(showMask) => onSettingsChange({ showMask })} />
          <Toggle label="Snap-to-Curve" checked={settings.snapEnabled}
            onChange={(snapEnabled) => onSettingsChange({ snapEnabled })} />
        </div>
      </details>
    </Section>
  )
}

// --- Küçük ortak parçalar ---

const BUTTON_STYLE =
  'flex items-center justify-center gap-1.5 rounded-md border border-slate-700 px-2 py-1.5 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-40'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-slate-800 p-4">
      <h2 className="text-sm font-medium">{title}</h2>
      {children}
    </section>
  )
}

interface SliderProps { label: string; min: number; max: number; value: number; onChange: (value: number) => void }

function Slider({ label, min, max, value, onChange }: SliderProps) {
  return (
    <label className="flex flex-col gap-1 text-xs text-slate-300">
      <span className="flex justify-between">
        {label}
        <span className="num">{value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="accent-cyan-400"
      />
    </label>
  )
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between text-xs text-slate-300">
      {label}
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 accent-cyan-400"
      />
    </label>
  )
}
