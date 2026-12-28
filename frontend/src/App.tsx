import { useCallback, useEffect, useMemo, useState } from 'react'
import * as api from './api/client'
import AxisPointModal from './components/AxisPointModal'
import ControlSidebar from './components/ControlSidebar'
import type { TraceSettings } from './components/ControlSidebar'
import DataPanel from './components/DataPanel'
import FormulaList from './components/FormulaList'
import GraphCanvas from './components/GraphCanvas'
import PreviewModal from './components/PreviewModal'
import StepGuide from './components/StepGuide'
import ToastList from './components/ToastList'
import Toolbar from './components/Toolbar'
import { useCalibration } from './hooks/useCalibration'
import { useHistory } from './hooks/useHistory'
import { useMaskPreview } from './hooks/useMaskPreview'
import { useToasts } from './hooks/useToasts'
import type { ExportFormat, GraphCanvasProps, InteractionMode, PreviewModalProps } from './types/api'
import { setCursorPosition } from './utils/cursorStore'
import { MODES } from './utils/modes'
import {
  createCurve, createPoint, createProject, curveToTsv, fillRealValues, getAxesArea, parseProject, setAxisPoints, updateCurve,
} from './utils/project'

const SNAP_RADIUS = 12
const SAMPLE_IMAGE = '/sample_graph.png'

const INITIAL_SETTINGS: TraceSettings = {
  target: null, tolerance: 30, numSamples: 50, removeGrid: false, showMask: false, snapEnabled: false,
  insideAxesOnly: false,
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
      showToast('error', api.getErrorMessage(error))
    } finally {
      setIsUploading(false)
    }
  }

  async function handleLoadSample() {
    try {
      const response = await fetch(SAMPLE_IMAGE)
      await handleUploadImage(new File([await response.blob()], 'sample_graph.png'))
    } catch (error) {
      showToast('error', api.getErrorMessage(error))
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
      showToast('error', api.getErrorMessage(error))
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
    // Üçüncü noktayla kalibrasyon tamamlanır, sıradaki adım renk seçmek
    if (calibration.axis_points.length === 2) setMode('color_pick')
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
      showToast('error', `Snap yapılamadı: ${api.getErrorMessage(error)}`)
      return { px, py }
    }
  }

  async function handleColorPickClick(px: number, py: number) {
    if (!imageId) return
    try {
      const target = await api.pickColor(imageId, px, py)
      setSettings((current) => ({ ...current, target }))
    } catch (error) {
      showToast('error', api.getErrorMessage(error))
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
    // Yeni eğrinin rengi farklıdır, baştan seçilsin
    setSettings((current) => ({ ...current, target: null }))
    if (matrix) setMode('color_pick')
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
        showToast('error', 'Bu renkte eğri bulunamadı. Gelişmiş ayarlardan toleransı artırmayı deneyin.')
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
      showToast('error', api.getErrorMessage(error))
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
      showToast('error', api.getErrorMessage(error))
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

  // useCallback: pencere, bu fonksiyon değiştikçe veriyi yeniden istiyor
  const handleRequestProcess = useCallback<PreviewModalProps['onRequestProcess']>(
    (operation, method, numPoints, windowSize) =>
      api.processCurves({
        curves: curves.filter((curve) => curve.visible),
        operation, method, num_points: numPoints, window_size: windowSize,
      }),
    [curves],
  )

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

        <main className="flex min-w-0 flex-1 flex-col" onPointerDownCapture={leaveTextInput}>
          <StepGuide
            hasImage={imageId !== null}
            axisPointCount={calibration.axis_points.length}
            isCalibrated={matrix !== null}
            calibrationError={calibrationError}
            hasColor={settings.target !== null}
            hasPoints={activeCurve !== undefined && activeCurve.points.length > 0}
            mode={mode}
            isBusy={isUploading || isTracing}
            onLoadSample={handleLoadSample}
            onModeChange={setMode}
            onAutoTrace={handleAutoTrace}
            onOpenPreview={() => setIsPreviewOpen(true)}
          />
          {matrix && <FormulaList curves={curves} calibration={calibration} />}
          <div className="min-h-0 flex-1">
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
          </div>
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
