import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as api from './api/client'
import AxisPointModal from './components/AxisPointModal'
import ControlSidebar from './components/ControlSidebar'
import type { LineColor, TraceSettings } from './components/ControlSidebar'
import DataPanel from './components/DataPanel'
import FormulaList from './components/FormulaList'
import GraphCanvas from './components/GraphCanvas'
import GraphGallery from './components/GraphGallery'
import PreviewModal from './components/PreviewModal'
import StepGuide from './components/StepGuide'
import ToastList from './components/ToastList'
import Toolbar from './components/Toolbar'
import Tooltip from './components/Tooltip'
import { useCalibration } from './hooks/useCalibration'
import { useGraphList } from './hooks/useGraphList'
import { useHistory } from './hooks/useHistory'
import { useMaskPreview } from './hooks/useMaskPreview'
import { useToasts } from './hooks/useToasts'
import type {
  AxisScale, ExportFormat, FoundGraph, GraphCanvasProps, ImageUploadResponse, InteractionMode, PreviewModalProps,
} from './types/api'
import { setCursorPosition } from './utils/cursorStore'
import { MODES } from './utils/modes'
import {
  addFoundCurves, createCurve, createPoint, createProject, curveToTsv, fillRealValues, getAxesArea, parseProject,
  setAxisPoints, updateCurve,
} from './utils/project'

const SNAP_RADIUS = 12
const RETRACE_DELAY_MS = 80
const REVEAL_TIME_MS = 1500 // nokta animasyonunun toplam süresi
const SAMPLE_IMAGE = '/sample_graph.png'

const INITIAL_SETTINGS: TraceSettings = {
  tolerance: 30, numSamples: 50, removeGrid: true, showMask: false, snapEnabled: false,
  insideAxesOnly: false,
}

export default function App() {
  // Geri alınabilen proje verisi
  const { present: project, canUndo, canRedo, commit, undo, redo } = useHistory(createProject)

  // Geri alınmayan arayüz durumu
  const [mode, setMode] = useState<InteractionMode>('pan')
  const [settings, setSettings] = useState(INITIAL_SETTINGS)
  const [lineColors, setLineColors] = useState<Record<string, LineColor>>({}) // her çizginin seçilen rengi
  const [confidences, setConfidences] = useState<Record<string, number>>({}) // otomatik bulunan çizgilerin güven puanı
  const [imageElement, setImageElement] = useState<HTMLImageElement | null>(null)
  const [pendingAxis, setPendingAxis] = useState<{ px: number; py: number; screen: { x: number; y: number } } | null>(null)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isTracing, setIsTracing] = useState(false)
  const [revealedCurveId, setRevealedCurveId] = useState<string | null>(null)
  const [isSidebarOpen, setIsSidebarOpen] = useState(true)
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null)
  const [view, setView] = useState<'home' | 'gallery' | 'work'>('home')
  const retraceTimer = useRef(0)
  const lastTraceId = useRef(0)

  const { toasts, showToast } = useToasts()
  const { image_id: imageId, calibration, active_curve_id: activeCurveId } = project

  const { matrix, rmsError, error: calibrationError } = useCalibration(calibration)
  const lineColor = (activeCurveId && lineColors[activeCurveId]) || null
  const mask = useMaskPreview(imageId, lineColor, settings, showToast)

  // Gerçek değerleri matristen hesaplıyoruz; her nokta hareketinde sunucuya gitmiyoruz
  const curves = useMemo(
    () => fillRealValues(project.curves, matrix, calibration),
    [project.curves, matrix, calibration],
  )
  const activeCurve = curves.find((curve) => curve.id === activeCurveId)
  const hasPoints = curves.some((curve) => curve.points.length > 0)
  const hasAutoPoints = activeCurve?.points.some((point) => point.is_auto)
  const activeConfidence = activeCurve && hasAutoPoints ? (confidences[activeCurve.id] ?? null) : null
  const isWorking = view === 'work' && imageId !== null
  const isHome = view !== 'gallery' && !isWorking

  const graphList = useGraphList({ ...project, curves })
  const { graphs, finishedIds, nextGraph } = graphList

  // --- Dosya işlemleri ---

  async function handleUploadImage(file: File) {
    if (!confirmCloseGraphs()) return
    setIsUploading(true)
    try {
      const found = file.name.toLowerCase().endsWith('.pdf') ? await api.findGraphs(file) : []
      // PDF'te grafik bulunamazsa ilk sayfası normal görsel gibi açılır
      if (found.length === 0) openImage(await api.uploadImage(file))
      graphList.replaceGraphs(found)
      setView(found.length > 0 ? 'gallery' : 'work')
    } catch (error) {
      showToast('error', api.getErrorMessage(error))
    } finally {
      setIsUploading(false)
    }
  }

  // Yeni görsel yeni proje demek; Ctrl+Z ile öncekine dönülebilir
  function openImage(image: ImageUploadResponse) {
    commit(() => ({
      ...createProject(),
      image_id: image.image_id,
      image_url: image.url,
      image_width: image.width,
      image_height: image.height,
    }))
    // Tolerans önceki görselin renklerine göre düşürülmüş olabilir
    setSettings((current) => ({ ...current, tolerance: INITIAL_SETTINGS.tolerance }))
    setMode('calibrate')
  }

  // --- PDF'te bulunan grafikler ---

  // Listedeki çalışma silineceği zaman kullanıcıya sorar
  function confirmCloseGraphs(): boolean {
    if (finishedIds.length === 0) return true
    return window.confirm("Bu PDF'te hazırladığın grafikler silinecek. İndirmediysen önce indir. Yine de devam edilsin mi?")
  }

  // Ana sayfaya dönünce hiçbir şey silinmez, yeni dosya açılana kadar geri gelinebilir
  function handleGoHome() {
    graphList.saveOpenProject()
    setView('home')
  }

  function handleOpenGallery() {
    graphList.saveOpenProject()
    setView('gallery')
  }

  // Daha önce çalışılmış grafik kaldığı yerden açılır
  function handleOpenGraph(graph: FoundGraph) {
    graphList.saveOpenProject()
    setView('work')
    if (graph.image_id === imageId) return

    const saved = graphList.projects[graph.image_id]
    if (!saved) return openImage(graph)
    commit(() => saved)
    setMode(finishedIds.includes(graph.image_id) ? 'pan' : 'calibrate')
  }

  async function handleDownloadAll() {
    try {
      await api.downloadExport('excel', graphList.getFinishedCurves())
    } catch (error) {
      showToast('error', api.getErrorMessage(error))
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
    if (!confirmCloseGraphs()) return
    try {
      const loaded = parseProject(await file.text())
      const result = await api.validateProject(loaded)
      commit(() => loaded)
      graphList.replaceGraphs([])
      setView('work')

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
    const point = { id: crypto.randomUUID(), px: pendingAxis.px, py: pendingAxis.py, real_x: realX, real_y: realY }
    commit((current) => setAxisPoints(current, (points) => [...points, point]))
    setPendingAxis(null)
    // Üçüncü noktayla kalibrasyon tamamlanır, sıradaki adım çizgiyi seçmek
    if (calibration.axis_points.length === 2) setMode('color_pick')
  }

  function handleRestartAxes() {
    commit((current) => setAxisPoints(current, () => []))
    setMode('calibrate')
  }

  function handleScaleChange(axis: 'x_scale' | 'y_scale', scale: AxisScale) {
    commit((current) => ({ ...current, calibration: { ...current.calibration, [axis]: scale } }))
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
        target_bgr: lineColor?.bgr ?? null,
        search_radius: SNAP_RADIUS,
        tolerance: settings.tolerance,
      })
    } catch (error) {
      showToast('error', `Snap yapılamadı: ${api.getErrorMessage(error)}`)
      return { px, py }
    }
  }

  async function handleColorPickClick(px: number, py: number) {
    if (!imageId || !activeCurveId) return
    try {
      const color = await api.pickColor(imageId, px, py)
      setLineColors((current) => ({ ...current, [activeCurveId]: color }))
      setRevealedCurveId(activeCurveId)
      await traceCurve(color, settings)
      // Animasyon bitince kapat; ayar değişince noktalar beklemeden yenilensin
      setTimeout(() => setRevealedCurveId(null), REVEAL_TIME_MS)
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

  // Seçilen nokta başka bir çizgideyse tablo o çizgiyi göstersin
  function handlePointSelected(pointId: string | null) {
    setSelectedPointId(pointId)
    const owner = curves.find((curve) => curve.points.some((point) => point.id === pointId))
    if (owner && owner.id !== activeCurveId) commit((current) => ({ ...current, active_curve_id: owner.id }))
  }

  // --- Eğri işlemleri ---

  function handleAddCurve() {
    const curve = createCurve(project.curves)
    commit((current) => ({ ...current, curves: [...current.curves, curve], active_curve_id: curve.id }))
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

  // Ayar değişince noktalar da hemen yenilenir. Kaydırıcı çekilirken her adımda
  // istek gitmesin diye kısa bir süre bekliyoruz.
  function handleSettingsChange(changes: Partial<TraceSettings>) {
    const newSettings = { ...settings, ...changes }
    setSettings(newSettings)
    // Bu ikisi bulunan noktaları etkilemez
    if (!lineColor || 'showMask' in changes || 'snapEnabled' in changes) return
    clearTimeout(retraceTimer.current)
    retraceTimer.current = window.setTimeout(() => traceCurve(lineColor, newSettings), RETRACE_DELAY_MS)
  }

  // Verilen renkteki çizginin noktalarını çıkarır
  async function traceCurve(color: LineColor, options: TraceSettings) {
    if (!imageId) return
    if (options.insideAxesOnly && !matrix) return showToast('error', 'Eksenlerin içini taramak için önce kalibre edin.')
    const traceId = ++lastTraceId.current
    setIsTracing(true)
    try {
      const traced = await api.autoTrace({
        image_id: imageId,
        target_bgr: color.bgr,
        tolerance: options.tolerance,
        num_samples: options.numSamples,
        remove_grid: options.removeGrid,
        roi: options.insideAxesOnly ? getAxesArea(calibration.axis_points) : null,
      })
      // Beklerken yeni bir istek yapıldıysa bu sonuç eskidir
      if (traceId !== lastTraceId.current) return
      if (traced.points.length === 0) {
        showToast('error', 'Bu ayarlarla çizgi bulunamadı. Renk toleransını artırmayı dene.')
        return
      }

      if (activeCurveId) setConfidences((current) => ({ ...current, [activeCurveId]: traced.confidence }))

      // Önceki otomatik noktaların yerine yenileri gelir, elle eklenenler kalır
      const newPoints = traced.points.map((point) => createPoint(point.px, point.py, true))
      commit((current) => {
        // İşlem sürerken görsel değiştiyse noktalar artık geçersiz
        if (current.image_id !== imageId) return current
        return updateCurve(current, activeCurveId, (curve) => ({
          points: [...curve.points.filter((point) => !point.is_auto), ...newPoints].sort((a, b) => a.px - b.px),
        }))
      }, `trace-${activeCurveId}`)
      // Yanlışlıkla tıklanınca çizgi yeniden çıkarılmasın
      setMode((current) => (current === 'color_pick' ? 'pan' : current))
    } catch (error) {
      showToast('error', api.getErrorMessage(error))
    } finally {
      setIsTracing(false)
    }
  }

  // Görseldeki bütün renkli çizgileri tek seferde bulur
  async function handleFindCurves() {
    if (!imageId || !matrix) return
    clearTimeout(retraceTimer.current)
    const traceId = ++lastTraceId.current
    setIsTracing(true)
    try {
      const found = await api.findCurves({
        image_id: imageId,
        tolerance: INITIAL_SETTINGS.tolerance,
        num_samples: settings.numSamples,
        axes_area: getAxesArea(calibration.axis_points),
        inside_axes_only: settings.insideAxesOnly,
      })
      if (traceId !== lastTraceId.current) return
      if (found.length === 0) {
        showToast('error', 'Renkli çizgi bulunamadı. Çizgi siyah veya griyse üstüne tıkla.')
        return
      }

      // Her çizgi grafikteki kendi rengiyle gösterilir
      const newCurves = found.map((item) => ({
        ...createCurve(),
        color_hex: item.hex,
        points: item.points.map((point) => createPoint(point.px, point.py, true)),
      }))
      const byCurveId = <T,>(getValue: (index: number) => T) =>
        Object.fromEntries(newCurves.map((curve, index) => [curve.id, getValue(index)]))

      setLineColors((current) => ({ ...current, ...byCurveId((index) => ({ bgr: found[index].bgr, hex: found[index].hex })) }))
      setConfidences((current) => ({ ...current, ...byCurveId((index) => found[index].confidence) }))
      // Benzer renkler sonradan ayar değişince de karışmasın
      setSettings((current) => ({ ...current, removeGrid: true, tolerance: Math.min(...found.map((item) => item.tolerance)) }))
      commit((current) => (current.image_id === imageId ? addFoundCurves(current, newCurves) : current))
      setMode('pan')
      showToast('success', `${found.length} çizgi bulundu.`)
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

  const isModalOpen = pendingAxis !== null || isPreviewOpen || !isWorking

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
        hasImage={isWorking}
        isHome={isHome}
        onGoHome={handleGoHome}
        graphCount={isWorking ? graphs.length : 0}
        onOpenGallery={handleOpenGallery}
        isUploading={isUploading}
        canUndo={canUndo}
        canRedo={canRedo}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen((isOpen) => !isOpen)}
        onModeChange={setMode}
        onUploadImage={handleUploadImage}
        onUndo={undo}
        onRedo={redo}
        onSaveProject={handleSaveProject}
        onLoadProject={handleLoadProject}
        onOpenPreview={() => setIsPreviewOpen(true)}
      />

      {view === 'gallery' ? (
        <GraphGallery graphs={graphs} finishedIds={finishedIds} onOpen={handleOpenGraph} onDownloadAll={handleDownloadAll} />
      ) : (
        <div className="flex min-h-0 flex-1">
          {isWorking && isSidebarOpen && (
            <ControlSidebar
              imageElement={imageElement}
              calibration={calibration}
              matrix={matrix}
              rmsError={rmsError}
              calibrationError={calibrationError}
              curves={curves}
              activeCurveId={activeCurveId}
              settings={settings}
              lineColor={lineColor}
              confidences={confidences}
              isPickingColor={mode === 'color_pick'}
              onScaleChange={handleScaleChange}
              onClearAxes={handleRestartAxes}
              onSelectCurve={(curveId) => commit((current) => ({ ...current, active_curve_id: curveId }))}
              onAddCurve={handleAddCurve}
              onUpdateCurve={(curveId, changes) =>
                commit((current) => updateCurve(current, curveId, () => changes), `edit-${curveId}-${Object.keys(changes)}`)}
              onDeleteCurve={handleDeleteCurve}
              onSettingsChange={handleSettingsChange}
              onPickColor={() => setMode('color_pick')}
            />
          )}

          <main className="flex min-w-0 flex-1 flex-col" onPointerDownCapture={leaveTextInput}>
            <StepGuide
                hasImage={isWorking}
              onReturn={graphs.length > 0 ? () => setView('gallery') : imageId ? () => setView('work') : null}
              calibration={calibration}
              isCalibrated={matrix !== null}
              calibrationError={calibrationError}
              pointCount={activeCurve?.points.length ?? 0}
              confidence={activeConfidence}
              mode={mode}
              isBusy={isUploading || isTracing}
              onUploadImage={handleUploadImage}
              onLoadSample={handleLoadSample}
              onModeChange={setMode}
              onScaleChange={handleScaleChange}
              onRestartAxes={handleRestartAxes}
              onAddCurve={handleAddCurve}
              onFindCurves={handleFindCurves}
              onDownload={() => handleExport('excel')}
              onNextGraph={nextGraph ? () => handleOpenGraph(nextGraph) : null}
            />
            {isWorking && matrix && <FormulaList curves={curves} calibration={calibration} />}
            {isWorking && imageId && (
              <div className="min-h-0 flex-1">
                <GraphCanvas
                  imageUrl={api.getImageUrl(imageId)}
                  cleanImageUrl={settings.removeGrid && hasPoints ? api.getCleanImageUrl(imageId) : null}
                  maskOverlayBase64={mask}
                  mode={mode}
                  axisPoints={calibration.axis_points}
                  curves={curves}
                  activeCurveId={activeCurveId}
                  revealedCurveId={revealedCurveId}
                  pendingPoint={pendingAxis}
                  selectedPointId={selectedPointId}
                  onPointSelected={handlePointSelected}
                  onAxisPointClick={(px, py, screen) => setPendingAxis({ px, py, screen })}
                  onCurvePointClick={handleCurvePointClick}
                  onColorPickClick={handleColorPickClick}
                  onPointMoved={handlePointMoved}
                  onPointDeleted={handlePointDeleted}
                  onCursorMove={setCursorPosition}
                  onImageLoaded={setImageElement}
                />
              </div>
            )}
          </main>

          {isWorking && hasPoints && (
            <DataPanel
              curves={curves}
              activeCurveId={activeCurveId}
              isCalibrated={matrix !== null}
              selectedPointId={selectedPointId}
              onPointSelected={handlePointSelected}
              onDeletePoint={(_curveId, pointId) => handlePointDeleted('curve', pointId)}
              onSortActiveCurve={handleSortActiveCurve}
              onClearActiveCurve={() => commit((current) => updateCurve(current, activeCurveId, () => ({ points: [] })))}
              onExport={handleExport}
              onCopyClipboard={handleCopyClipboard}
            />
          )}
        </div>
      )}

      <AxisPointModal
        isOpen={pendingAxis !== null}
        px={pendingAxis?.px ?? 0}
        py={pendingAxis?.py ?? 0}
        pointIndex={calibration.axis_points.length}
        screen={pendingAxis?.screen ?? { x: 0, y: 0 }}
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
      <Tooltip />
    </div>
  )
}
