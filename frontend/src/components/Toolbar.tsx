import { ChartLine, FolderOpen, ImageUp, PanelLeft, Redo2, Save, Undo2 } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { InteractionMode } from '../types/api'
import { MODES } from '../utils/modes'
import { IMAGE_TYPES, SECONDARY_BUTTON } from '../utils/styles'
import FileButton from './FileButton'

interface ToolbarProps {
  mode: InteractionMode
  hasImage: boolean
  isUploading: boolean
  canUndo: boolean
  canRedo: boolean
  isSidebarOpen: boolean
  onToggleSidebar: () => void
  onModeChange: (mode: InteractionMode) => void
  onUploadImage: (file: File) => void
  onUndo: () => void
  onRedo: () => void
  onSaveProject: () => void
  onLoadProject: (file: File) => void
  onOpenPreview: () => void
}

export default function Toolbar(props: ToolbarProps) {
  const { hasImage, isSidebarOpen } = props

  return (
    <header className="shrink-0 border-b border-slate-800 bg-slate-900 px-4">
      <div className="flex min-h-14 flex-wrap items-center gap-2 py-2">
        <h1 className="mr-2 text-sm font-semibold whitespace-nowrap">Engauge Studio</h1>
        {hasImage && (
          <FileButton
            accept={IMAGE_TYPES}
            disabled={props.isUploading}
            className={SECONDARY_BUTTON}
            tip="Başka bir grafik açar. Şu anki çalışma kapanır, dönmek için Geri Al'a basabilirsin."
            onSelect={props.onUploadImage}
          >
            <ImageUp size={16} />
            {props.isUploading ? 'Yükleniyor…' : 'Yeni resim'}
          </FileButton>
        )}
        <FileButton
          accept=".json,application/json"
          className={SECONDARY_BUTTON}
          tip="Daha önce kaydettiğin .json proje dosyasını açar."
          onSelect={props.onLoadProject}
        >
          <FolderOpen size={16} />
          Proje aç
        </FileButton>
        {hasImage && (
          <>
            <button
              type="button"
              data-tip="Çalışmanı .json dosyası olarak kaydeder, sonra kaldığın yerden devam edersin."
              onClick={props.onSaveProject}
              className={SECONDARY_BUTTON}
            >
              <Save size={16} />
              Projeyi kaydet
            </button>
            <IconButton icon={Undo2} label="Geri Al" tip="Son yaptığın işlemi geri alır. (Ctrl+Z)" disabled={!props.canUndo} onClick={props.onUndo} />
            <IconButton icon={Redo2} label="Yinele" tip="Geri aldığın işlemi tekrar yapar. (Ctrl+Y)" disabled={!props.canRedo} onClick={props.onRedo} />
          </>
        )}
      </div>

      {hasImage && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 py-2">
          <button
            type="button"
            aria-expanded={isSidebarOpen}
            data-tip="Çizgiler, eksenler ve ince ayarların olduğu sol paneli açar veya kapatır."
            onClick={props.onToggleSidebar}
            className={SECONDARY_BUTTON}
          >
            <PanelLeft size={16} />
            {isSidebarOpen ? 'Paneli gizle' : 'Paneli göster'}
          </button>
          <ModeButtons mode={props.mode} onModeChange={props.onModeChange} />
          <button
            type="button"
            data-tip="Bulunan noktaları yeni bir grafik olarak çizer. Yumuşatma ve ara nokta ekleme de burada."
            onClick={props.onOpenPreview}
            className={`${SECONDARY_BUTTON} ml-auto`}
          >
            <ChartLine size={16} />
            Grafik önizle
          </button>
        </div>
      )}
    </header>
  )
}

function ModeButtons({ mode, onModeChange }: Pick<ToolbarProps, 'mode' | 'onModeChange'>) {
  return (
    <div role="group" aria-label="Çalışma modu" className="flex rounded-md border border-slate-800 bg-slate-950 p-0.5">
      {MODES.map(({ mode: itemMode, label, tip, icon: Icon }) => (
        <button
          key={itemMode}
          type="button"
          data-tip={tip}
          aria-pressed={mode === itemMode}
          onClick={() => onModeChange(itemMode)}
          className={`flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs whitespace-nowrap ${
            mode === itemMode ? 'bg-slate-700 text-cyan-300' : 'text-slate-300 hover:text-white'
          }`}
        >
          <Icon size={15} />
          {label}
        </button>
      ))}
    </div>
  )
}

interface IconButtonProps { icon: LucideIcon; label: string; tip: string; disabled: boolean; onClick: () => void }

function IconButton({ icon: Icon, label, tip, disabled, onClick }: IconButtonProps) {
  return (
    <button
      type="button"
      data-tip={tip}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="rounded p-2 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-40"
    >
      <Icon size={16} />
    </button>
  )
}
