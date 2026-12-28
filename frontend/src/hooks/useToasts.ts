import { useCallback, useState } from 'react'

const TOAST_DURATION_MS = 4000

export interface Toast { id: string; type: 'success' | 'error'; message: string }
export type ShowToast = (type: Toast['type'], message: string) => void

// Birkaç saniye görünüp kaybolan bildirimler
export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([])

  const showToast = useCallback<ShowToast>((type, message) => {
    const id = crypto.randomUUID()
    setToasts((current) => [...current, { id, type, message }])
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), TOAST_DURATION_MS)
  }, [])

  return { toasts, showToast }
}
