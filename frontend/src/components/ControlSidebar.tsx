import { Eye, EyeOff, Pipette, Plus, Trash2 } from 'lucide-react'
import type { AxisScale, BGR, CalibrationConfig, CurveSeries } from '../types/api'
import { useCursorPosition } from '../utils/cursorStore'
import { formatNumber, LOW_CONFIDENCE, pixelToReal } from '../utils/project'
import MagnifierLoupe from './MagnifierLoupe'

// Seçilen çizginin görseldeki rengi
export interface LineColor { bgr: BGR; hex: string }

// Otomatik algılama ayarları
export interface TraceSettings {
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
  lineColor: LineColor | null
  confidences: Record<string, number>
  isPickingColor: boolean
  onScaleChange: (axis: 'x_scale' | 'y_scale', scale: AxisScale) => void
  onClearAxes: () => void
  onSelectCurve: (curveId: string) => void
  onAddCurve: () => void
  onUpdateCurve: (curveId: string, changes: Partial<CurveSeries>) => void
  onDeleteCurve: (curveId: string) => void
  onSettingsChange: (changes: Partial<TraceSettings>) => void
  onPickColor: () => void
}

export default function ControlSidebar(props: ControlSidebarProps) {
  return (
    <aside className="flex w-[280px] shrink-0 flex-col overflow-y-auto border-r border-line bg-panel">
      <Section title="Büyüteç" tip="Farenin altındaki yeri 5 kat büyütür ve değerini gösterir.">
        <CursorReadout imageElement={props.imageElement} matrix={props.matrix} calibration={props.calibration} />
      </Section>
      <CurvesSection {...props} />
      <CalibrationSection {...props} />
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
    <div className="flex flex-col items-center gap-3">
      <MagnifierLoupe imageElement={imageElement} cursorPx={px} cursorPy={py} />
      <dl className="num grid w-full grid-cols-[auto_1fr_1fr] gap-x-3 gap-y-1 text-right text-sm">
        <dt className="text-left font-sans text-muted">Piksel</dt>
        <dd>{isOnImage ? px.toFixed(1) : '–'}</dd>
        <dd>{isOnImage ? py.toFixed(1) : '–'}</dd>
        <dt className="text-left font-sans text-muted">Gerçek</dt>
        <dd className="text-accent">{real ? formatNumber(real.x) : '–'}</dd>
        <dd className="text-accent">{real ? formatNumber(real.y) : '–'}</dd>
      </dl>
    </div>
  )
}

// --- Eksenler ---

function CalibrationSection(props: ControlSidebarProps) {
  const { calibration, matrix, rmsError, calibrationError } = props
  const pointCount = calibration.axis_points.length

  let status = `${pointCount}/3 eksen noktası`
  let statusColor = 'text-muted'
  if (calibrationError) {
    status = calibrationError
    statusColor = 'text-warning'
  } else if (matrix) {
    status = `Eksenler tamam, sapma ${rmsError?.toFixed(2)} piksel`
    statusColor = 'text-accent'
  }

  return (
    <Section title="Eksenler" tip="Eksen türünü seçer, girdiğin noktaları sıfırlarsın.">
      <ScaleSelect label="X ekseni" value={calibration.x_scale} onChange={(s) => props.onScaleChange('x_scale', s)} />
      <ScaleSelect label="Y ekseni" value={calibration.y_scale} onChange={(s) => props.onScaleChange('y_scale', s)} />
      <p role="status" className={`text-sm ${statusColor}`}>{status}</p>
      <button type="button" data-tip="Üç eksen noktasını siler, yeniden seçersin." disabled={pointCount === 0} onClick={props.onClearAxes} className={BUTTON_STYLE}>
        <Trash2 size={14} />
        Eksenleri temizle
      </button>
    </Section>
  )
}

interface ScaleSelectProps { label: string; value: AxisScale; onChange: (scale: AxisScale) => void }

function ScaleSelect({ label, value, onChange }: ScaleSelectProps) {
  return (
    <label
      data-tip="Eksendeki sayılar 1, 10, 100 diye katlanıyorsa log10, eşit aralıkla artıyorsa lineer seç."
      className="flex items-center justify-between text-sm text-ink"
    >
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as AxisScale)}
        className="w-44 rounded border border-line bg-paper px-2 py-1.5"
      >
        <option value="linear">Eşit artıyor (lineer)</option>
        <option value="log10">1, 10, 100 (log10)</option>
      </select>
    </label>
  )
}

// --- Çizgiler ---

function CurvesSection(props: ControlSidebarProps) {
  return (
    <Section title="Çizgiler" isOpen tip="Grafikteki her çizgi burada listelenir. Adını ve rengini değiştirebilirsin.">
      <ul className="flex flex-col gap-1">
        {props.curves.map((curve) => (
          <li
            key={curve.id}
            className={`flex items-center gap-2 rounded px-2 py-1 ${curve.id === props.activeCurveId ? 'bg-soft' : ''}`}
          >
            <input
              type="radio"
              name="active-curve"
              data-tip="Üzerinde çalıştığın çizgiyi seçer."
              aria-label={`${curve.name} çizgisini seç`}
              checked={curve.id === props.activeCurveId}
              onChange={() => props.onSelectCurve(curve.id)}
              className="accent-accent"
            />
            <input
              type="color"
              data-tip="Noktaların ekrandaki rengini değiştirir."
              aria-label={`${curve.name} rengi`}
              value={curve.color_hex}
              onChange={(event) => props.onUpdateCurve(curve.id, { color_hex: event.target.value })}
              className="h-5 w-6 shrink-0 cursor-pointer bg-transparent"
            />
            <input
              type="text"
              data-tip="Tıklayıp adını değiştirebilirsin."
              aria-label="Çizgi adı"
              value={curve.name}
              onChange={(event) => props.onUpdateCurve(curve.id, { name: event.target.value })}
              className="min-w-0 flex-1 rounded bg-transparent px-1 py-0.5 text-sm hover:bg-paper focus:bg-paper"
            />
            {curve.id in props.confidences && curve.points.some((point) => point.is_auto) && (
              <span
                data-tip="Güven puanı: çizginin ne kadarı resimde net görüldü. Düşükse noktaları kontrol et."
                className={`num text-sm ${props.confidences[curve.id] < LOW_CONFIDENCE ? 'text-warning' : 'text-accent'}`}
              >
                %{props.confidences[curve.id]}
              </span>
            )}
            <span className="num text-sm text-muted" data-tip="Bu çizgideki nokta sayısı.">{curve.points.length}</span>
            <button
              type="button"
              data-tip="Çizginin noktalarını gizler veya gösterir."
              aria-label={curve.visible ? `${curve.name} çizgisini gizle` : `${curve.name} çizgisini göster`}
              onClick={() => props.onUpdateCurve(curve.id, { visible: !curve.visible })}
              className="text-muted hover:text-ink"
            >
              {curve.visible ? <Eye size={15} /> : <EyeOff size={15} />}
            </button>
            <button
              type="button"
              data-tip="Çizgiyi ve noktalarını siler."
              aria-label={`${curve.name} çizgisini sil`}
              disabled={props.curves.length === 1}
              onClick={() => props.onDeleteCurve(curve.id)}
              className="text-muted hover:text-danger disabled:opacity-30"
            >
              <Trash2 size={15} />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" data-tip="Grafikteki başka bir çizgi için yeni kayıt açar." onClick={props.onAddCurve} className={BUTTON_STYLE}>
        <Plus size={14} />
        Çizgi ekle
      </button>
    </Section>
  )
}

// --- İnce ayarlar ---

function TraceSection(props: ControlSidebarProps) {
  const { settings, lineColor, onSettingsChange } = props
  const hasImage = props.imageElement !== null

  return (
    <Section title="İnce ayarlar" tip="Çizgi eksik veya hatalı çıktıysa buradan düzeltmeyi dene.">
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={!hasImage}
          data-tip="Basıp grafikteki çizgiye tıkla, noktaları yeniden bulunur."
          aria-pressed={props.isPickingColor}
          onClick={props.onPickColor}
          className={`${BUTTON_STYLE} flex-1 ${props.isPickingColor ? 'text-accent' : ''}`}
        >
          <Pipette size={14} />
          Çizgiyi seç
        </button>
        <span
          className="size-7 rounded border border-line"
          style={{ backgroundColor: lineColor?.hex ?? 'transparent' }}
        />
        <span className="num w-16 text-sm text-muted">{lineColor?.hex ?? 'Seçilmedi'}</span>
      </div>

      <p className="text-sm text-muted">
        {lineColor ? 'Ayarı değiştirince noktalar hemen yenilenir.' : 'Önce çizgiyi seç, sonra ayarlar noktalara uygulanır.'}
      </p>

      <Slider label="Renk toleransı" tip="Çizgi eksik çıktıysa artır. Başka renkler karıştıysa azalt." min={5} max={80} value={settings.tolerance}
        onChange={(tolerance) => onSettingsChange({ tolerance })} />
      <Slider label="Nokta sayısı" tip="Çizgi üzerinde en fazla kaç nokta bulunacağını belirler." min={10} max={250} value={settings.numSamples}
        onChange={(numSamples) => onSettingsChange({ numSamples })} />
      <Toggle label="Kareli zemini yok say" tip="Arka plandaki kareleri siler, noktalar karelere kaymaz. Soluk çizgin de silindiyse kapat." checked={settings.removeGrid}
        onChange={(removeGrid) => onSettingsChange({ removeGrid })} />
      <Toggle label="Sadece eksenlerin içine bak" tip="Başlık veya açıklama kutusundaki aynı renkler karışıyorsa aç." checked={settings.insideAxesOnly}
        onChange={(insideAxesOnly) => onSettingsChange({ insideAxesOnly })} />
      <Toggle label="Bulunan rengi göster" tip="Programın çizgi olarak gördüğü yerleri grafiğin üstünde boyar." checked={settings.showMask}
        onChange={(showMask) => onSettingsChange({ showMask })} />
      <Toggle label="Noktayı çizgiye yapıştır" tip="Elle eklediğin nokta en yakın çizginin üstüne kayar." checked={settings.snapEnabled}
        onChange={(snapEnabled) => onSettingsChange({ snapEnabled })} />
    </Section>
  )
}

// --- Küçük ortak parçalar ---

const BUTTON_STYLE =
  'flex items-center justify-center gap-1.5 rounded-md border border-line px-2 py-1.5 text-sm text-ink hover:bg-soft disabled:opacity-40'

interface SectionProps { title: string; tip: string; isOpen?: boolean; children: React.ReactNode }

// Başlığına tıklayınca açılıp kapanan bölüm
function Section({ title, tip, isOpen = false, children }: SectionProps) {
  return (
    <details open={isOpen} className="border-b border-line">
      <summary data-tip={tip} className="cursor-pointer px-4 py-3 text-base font-medium hover:bg-soft">{title}</summary>
      <div className="flex flex-col gap-3 px-4 pt-1 pb-4">{children}</div>
    </details>
  )
}

interface SliderProps { label: string; tip: string; min: number; max: number; value: number; onChange: (value: number) => void }

function Slider({ label, tip, min, max, value, onChange }: SliderProps) {
  return (
    <label data-tip={tip} className="flex flex-col gap-1 text-sm text-ink">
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
        className="accent-accent"
      />
    </label>
  )
}

interface ToggleProps { label: string; tip: string; checked: boolean; onChange: (checked: boolean) => void }

function Toggle({ label, tip, checked, onChange }: ToggleProps) {
  return (
    <label data-tip={tip} className="flex cursor-pointer items-center justify-between text-sm text-ink">
      {label}
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 accent-accent"
      />
    </label>
  )
}
