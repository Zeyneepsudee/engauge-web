import { ArrowRight, Check, FileSpreadsheet, ImageUp, Wand2 } from 'lucide-react'
import type { AxisScale, CalibrationConfig, InteractionMode } from '../types/api'
import { IMAGE_TYPES, PRIMARY_BUTTON, SECONDARY_BUTTON } from '../utils/styles'
import { LOW_CONFIDENCE } from '../utils/project'
import FileButton from './FileButton'
import WelcomeAnimation from './WelcomeAnimation'

const STEPS = ['Resmi yükle', 'Eksenleri tanıt', 'Çizgiyi seç', 'Sonucu al']

// Üç eksen noktası için sırayla gösterilen yönergeler
const AXIS_GUIDES = [
  {
    title: 'İki eksenin birleştiği köşeye tıkla',
    text: 'Sol alttaki köşe. Açılan kutuya orada yazan X ve Y değerlerini gir.',
  },
  {
    title: 'Alttaki eksende, en sağdaki sayının hizasına tıkla',
    text: 'Örneğin orada 10 yazıyorsa X değerine 10 yaz. Y değeri köşedekiyle aynıdır.',
  },
  {
    title: 'Soldaki eksende, en üstteki sayının hizasına tıkla',
    text: 'Örneğin orada 30 yazıyorsa Y değerine 30 yaz. X değeri köşedekiyle aynıdır.',
  },
]

interface StepGuideProps {
  hasImage: boolean
  onReturn: (() => void) | null // dönülecek çalışma yoksa null
  calibration: CalibrationConfig
  isCalibrated: boolean
  calibrationError: string | null
  pointCount: number
  confidence: number | null // otomatik bulunmadıysa null
  mode: InteractionMode
  isBusy: boolean
  onUploadImage: (file: File) => void
  onLoadSample: () => void
  onModeChange: (mode: InteractionMode) => void
  onScaleChange: (axis: 'x_scale' | 'y_scale', scale: AxisScale) => void
  onRestartAxes: () => void
  onAddCurve: () => void
  onFindCurves: () => void
  onDownload: () => void
  onNextGraph: (() => void) | null // PDF'te sırada grafik yoksa null
}

// Kullanıcının hangi adımda olduğunu projenin durumundan bulur (0'dan başlar)
function findCurrentStep(props: StepGuideProps): number {
  if (!props.hasImage) return 0
  if (!props.isCalibrated) return 1
  return props.pointCount === 0 || props.mode === 'color_pick' ? 2 : 3
}

export default function StepGuide(props: StepGuideProps) {
  const step = findCurrentStep(props)
  if (step === 0) return <WelcomeStep {...props} />

  return (
    <section aria-label="Adım rehberi" className="shrink-0 border-b border-line bg-panel px-5 py-3">
      <StepList current={step} isCompact />
      <div className="mt-2 flex min-h-12 flex-wrap items-center gap-x-4 gap-y-3">
        {step === 1 && <AxisStep {...props} />}
        {step === 2 && <CurveStep {...props} />}
        {step === 3 && <ResultStep {...props} />}
      </div>
    </section>
  )
}

// Numaralı adımlar. isCompact: yer kaplamasın diye sadece sıradaki adımın adı yazar
function StepList({ current, isCompact = false }: { current: number; isCompact?: boolean }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      {STEPS.map((label, index) => (
        <li
          key={label}
          aria-current={index === current ? 'step' : undefined}
          className={`flex items-center gap-2 ${index === current ? 'font-semibold' : 'text-muted'}`}
        >
          {index > 0 && <span className={`h-0.5 w-5 ${index <= current ? 'bg-accent' : 'bg-line'}`} />}
          <span className={`flex size-6 items-center justify-center rounded-full text-xs font-semibold ${getStepColor(index, current)}`}>
            {index < current ? <Check size={14} strokeWidth={3} /> : index + 1}
          </span>
          {isCompact && index !== current ? <span className="sr-only">{label}</span> : label}
        </li>
      ))}
    </ol>
  )
}

function getStepColor(index: number, current: number): string {
  if (index < current) return 'bg-accent/15 text-accent'
  return index === current ? 'bg-accent text-white' : 'bg-soft text-muted'
}

// Sıradaki işin başlığı ve kısa açıklaması
function Instruction({ title, text }: { title: string; text: string }) {
  return (
    <div className="min-w-60 flex-1">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="mt-0.5 text-base text-muted">{text}</p>
    </div>
  )
}

// --- 1. Resmi yükle (açılış ekranı) ---

function WelcomeStep(props: StepGuideProps) {
  return (
    <section aria-label="Adım rehberi" className="flex flex-1 flex-wrap items-center justify-center gap-x-12 gap-y-8 overflow-y-auto p-8">
      <div className="max-w-sm">
        <h2 className="text-5xl leading-tight font-bold">Grafik resmini sayılara çevir</h2>
        <p className="mt-4 mb-7 text-lg text-muted">Grafiğin resmini ya da içinde grafikler olan bir PDF'i seç veya buraya sürükle.</p>
        <div className="flex flex-wrap gap-3">
          <FileButton
            accept={IMAGE_TYPES}
            disabled={props.isBusy}
            className={PRIMARY_BUTTON}
            tip="PNG, JPG, TIFF veya PDF seçersin. PDF'teki bütün grafikleri program kendisi bulur."
            onSelect={props.onUploadImage}
          >
            <ImageUp size={18} />
            {props.isBusy ? 'Yükleniyor…' : 'Dosya Seç'}
          </FileButton>
          <button
            type="button"
            disabled={props.isBusy}
            data-tip="Elinde resim yoksa hazır bir sinüs grafiğiyle programı denersin."
            onClick={props.onLoadSample}
            className={`${SECONDARY_BUTTON} px-4 text-base`}
          >
            Örnek grafikle dene
          </button>
          {props.onReturn && (
            <button
              type="button"
              data-tip="Yeni dosya açmadan önceki çalışmana geri dönersin."
              onClick={props.onReturn}
              className={`${SECONDARY_BUTTON} px-4 text-base`}
            >
              Kaldığım yere dön
            </button>
          )}
        </div>
      </div>
      <WelcomeAnimation />
      <StepList current={0} />
    </section>
  )
}

// --- 2. Eksenleri tanıt ---

function AxisStep(props: StepGuideProps) {
  const { calibration, calibrationError, mode } = props
  const count = calibration.axis_points.length

  if (calibrationError) {
    return (
      <>
        <Instruction title="Noktalarda bir sorun var" text={calibrationError} />
        <button type="button" onClick={props.onRestartAxes} className={PRIMARY_BUTTON}>Noktaları baştan seç</button>
      </>
    )
  }
  // Üç nokta girildi, sunucudan kalibrasyon sonucu bekleniyor
  if (count >= AXIS_GUIDES.length) return <Instruction title="Hesaplanıyor…" text="Eksen değerleri işleniyor." />

  return (
    <>
      <AxisDrawing activeIndex={count} />
      <Instruction {...AXIS_GUIDES[count]} />
      {mode !== 'calibrate' && (
        <button type="button" onClick={() => props.onModeChange('calibrate')} className={PRIMARY_BUTTON}>
          Nokta seçmeye devam et
        </button>
      )}
      <fieldset className="flex flex-col gap-1.5 text-sm">
        <LogCheckbox axis="X" scale={calibration.x_scale} onChange={(scale) => props.onScaleChange('x_scale', scale)} />
        <LogCheckbox axis="Y" scale={calibration.y_scale} onChange={(scale) => props.onScaleChange('y_scale', scale)} />
      </fieldset>
      {count > 0 && (
        <button
          type="button"
          data-tip="Girdiğin eksen noktalarını siler, ilk köşeden yeniden başlarsın."
          onClick={props.onRestartAxes}
          className={SECONDARY_BUTTON}
        >
          Baştan başla
        </button>
      )}
    </>
  )
}

// Nereye tıklanacağını gösteren küçük çizim: sıradaki nokta yanıp söner
function AxisDrawing({ activeIndex }: { activeIndex: number }) {
  const points = [{ x: 12, y: 44 }, { x: 60, y: 44 }, { x: 12, y: 8 }]
  return (
    <svg width="72" height="56" viewBox="0 0 72 56" aria-hidden="true" className="shrink-0">
      <path d="M12 4V44H68" fill="none" strokeWidth="2" className="stroke-ink" />
      <path d="M14 40C28 38 34 14 62 12" fill="none" strokeWidth="2" className="stroke-line" />
      {points.map(({ x, y }, index) => (
        <circle
          key={index}
          cx={x}
          cy={y}
          r={index === activeIndex ? 6 : 4}
          className={
            index === activeIndex ? 'animate-pulse fill-danger' : index < activeIndex ? 'fill-accent' : 'fill-line'
          }
        />
      ))}
    </svg>
  )
}

interface LogCheckboxProps { axis: string; scale: AxisScale; onChange: (scale: AxisScale) => void }

function LogCheckbox({ axis, scale, onChange }: LogCheckboxProps) {
  return (
    <label
      data-tip={`${axis} eksenindeki sayılar 1, 10, 100, 1000 diye katlanarak artıyorsa işaretle. 0, 5, 10 gibi eşit artıyorsa boş bırak.`}
      className="flex cursor-pointer items-center gap-2"
    >
      <input
        type="checkbox"
        checked={scale === 'log10'}
        onChange={(event) => onChange(event.target.checked ? 'log10' : 'linear')}
        className="size-4 accent-accent"
      />
      {axis} ekseni 1, 10, 100 diye artıyor
    </label>
  )
}

// --- 3. Çizgiyi seç ---

function CurveStep({ mode, isBusy, pointCount, onModeChange, onFindCurves }: StepGuideProps) {
  if (isBusy) return <Instruction title="Çizgi çıkarılıyor…" text="Program noktaları arıyor." />
  return (
    <>
      <Instruction
        title="Sayılara çevirmek istediğin çizginin üstüne tıkla"
        text="Ya da bütün renkli çizgileri program tek seferde bulsun."
      />
      <button
        type="button"
        data-tip="Grafikteki bütün renkli çizgileri kendisi bulur. Siyah veya gri çizgi için çizginin üstüne tıkla."
        onClick={onFindCurves}
        className={PRIMARY_BUTTON}
      >
        <Wand2 size={16} />
        Bütün çizgileri bul
      </button>
      {mode !== 'color_pick' && (
        <button type="button" onClick={() => onModeChange('color_pick')} className={PRIMARY_BUTTON}>Çizgi seç</button>
      )}
      {mode === 'color_pick' && pointCount > 0 && (
        <button type="button" onClick={() => onModeChange('pan')} className={SECONDARY_BUTTON}>Vazgeç</button>
      )}
    </>
  )
}

// --- 4. Sonucu al ---

// Güven puanını kullanıcının anlayacağı cümleye çevirir
function describeConfidence(confidence: number | null): string {
  if (confidence === null) return ''
  if (confidence < LOW_CONFIDENCE) return `Güven puanı %${confidence}: noktalar yanlış olabilir, kontrol et. `
  return `Güven puanı %${confidence}. `
}

function ResultStep({ pointCount, confidence, onDownload, onAddCurve, onModeChange, onNextGraph }: StepGuideProps) {
  return (
    <>
      <Instruction
        title={`Bitti! ${pointCount} noktanın değeri hazır`}
        text={`${describeConfidence(confidence)}Yanlış duran noktayı tutup sürükleyebilirsin.`}
      />
      <button
        type="button"
        data-tip="Bütün çizgilerin X ve Y değerlerini Excel dosyası olarak indirir."
        onClick={onDownload}
        className={PRIMARY_BUTTON}
      >
        <FileSpreadsheet size={16} />
        Excel indir
      </button>
      <button
        type="button"
        data-tip="Grafikte birden fazla çizgi varsa sıradakini seçersin. İlk çizgi silinmez."
        onClick={onAddCurve}
        className={SECONDARY_BUTTON}
      >
        Başka çizgi ekle
      </button>
      <button
        type="button"
        data-tip="Yanlış çizgi çıktıysa doğru çizgiye tıklarsın, bulunan noktalar yenilenir."
        onClick={() => onModeChange('color_pick')}
        className={SECONDARY_BUTTON}
      >
        Çizgiyi yeniden seç
      </button>
      {onNextGraph && (
        <button
          type="button"
          data-tip="Bu grafiği saklar, PDF'teki sıradaki grafiği açar."
          onClick={onNextGraph}
          className={SECONDARY_BUTTON}
        >
          Sıradaki grafik
          <ArrowRight size={16} />
        </button>
      )}
    </>
  )
}
