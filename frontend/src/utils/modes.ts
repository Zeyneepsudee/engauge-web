import { Crosshair, Eraser, Hand, Pipette, Plus } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { InteractionMode } from '../types/api'

// Sıra, klavyedeki 1-5 kısayollarıyla aynı
export const MODES: { mode: InteractionMode; label: string; icon: LucideIcon }[] = [
  { mode: 'pan', label: 'Pan', icon: Hand },
  { mode: 'calibrate', label: 'Eksen Kalibre', icon: Crosshair },
  { mode: 'manual_point', label: 'Manuel Nokta', icon: Plus },
  { mode: 'color_pick', label: 'Renk Seç', icon: Pipette },
  { mode: 'erase', label: 'Silgi', icon: Eraser },
]
