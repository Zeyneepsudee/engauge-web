import { useEffect, useState } from 'react'
import { getErrorMessage, previewMask } from '../api/client'
import type { LineColor, TraceSettings } from '../components/ControlSidebar'
import type { ShowToast } from './useToasts'

const REQUEST_DELAY_MS = 150

// Maske önizlemesi açıkken renk veya ayar değiştikçe maskeyi yeniler
export function useMaskPreview(
  imageId: string | null, target: LineColor | null, settings: TraceSettings, showToast: ShowToast,
): string | null {
  const [mask, setMask] = useState<{ imageId: string; png: string } | null>(null)
  const { tolerance, removeGrid, showMask } = settings

  useEffect(() => {
    if (!imageId || !target || !showMask) return
    let isStale = false

    const timer = setTimeout(async () => {
      try {
        const png = await previewMask({
          image_id: imageId, target_bgr: target.bgr, tolerance, remove_grid: removeGrid,
        })
        if (!isStale) setMask({ imageId, png })
      } catch (error) {
        if (!isStale) showToast('error', getErrorMessage(error))
      }
    }, REQUEST_DELAY_MS)

    return () => {
      isStale = true
      clearTimeout(timer)
    }
  }, [imageId, target, tolerance, removeGrid, showMask, showToast])

  // Eski görselin maskesi yeni görselin üstünde görünmesin
  return showMask && target && mask?.imageId === imageId ? mask.png : null
}
