import type { Toast } from '../hooks/useToasts'

export default function ToastList({ toasts }: { toasts: Toast[] }) {
  return (
    <div role="status" className="pointer-events-none fixed bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
      {toasts.map((toast) => (
        <p
          key={toast.id}
          className={`rounded-md border-2 bg-panel font-medium px-4 py-2 text-sm shadow-lg ${
            toast.type === 'error' ? 'border-danger/60 text-danger' : 'border-accent/60 text-accent'
          }`}
        >
          {toast.message}
        </p>
      ))}
    </div>
  )
}
