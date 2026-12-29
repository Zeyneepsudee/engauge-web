import type { AxisPoint, CalibrationConfig, CurveSeries, DataPoint, ProjectState } from '../types/api'

export const LOW_CONFIDENCE = 60 // güven puanı bundan düşükse kullanıcı uyarılır
const CURVE_COLORS = ['#f59f00', '#12b886', '#d1368b', '#7b3fb5', '#2f5fd0', '#e4572e']

// --- Oluşturma ---

// Kullanılmayan ilk "Çizgi N" adını ve sıradaki rengi verir
export function createCurve(existing: CurveSeries[] = []): CurveSeries {
  let number = existing.length + 1
  while (existing.some((curve) => curve.name === `Çizgi ${number}`)) number++
  return {
    id: crypto.randomUUID(),
    name: `Çizgi ${number}`,
    color_hex: CURVE_COLORS[(number - 1) % CURVE_COLORS.length],
    visible: true,
    points: [],
  }
}

export function createProject(): ProjectState {
  const curve = createCurve()
  return {
    image_id: null,
    image_url: null,
    image_width: 0,
    image_height: 0,
    calibration: { x_scale: 'linear', y_scale: 'linear', axis_points: [] },
    curves: [curve],
    active_curve_id: curve.id,
  }
}

// Bulunan çizgileri projeye ekler. Elle nokta eklenmiş çizgiler korunur, diğerlerinin yerine yenileri gelir.
export function addFoundCurves(project: ProjectState, found: CurveSeries[]): ProjectState {
  const kept = project.curves.filter((curve) => curve.points.some((point) => !point.is_auto))
  const curves = [...kept]
  for (const curve of found) curves.push({ ...curve, name: createCurve(curves).name })
  return { ...project, curves, active_curve_id: found[0].id }
}

export function createPoint(px: number, py: number, isAuto = false): DataPoint {
  return { id: crypto.randomUUID(), px, py, real_x: null, real_y: null, is_auto: isAuto }
}

// --- Güncelleme (hepsi yeni nesne döner, eskisini değiştirmez) ---

export function updateCurve(
  project: ProjectState, curveId: string | null, change: (curve: CurveSeries) => Partial<CurveSeries>,
): ProjectState {
  return {
    ...project,
    curves: project.curves.map((curve) => (curve.id === curveId ? { ...curve, ...change(curve) } : curve)),
  }
}

export function setAxisPoints(project: ProjectState, change: (points: AxisPoint[]) => AxisPoint[]): ProjectState {
  const { calibration } = project
  return { ...project, calibration: { ...calibration, axis_points: change(calibration.axis_points) } }
}

// --- Koordinat hesabı ---

// Eksen noktalarını çevreleyen dikdörtgen: [sol, üst, sağ, alt] piksel
export function getAxesArea(points: AxisPoint[]): [number, number, number, number] {
  const xs = points.map((point) => point.px)
  const ys = points.map((point) => point.py)
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

// Pikseli gerçek değere çevirir (backend'deki pixel_to_data ile aynı işlem)
export function pixelToReal(
  matrix: number[][], calibration: CalibrationConfig, px: number, py: number,
): { x: number; y: number } {
  const [rowX, rowY] = matrix
  const x = rowX[0] * px + rowX[1] * py + rowX[2]
  const y = rowY[0] * px + rowY[1] * py + rowY[2]
  return {
    x: calibration.x_scale === 'log10' ? 10 ** x : x,
    y: calibration.y_scale === 'log10' ? 10 ** y : y,
  }
}

// Bütün noktaların gerçek değerlerini doldurur; kalibrasyon yoksa null yapar
export function fillRealValues(
  curves: CurveSeries[], matrix: number[][] | null, calibration: CalibrationConfig,
): CurveSeries[] {
  return curves.map((curve) => ({
    ...curve,
    points: curve.points.map((point) => {
      if (!matrix) return { ...point, real_x: null, real_y: null }
      const { x, y } = pixelToReal(matrix, calibration, point.px, point.py)
      return { ...point, real_x: x, real_y: y }
    }),
  }))
}

// --- Dosya ve metin ---

// Proje dosyasını okur; alanların ayrıntılı kontrolünü backend yapar
export function parseProject(text: string): ProjectState {
  let data: Partial<ProjectState> | null
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Dosya geçerli bir JSON değil.')
  }
  if (!data?.image_id || !Array.isArray(data.calibration?.axis_points) || !Array.isArray(data.curves)) {
    throw new Error('Bu dosya bir Engauge Studio projesi değil.')
  }

  const curves = data.curves.length > 0 ? data.curves : [createCurve()]
  const activeExists = curves.some((curve) => curve.id === data.active_curve_id)
  return {
    ...createProject(),
    ...data,
    curves,
    active_curve_id: activeExists ? data.active_curve_id! : curves[0].id,
  }
}

// Excel'e yapıştırılabilen, sekmeyle ayrılmış tablo
export function curveToTsv(curve: CurveSeries): string {
  return ['X\tY', ...curve.points.map((point) => `${point.real_x}\t${point.real_y}`)].join('\n')
}

export function formatNumber(value: number): string {
  const size = Math.abs(value)
  if (size !== 0 && (size >= 1e6 || size < 1e-3)) return value.toExponential(3)
  return value.toFixed(3)
}
