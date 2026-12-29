import { Check, FileSpreadsheet, ImageUp } from 'lucide-react'
import type { AxisScale, CalibrationConfig, InteractionMode } from '../types/api'
import { IMAGE_TYPES, PRIMARY_BUTTON, SECONDARY_BUTTON } from '../utils/styles'
import FileButton from './FileButton'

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
  calibration: CalibrationConfig
  isCalibrated: boolean
  calibrationError: string | null
  pointCount: number
  mode: InteractionMode
  isBusy: boolean
  onUploadImage: (file: File) => void
  onLoadSample: () => void
  onModeChange: (mode: InteractionMode) => void
  onScaleChange: (axis: 'x_scale' | 'y_scale', scale: AxisScale) => void
  onRestartAxes: () => void
  onAddCurve: () => void
  onDownload: () => void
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
    <section aria-label="Adım rehberi" className="shrink-0 border-b border-slate-800 bg-slate-900 px-5 py-4">
      <StepList current={step} />
      <div className="mt-3 flex min-h-14 flex-wrap items-center gap-x-4 gap-y-3">
        {step === 1 && <AxisStep {...props} />}
        {step === 2 && <CurveStep {...props} />}
        {step === 3 && <ResultStep {...props} />}
      </div>
    </section>
  )
}

function StepList({ current }: { current: number }) {
  return (
    <ol className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
      {STEPS.map((label, index) => (
        <li
          key={label}
          aria-current={index === current ? 'step' : undefined}
          className={`flex items-center gap-1.5 ${
            index === current ? 'font-medium text-cyan-300' : index < current ? 'text-emerald-400' : 'text-slate-500'
          }`}
        >
          {index < current ? <Check size={13} /> : `${index + 1}.`}
          {label}
        </li>
      ))}
    </ol>
  )
}

// Sıradaki işin başlığı ve kısa açıklaması
function Instruction({ title, text }: { title: string; text: string }) {
  return (
    <div className="min-w-60 flex-1">
      <h2 className="text-base font-semibold text-slate-50">{title}</h2>
      <p className="mt-0.5 text-sm text-slate-400">{text}</p>
    </div>
  )
}

// --- 1. Resmi yükle (açılış ekranı) ---

function WelcomeStep(props: StepGuideProps) {
  return (
    <section aria-label="Adım rehberi" className="flex flex-1 flex-col items-center justify-center gap-8 p-6 text-center">
      <div>
        <h2 className="text-2xl font-semibold">Grafik resmini sayılara çevir</h2>
        <p className="mt-2 text-slate-400">Başlamak için grafiğin resmini seç veya buraya sürükle.</p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <FileButton
          accept={IMAGE_TYPES}
          disabled={props.isBusy}
          className={PRIMARY_BUTTON}
          tip="Bilgisayarından PNG, JPG, TIFF veya PDF dosyası seçersin."
          onSelect={props.onUploadImage}
        >
          <ImageUp size={18} />
          {props.isBusy ? 'Yükleniyor…' : 'Resim Seç'}
        </FileButton>
        <button
          type="button"
          disabled={props.isBusy}
          data-tip="Elinde resim yoksa hazır bir sinüs grafiğiyle programı denersin."
          onClick={props.onLoadSample}
          className={`${SECONDARY_BUTTON} px-4 text-sm`}
        >
          Örnek grafikle dene
        </button>
      </div>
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
      <fieldset className="flex flex-col gap-1.5 text-xs text-slate-300">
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
      <path d="M12 4V44H68" fill="none" strokeWidth="2" className="stroke-slate-500" />
      <path d="M14 40C28 38 34 14 62 12" fill="none" strokeWidth="2" className="stroke-slate-700" />
      {points.map(({ x, y }, index) => (
        <circle
          key={index}
          cx={x}
          cy={y}
          r={index === activeIndex ? 6 : 4}
          className={
            index === activeIndex ? 'animate-pulse fill-red-500' : index < activeIndex ? 'fill-emerald-400' : 'fill-slate-600'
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
        className="size-4 accent-cyan-400"
      />
      {axis} ekseni 1, 10, 100 diye artıyor
    </label>
  )
}

// --- 3. Çizgiyi seç ---

function CurveStep({ mode, isBusy, pointCount, onModeChange }: StepGuideProps) {
  if (isBusy) return <Instruction title="Çizgi çıkarılıyor…" text="Program bu renkteki noktaları arıyor." />
  return (
    <>
      <Instruction
        title="Sayılara çevirmek istediğin çizginin üstüne tıkla"
        text="Program aynı renkteki bütün noktaları kendisi bulur."
      />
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

function ResultStep({ pointCount, onDownload, onAddCurve, onModeChange }: StepGuideProps) {
  return (
    <>
      <Instruction
        title={`Bitti! ${pointCount} noktanın değeri hazır`}
        text="Değerler sağdaki tabloda, CSV ve JSON indirme de onun altında. Yanlış duran noktayı sürükleyebilirsin."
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
    </>
  )
}
