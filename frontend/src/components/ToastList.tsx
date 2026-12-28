import type { Toast } from '../hooks/useToasts'

export default function ToastList({ toasts }: { toasts: Toast[] }) {
  return (
    <div role="status" className="pointer-events-none fixed bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
      {toasts.map((toast) => (
        <p
          key={toast.id}
          className={`rounded-md border bg-slate-800 px-4 py-2 text-sm shadow-lg ${
            toast.type === 'error' ? 'border-rose-500/60 text-rose-200' : 'border-emerald-500/60 text-emerald-200'
          }`}
        >
          {toast.message}
        </p>
      ))}
    </div>
  )
}
