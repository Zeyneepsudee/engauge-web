import { useSyncExternalStore } from 'react'

export interface CursorPosition { px: number | null; py: number | null }

// İmleç saniyede onlarca kez değişir. App'in state'inde tutsaydık her harekette bütün
// uygulama yeniden çizilirdi; burada yalnızca imleci gösteren bileşen yenilenir.
let position: CursorPosition = { px: null, py: null }
const listeners = new Set<() => void>()

export function setCursorPosition(px: number | null, py: number | null) {
  position = { px, py }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useCursorPosition(): CursorPosition {
  return useSyncExternalStore(subscribe, () => position)
}
