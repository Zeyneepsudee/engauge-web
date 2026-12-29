import type {
  AutoTraceRequest, AutoTraceResponse, CalibrateResponse, CalibrationConfig, CurveFormula, CurveSeries, ExportFormat,
  ExportProcessRequest, ExportProcessResponse, FindCurvesRequest, FoundCurve, FoundGraph, ImageUploadResponse, PickColorResponse,
  PreviewMaskRequest, PreviewMaskResponse, ProcessedCurve, ProjectState, ProjectValidateResponse,
  SnapRequest, SnapResponse,
} from '../types/api'

const BASE_URL = 'http://localhost:8000'

// --- Ortak yardımcılar ---

// Başarısız cevaptan kullanıcıya gösterilecek mesajı çıkarır
async function readErrorMessage(response: Response): Promise<string> {
  const body = await response.json().catch(() => null)
  const detail = body?.detail

  // FastAPI'nin kendi 404 mesajı: adres henüz sunucuda yok
  if (response.status === 404 && detail === 'Not Found') return 'Bu özellik henüz sunucuda yok.'
  if (response.status === 422) return 'Gönderilen veri geçersiz.'
  if (typeof detail === 'string') return detail
  return `Sunucu hatası (${response.status}).`
}

async function request(path: string, options?: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetch(BASE_URL + path, options)
  } catch {
    throw new Error('Sunucuya ulaşılamadı. Backend çalışıyor mu?')
  }
  if (!response.ok) throw new Error(await readErrorMessage(response))
  return response
}

function sendJson(path: string, body: unknown): Promise<Response> {
  return request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const response = await sendJson(path, body)
  return response.json()
}

export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Beklenmeyen bir hata oluştu.'
}

// Tarayıcıya dosya indirtir
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  // İndirme başlayana kadar adres geçerli kalsın
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// --- Görsel ve kalibrasyon (Kişi 1) ---

export function getImageUrl(imageId: string): string {
  return `${BASE_URL}/api/images/${encodeURIComponent(imageId)}`
}

export async function uploadImage(file: File): Promise<ImageUploadResponse> {
  const form = new FormData()
  form.append('file', file)
  const response = await request('/api/images/upload', { method: 'POST', body: form })
  return response.json()
}

// PDF'in bütün sayfalarındaki grafikleri bulur
export async function findGraphs(file: File): Promise<FoundGraph[]> {
  const form = new FormData()
  form.append('file', file)
  const response = await request('/api/images/find-graphs', { method: 'POST', body: form })
  return response.json()
}

export function calibrateAndRecalculate(calibration: CalibrationConfig, curves: CurveSeries[]) {
  return postJson<CalibrateResponse>('/api/calibrate', { calibration, curves })
}

export function validateProject(project: ProjectState) {
  return postJson<ProjectValidateResponse>('/api/project/validate', project)
}

// --- Vision (Kişi 2) ---

export function pickColor(imageId: string, px: number, py: number, radius = 2) {
  return postJson<PickColorResponse>('/api/vision/pick-color', { image_id: imageId, px, py, radius })
}

export async function previewMask(params: PreviewMaskRequest): Promise<string> {
  const result = await postJson<PreviewMaskResponse>('/api/vision/preview-mask', params)
  return result.mask_png_base64
}

export function autoTrace(params: AutoTraceRequest) {
  return postJson<AutoTraceResponse>('/api/vision/auto-trace', params)
}

export async function findCurves(params: FindCurvesRequest): Promise<FoundCurve[]> {
  const result = await postJson<{ curves: FoundCurve[] }>('/api/vision/find-curves', params)
  return result.curves
}

// Izgarası silinmiş görselin adresi
export function getCleanImageUrl(imageId: string): string {
  return `${BASE_URL}/api/vision/clean-image/${encodeURIComponent(imageId)}`
}

export function snapToCurve(params: SnapRequest) {
  return postJson<SnapResponse>('/api/vision/snap', params)
}

// --- Export (Kişi 3) ---

export async function processCurves(params: ExportProcessRequest): Promise<ProcessedCurve[]> {
  const result = await postJson<ExportProcessResponse>('/api/export/process', params)
  return result.curves
}

export async function findFormulas(curves: CurveSeries[], calibration: CalibrationConfig): Promise<CurveFormula[]> {
  const result = await postJson<{ formulas: CurveFormula[] }>('/api/export/formula', {
    curves, x_scale: calibration.x_scale, y_scale: calibration.y_scale,
  })
  return result.formulas
}

const EXPORT_EXTENSIONS: Record<ExportFormat, string> = { csv: 'csv', excel: 'xlsx', json: 'json' }

export async function downloadExport(format: ExportFormat, curves: CurveSeries[]): Promise<void> {
  const response = await sendJson(`/api/export/${format}`, { curves })
  saveBlob(await response.blob(), `digitized_data.${EXPORT_EXTENSIONS[format]}`)
}
