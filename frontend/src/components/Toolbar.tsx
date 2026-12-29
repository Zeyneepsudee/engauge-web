import { ChartLine, FolderOpen, House, Images, ImageUp, PanelLeft, Redo2, Save, Undo2 } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { InteractionMode } from '../types/api'
import { MODES } from '../utils/modes'
import { IMAGE_TYPES, SECONDARY_BUTTON, TOP_BUTTON } from '../utils/styles'
import FileButton from './FileButton'

interface ToolbarProps {
  mode: InteractionMode
  hasImage: boolean
  isHome: boolean
  onGoHome: () => void
  graphCount: number // PDF'te bulunan grafik sayısı
  onOpenGallery: () => void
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
    <header className="shrink-0 border-b border-line bg-panel">
      <div className="flex min-h-14 flex-wrap items-center gap-1 border-b border-line px-4 py-2">
        <h1 className="mr-4 flex items-center gap-2.5 text-lg font-semibold whitespace-nowrap">
          <img src="/favicon.svg" alt="" className="size-8" />
          Engauge Studio
        </h1>
        {!props.isHome && (
          <button
            type="button"
            data-tip="Açılış ekranına döner. Yaptıkların silinmez."
            onClick={props.onGoHome}
            className={TOP_BUTTON}
          >
            <House size={16} />
            Ana sayfa
          </button>
        )}
        {!props.isHome && (
          <FileButton
            accept={IMAGE_TYPES}
            disabled={props.isUploading}
            className={TOP_BUTTON}
            tip="Başka bir resim veya PDF açar, şu anki çalışma kapanır."
            onSelect={props.onUploadImage}
          >
            <ImageUp size={16} />
            {props.isUploading ? 'Yükleniyor…' : 'Yeni dosya'}
          </FileButton>
        )}
        <FileButton
          accept=".json,application/json"
          className={TOP_BUTTON}
          tip="Daha önce kaydettiğin .json proje dosyasını açar."
          onSelect={props.onLoadProject}
        >
          <FolderOpen size={16} />
          Proje aç
        </FileButton>
        {props.graphCount > 0 && (
          <button
            type="button"
            data-tip="PDF'te bulunan grafiklerin listesine döner. Bu grafikte yaptıkların saklanır."
            onClick={props.onOpenGallery}
            className={TOP_BUTTON}
          >
            <Images size={16} />
            Grafikler ({props.graphCount})
          </button>
        )}
        {hasImage && (
          <>
            <button
              type="button"
              data-tip="Çalışmanı .json dosyası olarak kaydeder, sonra kaldığın yerden devam edersin."
              onClick={props.onSaveProject}
              className={TOP_BUTTON}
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
        <div className="flex flex-wrap items-center gap-2 px-4 py-2">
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
    <div role="group" aria-label="Çalışma modu" className="flex rounded-md border border-line bg-paper p-0.5">
      {MODES.map(({ mode: itemMode, label, tip, icon: Icon }) => (
        <button
          key={itemMode}
          type="button"
          data-tip={tip}
          aria-pressed={mode === itemMode}
          onClick={() => onModeChange(itemMode)}
          className={`flex items-center gap-1.5 rounded px-2.5 py-1.5 text-sm whitespace-nowrap ${
            mode === itemMode ? 'bg-accent font-medium text-white' : 'text-ink hover:bg-soft'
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
      className="rounded p-2 hover:bg-soft disabled:opacity-40"
    >
      <Icon size={18} />
    </button>
  )
}
