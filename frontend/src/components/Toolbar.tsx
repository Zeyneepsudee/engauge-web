import { ChartLine, FolderOpen, ImageUp, Maximize, Redo2, Save, Undo2, ZoomIn, ZoomOut } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { InteractionMode } from '../types/api'
import { MODES } from '../utils/modes'

interface ToolbarProps {
  mode: InteractionMode
  hasImage: boolean
  isUploading: boolean
  canUndo: boolean
  canRedo: boolean
  onModeChange: (mode: InteractionMode) => void
  onUploadImage: (file: File) => void
  onUndo: () => void
  onRedo: () => void
  onZoom: (action: 'in' | 'out' | 'fit') => void
  onSaveProject: () => void
  onLoadProject: (file: File) => void
  onOpenPreview: () => void
}

export default function Toolbar(props: ToolbarProps) {
  const { mode, hasImage } = props

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 overflow-x-auto border-b border-slate-800 bg-slate-900 px-4">
      <h1 className="text-sm font-semibold whitespace-nowrap">Engauge Studio</h1>

      <FileButton
        accept="image/png,image/jpeg,image/bmp,image/webp,image/tiff,application/pdf"
        disabled={props.isUploading}
        onSelect={props.onUploadImage}
      >
        <ImageUp size={16} />
        {props.isUploading ? 'Yükleniyor…' : 'Görsel Yükle'}
      </FileButton>

      <div role="group" aria-label="Çalışma modu" className="flex rounded-md border border-slate-800 bg-slate-950 p-0.5">
        {MODES.map(({ mode: itemMode, label, icon: Icon }, index) => (
          <button
            key={itemMode}
            type="button"
            title={`${label} (${index + 1})`}
            aria-pressed={mode === itemMode}
            disabled={!hasImage}
            onClick={() => props.onModeChange(itemMode)}
            className={`flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs whitespace-nowrap disabled:opacity-40 ${
              mode === itemMode ? 'bg-slate-700 text-cyan-300' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>

      <div className="flex">
        <IconButton icon={Undo2} label="Geri Al (Ctrl+Z)" disabled={!props.canUndo} onClick={props.onUndo} />
        <IconButton icon={Redo2} label="Yinele (Ctrl+Y)" disabled={!props.canRedo} onClick={props.onRedo} />
      </div>

      <div className="flex">
        <IconButton icon={ZoomOut} label="Uzaklaştır" disabled={!hasImage} onClick={() => props.onZoom('out')} />
        <IconButton icon={ZoomIn} label="Yakınlaştır" disabled={!hasImage} onClick={() => props.onZoom('in')} />
        <IconButton icon={Maximize} label="Sığdır" disabled={!hasImage} onClick={() => props.onZoom('fit')} />
      </div>

      <div className="ml-auto flex items-center gap-2">
        <FileButton accept=".json,application/json" onSelect={props.onLoadProject}>
          <FolderOpen size={16} />
          Proje Aç
        </FileButton>
        <button type="button" disabled={!hasImage} onClick={props.onSaveProject} className={BUTTON_STYLE}>
          <Save size={16} />
          Kaydet
        </button>
        <button
          type="button"
          disabled={!hasImage}
          onClick={props.onOpenPreview}
          className="flex items-center gap-1.5 rounded-md bg-cyan-400 px-3 py-1.5 text-xs font-medium whitespace-nowrap text-slate-950 hover:bg-cyan-300 disabled:opacity-40"
        >
          <ChartLine size={16} />
          Grafik Önizle
        </button>
      </div>
    </header>
  )
}

const BUTTON_STYLE =
  'flex items-center gap-1.5 rounded-md border border-slate-700 px-3 py-1.5 text-xs whitespace-nowrap text-slate-200 hover:bg-slate-800 disabled:opacity-40'

interface IconButtonProps { icon: LucideIcon; label: string; disabled: boolean; onClick: () => void }

function IconButton({ icon: Icon, label, disabled, onClick }: IconButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="rounded p-2 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-40"
    >
      <Icon size={16} />
    </button>
  )
}

interface FileButtonProps {
  accept: string
  disabled?: boolean
  onSelect: (file: File) => void
  children: React.ReactNode
}

// Dosya seçme penceresini açan buton (asıl input gizli)
function FileButton({ accept, disabled = false, onSelect, children }: FileButtonProps) {
  return (
    <label
      className={`${BUTTON_STYLE} focus-within:outline-2 focus-within:outline-cyan-400 ${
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
