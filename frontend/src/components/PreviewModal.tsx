// GEÇİCİ: Asıl bileşeni Kişi 3 yazacak.
import type { PreviewModalProps } from '../types/api'

export default function PreviewModal({ isOpen, onClose }: PreviewModalProps) {
  if (!isOpen) return null
  return (
    <div role="dialog" className="fixed inset-0 grid place-items-center bg-black/60">
      <button onClick={onClose} className="rounded bg-slate-800 p-6 text-sm">Önizleme (Kişi 3). Kapat</button>
    </div>
  )
}
