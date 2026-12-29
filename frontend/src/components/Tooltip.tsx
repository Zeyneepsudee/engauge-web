import { useEffect, useState } from 'react'

const WIDTH = 240
const GAP = 8

interface Tip { text: string; left: number; top: number; isAbove: boolean }

// data-tip yazılı öğenin yerine göre balonun konumunu hesaplar
function createTip(element: Element): Tip {
  const box = element.getBoundingClientRect()
  const center = box.left + box.width / 2 - WIDTH / 2
  const isAbove = box.bottom > window.innerHeight - 120
  return {
    text: element.getAttribute('data-tip') ?? '',
    // Balon ekranın sağından veya solundan taşmasın
    left: Math.min(Math.max(center, GAP), window.innerWidth - WIDTH - GAP),
    top: isAbove ? box.top - GAP : box.bottom + GAP,
    isAbove,
  }
}

// Üzerine gelinen düğmenin ne işe yaradığını gösterir. Kullanım: <button data-tip="Açıklama">
export default function Tooltip() {
  const [tip, setTip] = useState<Tip | null>(null)

  useEffect(() => {
    function show(event: Event) {
      const element = (event.target as Element).closest('[data-tip]')
      // Klavyeyle gezinirken de çalışsın, fareyle tıklayınca tekrar açılmasın
      if (event.type === 'focusin' && !(event.target as Element).matches(':focus-visible')) return
      setTip(element ? createTip(element) : null)
    }
    const hide = () => setTip(null)

    document.addEventListener('pointerover', show)
    document.addEventListener('focusin', show)
    document.addEventListener('pointerdown', hide)
    document.addEventListener('scroll', hide, true)
    return () => {
      document.removeEventListener('pointerover', show)
      document.removeEventListener('focusin', show)
      document.removeEventListener('pointerdown', hide)
      document.removeEventListener('scroll', hide, true)
    }
  }, [])

  if (!tip) return null
  return (
    <div
      role="tooltip"
      style={{ left: tip.left, top: tip.top, width: WIDTH }}
      className={`pointer-events-none fixed z-[60] rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-center text-xs leading-relaxed text-slate-100 shadow-xl ${
        tip.isAbove ? '-translate-y-full' : ''
      }`}
    >
      {tip.text}
    </div>
  )
}
