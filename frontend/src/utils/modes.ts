import { Crosshair, Eraser, Hand, Pipette, Plus } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { InteractionMode } from '../types/api'

// Sıra, klavyedeki 1-5 kısayollarıyla aynı
export const MODES: { mode: InteractionMode; label: string; tip: string; icon: LucideIcon }[] = [
  { mode: 'pan', label: 'Kaydır', tip: 'Grafiği tutup sürükler. Fare tekerleğiyle yakınlaştırabilirsin. (1)', icon: Hand },
  { mode: 'calibrate', label: 'Eksen noktası', tip: 'Eksende değerini bildiğin bir yere tıklayıp o değeri girersin. (2)', icon: Crosshair },
  { mode: 'manual_point', label: 'Nokta ekle', tip: 'Tıkladığın yere elle nokta koyar. Program bir yeri atladıysa kullan. (3)', icon: Plus },
  { mode: 'color_pick', label: 'Çizgi seç', tip: 'Tıkladığın çizginin bütün noktalarını kendisi bulur. (4)', icon: Pipette },
  { mode: 'erase', label: 'Nokta sil', tip: 'Tıkladığın noktayı siler. Yanlış çıkan noktalar için kullan. (5)', icon: Eraser },
]
