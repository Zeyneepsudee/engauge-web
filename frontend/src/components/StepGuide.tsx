import { Check } from 'lucide-react'
import type { InteractionMode } from '../types/api'

const STEPS = ['Görsel yükle', 'Eksenleri seç', 'Rengi seç', 'Eğriyi çıkar', 'İndir']

interface StepGuideProps {
  hasImage: boolean
  axisPointCount: number
  isCalibrated: boolean
  calibrationError: string | null
  hasColor: boolean
  hasPoints: boolean
  mode: InteractionMode
  isBusy: boolean
  onLoadSample: () => void
  onModeChange: (mode: InteractionMode) => void
  onAutoTrace: () => void
  onOpenPreview: () => void
}

// Kullanıcının hangi adımda olduğunu projenin durumundan bulur (0'dan başlar)
function findCurrentStep(props: StepGuideProps): number {
  if (!props.hasImage) return 0
  if (!props.isCalibrated) return 1
  if (props.hasPoints) return 4
  return props.hasColor ? 3 : 2
}

// Adımın açıklaması ve varsa düğmesi
function getStepContent(step: number, props: StepGuideProps) {
  switch (step) {
    case 0:
      return {
        text: 'Grafiğinin görselini yükle veya buraya sürükle. Elinde görsel yoksa hazır örneği kullan.',
        button: { label: 'Örnek grafikle dene', onClick: props.onLoadSample },
      }
    case 1:
      return {
        text: props.calibrationError
          ?? `Değerini bildiğin 3 noktaya tıkla ve değerlerini yaz: köşe, X ekseninin ucu, Y ekseninin ucu (${props.axisPointCount}/3).`,
        button: props.mode === 'calibrate'
          ? null
          : { label: 'Eksen noktası seç', onClick: () => props.onModeChange('calibrate') },
      }
    case 2:
      return {
        text: 'Çıkarmak istediğin eğrinin üzerine tıkla, rengini alalım.',
        button: props.mode === 'color_pick'
          ? null
          : { label: 'Renk seç', onClick: () => props.onModeChange('color_pick') },
      }
    case 3:
      return {
        text: 'Renk hazır. Bu renkteki eğrinin noktalarını otomatik çıkar.',
        button: { label: 'Eğriyi çıkar', onClick: props.onAutoTrace },
      }
    default:
      return {
        text: 'Noktalar hazır. Sağ panelden indir. Başka eğri varsa sol panelden "Eğri Ekle" de.',
        button: { label: 'Sonucu gör', onClick: props.onOpenPreview },
      }
  }
}

// Sıradaki adımı gösteren rehber çubuğu
export default function StepGuide(props: StepGuideProps) {
  const current = findCurrentStep(props)
  const { text, button } = getStepContent(current, props)

  return (
    <section aria-label="Adım rehberi" className="shrink-0 border-b border-slate-800 bg-slate-900 px-4 py-3">
      <ol className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
        {STEPS.map((label, index) => (
          <li
            key={label}
            aria-current={index === current ? 'step' : undefined}
            className={`flex items-center gap-1.5 whitespace-nowrap ${
              index === current ? 'font-medium text-cyan-300' : index < current ? 'text-emerald-400' : 'text-slate-400'
            }`}
          >
            <span className="grid size-5 place-items-center rounded-full border border-current">
              {index < current ? <Check size={12} /> : index + 1}
            </span>
            {label}
          </li>
        ))}
      </ol>

      <div className="mt-2 flex min-h-8 items-center justify-between gap-4">
        <p className="text-sm text-slate-200">{text}</p>
        {button && (
          <button
            type="button"
            disabled={props.isBusy}
            onClick={button.onClick}
            className="shrink-0 rounded-md bg-cyan-400 px-3 py-1.5 text-xs font-medium text-slate-950 hover:bg-cyan-300 disabled:opacity-40"
          >
            {button.label}
          </button>
        )}
      </div>
    </section>
  )
}
