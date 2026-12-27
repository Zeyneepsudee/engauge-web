import { useCallback, useEffect, useMemo, useState } from 'react'
import * as api from './api/client'
import AxisPointModal from './components/AxisPointModal'
import ControlSidebar from './components/ControlSidebar'
import type { TraceSettings } from './components/ControlSidebar'
import DataPanel from './components/DataPanel'
import GraphCanvas from './components/GraphCanvas'
import PreviewModal from './components/PreviewModal'
import Toolbar from './components/Toolbar'
import { useHistory } from './hooks/useHistory'
import type { CalibrationConfig, ExportFormat, GraphCanvasProps, InteractionMode, PreviewModalProps } from './types/api'
import { setCursorPosition } from './utils/cursorStore'
import { MODES } from './utils/modes'
import {
  createCurve, createPoint, createProject, curveToTsv, fillRealValues, getAxesArea, parseProject, setAxisPoints, updateCurve,
} from './utils/project'

const REQUEST_DELAY_MS = 150
const TOAST_DURATION_MS = 4000
const SNAP_RADIUS = 12

interface Toast { id: string; type: 'success' | 'error'; message: string }

interface CalibrationStatus { matrix: number[][] | null; rmsError: number | null; error: string | null }

const NOT_CALIBRATED: CalibrationStatus = { matrix: null, rmsError: null, error: null }

const INITIAL_SETTINGS: TraceSettings = {
  target: null, tolerance: 30, numSamples: 50, removeGrid: false, showMask: false, snapEnabled: false,
  insideAxesOnly: false,
}

function getMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Beklenmeyen bir hata oluştu.'
}

export default function App() {
  // Geri alınabilen proje verisi
  const { present: project, canUndo, canRedo, commit, undo, redo } = useHistory(createProject)

  // Geri alınmayan arayüz durumu
  const [mode, setMode] = useState<InteractionMode>('pan')
  const [settings, setSettings] = useState(INITIAL_SETTINGS)
  const [zoomRequest, setZoomRequest] = useState<GraphCanvasProps['zoomRequest']>(null)
  const [imageElement, setImageElement] = useState<HTMLImageElement | null>(null)
  const [pendingAxis, setPendingAxis] = useState<{ px: number; py: number } | null>(null)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isTracing, setIsTracing] = useState(false)

  const { toasts, showToast } = useToasts()
  const { image_id: imageId, calibration, active_curve_id: activeCurveId } = project

  const { matrix, rmsError, error: calibrationError } = useCalibration(calibration)
  const mask = useMaskPreview(imageId, settings, showToast)

  // Gerçek değerleri matristen hesaplıyoruz; her nokta hareketinde sunucuya gitmiyoruz
  const curves = useMemo(
    () => fillRealValues(project.curves, matrix, calibration),
    [project.curves, matrix, calibration],
  )
  const activeCurve = curves.find((curve) => curve.id === activeCurveId)

  // --- Dosya işlemleri ---

  async function handleUploadImage(file: File) {
    setIsUploading(true)
    try {
      const image = await api.uploadImage(file)
      // Yeni görsel yeni proje demek; Ctrl+Z ile öncekine dönülebilir
      commit(() => ({
        ...createProject(),
        image_id: image.image_id,
        image_url: image.url,
        image_width: image.width,
        image_height: image.height,
      }))
      setSettings((current) => ({ ...current, target: null }))
      setMode('calibrate')
    } catch (error) {
      showToast('error', getMessage(error))
    } finally {
      setIsUploading(false)
    }
  }

  function handleSaveProject() {
    const json = JSON.stringify({ ...project, curves }, null, 2)
    api.saveBlob(new Blob([json], { type: 'application/json' }), 'engauge_project.json')
  }

  async function handleLoadProject(file: File) {
    try {
      const loaded = parseProject(await file.text())
      const result = await api.validateProject(loaded)
      commit(() => loaded)
      setSettings((current) => ({ ...current, target: null }))

      // Kalibrasyonu yarım kalmış proje de açılabilir; kullanıcıya eksiği söylüyoruz
      if (result.valid) showToast('success', 'Proje açıldı.')
      else showToast('error', `Proje açıldı, ancak: ${result.message}`)
    } catch (error) {
      showToast('error', getMessage(error))
    }
  }

  function handleDrop(event: React.DragEvent) {
    event.preventDefault()
    const file = event.dataTransfer.files[0]
    if (!file) return
    if (file.name.toLowerCase().endsWith('.json')) handleLoadProject(file)
    else handleUploadImage(file)
  }

  // --- Tuval olayları ---

  function handleAxisConfirm(realX: number, realY: number) {
    if (!pendingAxis) return
    const point = { id: crypto.randomUUID(), ...pendingAxis, real_x: realX, real_y: realY }
    commit((current) => setAxisPoints(current, (points) => [...points, point]))
    setPendingAxis(null)
  }

  async function handleCurvePointClick(px: number, py: number) {
    const position = await snapPosition(px, py)
    const point = createPoint(position.px, position.py)
    commit((current) => {
      // Snap beklenirken görsel değiştiyse nokta artık geçersiz
      if (current.image_id !== imageId) return current
      return updateCurve(current, activeCurveId, (curve) => ({ points: [...curve.points, point] }))
    })
  }

  // Snap açıksa noktayı en yakın eğri pikseline taşır, olmazsa tıklanan yeri verir
  async function snapPosition(px: number, py: number) {
    if (!settings.snapEnabled || !imageId) return { px, py }
    try {
      return await api.snapToCurve({
        image_id: imageId, px, py,
        target_bgr: settings.target?.bgr ?? null,
        search_radius: SNAP_RADIUS,
        tolerance: settings.tolerance,
      })
    } catch (error) {
      showToast('error', `Snap yapılamadı: ${getMessage(error)}`)
      return { px, py }
    }
  }

  async function handleColorPickClick(px: number, py: number) {
    if (!imageId) return
    try {
      const target = await api.pickColor(imageId, px, py)
      setSettings((current) => ({ ...current, target }))
    } catch (error) {
      showToast('error', getMessage(error))
    }
  }

  const handlePointMoved: GraphCanvasProps['onPointMoved'] = (kind, pointId, px, py) => {
    const move = <P extends { id: string }>(points: P[]) =>
      points.map((point) => (point.id === pointId ? { ...point, px, py } : point))

    // Etiket sayesinde bütün sürükleme tek geri alma adımı olur
    commit((current) => {
      if (kind === 'axis') return setAxisPoints(current, move)
      return { ...current, curves: current.curves.map((curve) => ({ ...curve, points: move(curve.points) })) }
    }, `move-${pointId}`)
  }

  const handlePointDeleted: GraphCanvasProps['onPointDeleted'] = (kind, pointId) => {
    const remove = <P extends { id: string }>(points: P[]) => points.filter((point) => point.id !== pointId)

    commit((current) => {
      if (kind === 'axis') return setAxisPoints(current, remove)
      return { ...current, curves: current.curves.map((curve) => ({ ...curve, points: remove(curve.points) })) }
    })
  }

  // --- Eğri işlemleri ---

  function handleAddCurve() {
    const curve = createCurve(project.curves)
    commit((current) => ({ ...current, curves: [...current.curves, curve], active_curve_id: curve.id }))
  }

  function handleDeleteCurve(curveId: string) {
    commit((current) => {
      const remaining = current.curves.filter((curve) => curve.id !== curveId)
      if (remaining.length === 0) return current
      const activeId = current.active_curve_id === curveId ? remaining[0].id : current.active_curve_id
      return { ...current, curves: remaining, active_curve_id: activeId }
    })
  }

  function handleSortActiveCurve() {
    if (!activeCurve) return
    const sorted = [...activeCurve.points].sort((a, b) => (a.real_x ?? a.px) - (b.real_x ?? b.px))
    commit((current) => updateCurve(current, activeCurve.id, () => ({ points: sorted })))
  }

  async function handleAutoTrace() {
    if (!imageId || !settings.target) return
    if (settings.insideAxesOnly && !matrix) return showToast('error', 'Eksenlerin içini taramak için önce kalibre edin.')
    setIsTracing(true)
    try {
      const traced = await api.autoTrace({
        image_id: imageId,
        target_bgr: settings.target.bgr,
        tolerance: settings.tolerance,
        num_samples: settings.numSamples,
        remove_grid: settings.removeGrid,
        roi: settings.insideAxesOnly ? getAxesArea(calibration.axis_points) : null,
      })
      if (traced.length === 0) {
        showToast('error', 'Bu renkte eğri bulunamadı. Toleransı artırmayı deneyin.')
        return
      }

      // Önceki otomatik noktaların yerine yenileri gelir, elle eklenenler kalır
      const newPoints = traced.map((point) => createPoint(point.px, point.py, true))
      commit((current) => {
        // İşlem sürerken görsel değiştiyse noktalar artık geçersiz
        if (current.image_id !== imageId) return current
        return updateCurve(current, activeCurveId, (curve) => ({
          points: [...curve.points.filter((point) => !point.is_auto), ...newPoints].sort((a, b) => a.px - b.px),
        }))
      })
      showToast('success', `${newPoints.length} nokta çıkarıldı.`)
    } catch (error) {
      showToast('error', getMessage(error))
    } finally {
      setIsTracing(false)
    }
  }

  // --- Dışa aktarma ---

  async function handleExport(format: ExportFormat) {
    if (!matrix) return showToast('error', 'Dışa aktarmadan önce eksenleri kalibre edin.')
    try {
      await api.downloadExport(format, curves)
    } catch (error) {
      showToast('error', getMessage(error))
    }
  }

  async function handleCopyClipboard() {
    if (!matrix || !activeCurve) return showToast('error', 'Kopyalamadan önce eksenleri kalibre edin.')
    try {
      await navigator.clipboard.writeText(curveToTsv(activeCurve))
      showToast('success', 'Veriler panoya kopyalandı.')
    } catch {
      showToast('error', 'Panoya erişilemedi.')
    }
  }

  const handleRequestProcess: PreviewModalProps['onRequestProcess'] = (operation, method, numPoints, windowSize) =>
    api.processCurves({
      curves: curves.filter((curve) => curve.visible),
      operation, method, num_points: numPoints, window_size: windowSize,
    })

  // --- Klavye kısayolları ---

  // Tuvale tıklanınca yazı kutusundan çık; yoksa kısayol tuşları kutuya yazılır
  function leaveTextInput() {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }

  const isModalOpen = pendingAxis !== null || isPreviewOpen

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement
      const isTyping = target.matches('input[type="text"], input[type="number"], textarea, select')
      if (isTyping || isModalOpen) return

      const key = event.key.toLowerCase()
      if (event.ctrlKey || event.metaKey) {
        const isRedo = key === 'y' || (key === 'z' && event.shiftKey)
        if (!isRedo && key !== 'z') return
        event.preventDefault()
        if (isRedo) redo()
        else undo()
      } else if (imageId && !event.altKey && MODES[Number(key) - 1]) {
        setMode(MODES[Number(key) - 1].mode)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [undo, redo, imageId, isModalOpen])

  return (
    <div className="flex h-full flex-col" onDragOver={(event) => event.preventDefault()} onDrop={handleDrop}>
      <Toolbar
        mode={mode}
        hasImage={imageId !== null}
        isUploading={isUploading}
        canUndo={canUndo}
        canRedo={canRedo}
        onModeChange={setMode}
        onUploadImage={handleUploadImage}
        onUndo={undo}
        onRedo={redo}
        onZoom={(action) => setZoomRequest((current) => ({ action, seq: (current?.seq ?? 0) + 1 }))}
        onSaveProject={handleSaveProject}
        onLoadProject={handleLoadProject}
        onOpenPreview={() => setIsPreviewOpen(true)}
      />

      <div className="flex min-h-0 flex-1">
        <ControlSidebar
          imageElement={imageId ? imageElement : null}
          calibration={calibration}
          matrix={matrix}
          rmsError={rmsError}
          calibrationError={calibrationError}
          curves={curves}
          activeCurveId={activeCurveId}
          settings={settings}
          isPickingColor={mode === 'color_pick'}
          isTracing={isTracing}
          onScaleChange={(axis, scale) =>
            commit((current) => ({ ...current, calibration: { ...current.calibration, [axis]: scale } }))}
          onClearAxes={() => commit((current) => setAxisPoints(current, () => []))}
          onSelectCurve={(curveId) => commit((current) => ({ ...current, active_curve_id: curveId }))}
          onAddCurve={handleAddCurve}
          onUpdateCurve={(curveId, changes) =>
            commit((current) => updateCurve(current, curveId, () => changes), `edit-${curveId}-${Object.keys(changes)}`)}
          onDeleteCurve={handleDeleteCurve}
          onSettingsChange={(changes) => setSettings((current) => ({ ...current, ...changes }))}
          onPickColor={() => setMode('color_pick')}
          onAutoTrace={handleAutoTrace}
        />

        <main className="min-w-0 flex-1" onPointerDownCapture={leaveTextInput}>
          <GraphCanvas
            imageUrl={imageId ? api.getImageUrl(imageId) : null}
            maskOverlayBase64={mask}
            mode={mode}
            axisPoints={calibration.axis_points}
            curves={curves}
            activeCurveId={activeCurveId}
            zoomRequest={zoomRequest}
            onAxisPointClick={(px, py) => setPendingAxis({ px, py })}
            onCurvePointClick={handleCurvePointClick}
            onColorPickClick={handleColorPickClick}
            onPointMoved={handlePointMoved}
            onPointDeleted={handlePointDeleted}
            onCursorMove={setCursorPosition}
            onImageLoaded={setImageElement}
          />
        </main>

        <DataPanel
          curves={curves}
          activeCurveId={activeCurveId}
          isCalibrated={matrix !== null}
          onDeletePoint={(_curveId, pointId) => handlePointDeleted('curve', pointId)}
          onSortActiveCurve={handleSortActiveCurve}
          onClearActiveCurve={() => commit((current) => updateCurve(current, activeCurveId, () => ({ points: [] })))}
          onExport={handleExport}
          onCopyClipboard={handleCopyClipboard}
        />
      </div>

      <AxisPointModal
        isOpen={pendingAxis !== null}
        px={pendingAxis?.px ?? 0}
        py={pendingAxis?.py ?? 0}
        pointIndex={calibration.axis_points.length}
        onConfirm={handleAxisConfirm}
        onCancel={() => setPendingAxis(null)}
      />
      <PreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        calibration={calibration}
        curves={curves}
        onRequestProcess={handleRequestProcess}
      />
      <ToastList toasts={toasts} />
    </div>
  )
}

// --- App'e özel hook'lar ---

// Eksenler değişince backend'den yeni dönüşüm matrisini alır
function useCalibration(calibration: CalibrationConfig): CalibrationStatus {
  const [status, setStatus] = useState(NOT_CALIBRATED)
  const hasEnoughPoints = calibration.axis_points.length >= 3

  useEffect(() => {
    if (!hasEnoughPoints) return
    let isStale = false

    // Sürükleme sırasında her piksel için istek atmamak için kısa süre bekliyoruz
    const timer = setTimeout(async () => {
      let next: CalibrationStatus
      try {
        const result = await api.calibrateAndRecalculate(calibration, [])
        next = { matrix: result.matrix_px_to_work, rmsError: result.rms_pixel_error, error: result.error_message }
      } catch (error) {
        next = { ...NOT_CALIBRATED, error: getMessage(error) }
      }
      if (!isStale) setStatus(next)
    }, REQUEST_DELAY_MS)

    return () => {
      isStale = true
      clearTimeout(timer)
    }
  }, [calibration, hasEnoughPoints])

  return hasEnoughPoints ? status : NOT_CALIBRATED
}

// Maske önizlemesi açıkken renk veya ayar değiştikçe maskeyi yeniler
function useMaskPreview(
  imageId: string | null, settings: TraceSettings, showToast: (type: Toast['type'], message: string) => void,
): string | null {
  const [mask, setMask] = useState<{ imageId: string; png: string } | null>(null)
  const { target, tolerance, removeGrid, showMask } = settings

  useEffect(() => {
    if (!imageId || !target || !showMask) return
    let isStale = false

    const timer = setTimeout(async () => {
      try {
        const png = await api.previewMask({
          image_id: imageId, target_bgr: target.bgr, tolerance, remove_grid: removeGrid,
        })
        if (!isStale) setMask({ imageId, png })
      } catch (error) {
        if (!isStale) showToast('error', getMessage(error))
      }
    }, REQUEST_DELAY_MS)

    return () => {
      isStale = true
      clearTimeout(timer)
    }
  }, [imageId, target, tolerance, removeGrid, showMask, showToast])

  // Eski görselin maskesi yeni görselin üstünde görünmesin
  return showMask && target && mask?.imageId === imageId ? mask.png : null
}

// Birkaç saniye görünüp kaybolan bildirimler
function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([])

  const showToast = useCallback((type: Toast['type'], message: string) => {
    const id = crypto.randomUUID()
    setToasts((current) => [...current, { id, type, message }])
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), TOAST_DURATION_MS)
  }, [])

  return { toasts, showToast }
}

function ToastList({ toasts }: { toasts: Toast[] }) {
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
