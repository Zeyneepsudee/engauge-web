interface FileButtonProps {
  accept: string
  tip?: string
  disabled?: boolean
  className: string
  onSelect: (file: File) => void
  children: React.ReactNode
}

// Dosya seçme penceresini açan buton (asıl input gizli)
export default function FileButton({ accept, tip, disabled = false, className, onSelect, children }: FileButtonProps) {
  return (
    <label
      data-tip={tip}
      className={`${className} focus-within:outline-2 focus-within:outline-cyan-400 ${
        disabled ? 'opacity-40' : 'cursor-pointer'
      }`}
    >
      {children}
      <input
        type="file"
        accept={accept}
        disabled={disabled}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) onSelect(file)
          // Aynı dosya tekrar seçilirse de onChange çalışsın
          event.target.value = ''
        }}
      />
    </label>
  )
}
