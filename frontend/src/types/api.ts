// ORTAK SÖZLEŞME: Alan adları backend/app/models.py ile birebir aynı olmalı

// --- Ortak veri modelleri ---

export type AxisScale = "linear" | "log10";

export type InteractionMode =
  | "pan"
  | "calibrate"
  | "manual_point"
  | "color_pick"
  | "erase";

// OpenCV renk sırası: mavi, yeşil, kırmızı
export type BGR = [number, number, number];

// Piksel konumlarında tam sayı değer, pikselin merkezidir (OpenCV ile aynı)
export interface AxisPoint {
  id: string;
  px: number;
  py: number;
  real_x: number;
  real_y: number;
}

export interface CalibrationConfig {
  x_scale: AxisScale;
  y_scale: AxisScale;
  axis_points: AxisPoint[];
}

// Kalibrasyon yapılmadıysa real_x ve real_y null olur
export interface DataPoint {
  id: string;
  px: number;
  py: number;
  real_x: number | null;
  real_y: number | null;
  is_auto: boolean;
}

export interface CurveSeries {
  id: string;
  name: string;
  color_hex: string;
  visible: boolean;
  points: DataPoint[];
}

export interface ProjectState {
  image_id: string | null;
  image_url: string | null;
  image_width: number;
  image_height: number;
  calibration: CalibrationConfig;
  curves: CurveSeries[];
  active_curve_id: string | null;
}

export interface ProcessedPoint {
  x: number;
  y: number;
}

export interface ProcessedCurve {
  id: string;
  name: string;
  color_hex: string;
  points: ProcessedPoint[];
}

// --- Görsel ve kalibrasyon istekleri ---

export interface HealthResponse {
  status: string;
}

export interface ImageUploadResponse {
  image_id: string;
  width: number;
  height: number;
  url: string;
}

// PDF'te bulunan bir grafik ve olduğu sayfa
export interface FoundGraph extends ImageUploadResponse {
  page_number: number;
}

export interface CalibrateRequest {
  calibration: CalibrationConfig;
  curves: CurveSeries[];
}

export interface CalibrateResponse {
  is_calibrated: boolean;
  error_message: string | null;
  matrix_px_to_work: number[][] | null;
  rms_pixel_error: number | null;
  curves: CurveSeries[];
}

export interface ProjectValidateResponse {
  valid: boolean;
  message: string | null;
  calibration_result: CalibrateResponse;
}

// --- Vision istekleri ---

export interface PixelPoint {
  px: number;
  py: number;
}

export interface PickColorRequest {
  image_id: string;
  px: number;
  py: number;
  radius: number;
}

export interface PickColorResponse {
  bgr: BGR;
  hex: string;
}

export interface PreviewMaskRequest {
  image_id: string;
  target_bgr: BGR;
  tolerance: number;
  remove_grid: boolean;
}

export interface PreviewMaskResponse {
  mask_png_base64: string;
}

export interface AutoTraceRequest {
  image_id: string;
  target_bgr: BGR;
  tolerance: number;
  num_samples: number;
  remove_grid: boolean;
  roi: [number, number, number, number] | null;
}

export interface AutoTraceResponse {
  points: PixelPoint[];
  confidence: number; // 0-100
}

export interface FindCurvesRequest {
  image_id: string;
  tolerance: number;
  num_samples: number;
  axes_area: [number, number, number, number] | null;
  inside_axes_only: boolean;
}

export interface FoundCurve extends AutoTraceResponse, PickColorResponse {
  tolerance: number;
}

export interface SnapRequest {
  image_id: string;
  px: number;
  py: number;
  target_bgr: BGR | null;
  search_radius: number;
  tolerance: number;
}

export interface SnapResponse {
  px: number;
  py: number;
  snapped: boolean;
}

// --- Export istekleri ---

export type ExportFormat = "csv" | "excel" | "json";
export type ProcessOperation = "sort" | "interpolate" | "smooth";
export type InterpolationMethod = "linear" | "cubic";

export interface ExportRequest {
  curves: CurveSeries[];
}

export interface ExportProcessRequest {
  curves: CurveSeries[];
  operation: ProcessOperation;
  method: InterpolationMethod;
  num_points: number;
  window_size: number;
}

export interface ExportProcessResponse {
  curves: ProcessedCurve[];
}

// --- Bileşen prop'ları ---

export type PointKind = "axis" | "curve";

export interface GraphCanvasProps {
  imageUrl: string | null;
  maskOverlayBase64: string | null;
  cleanImageUrl: string | null; // ızgarası silinmiş görsel
  mode: InteractionMode;
  axisPoints: AxisPoint[];
  curves: CurveSeries[];
  activeCurveId: string | null;
  // Yeni çıkarılan çizgi: noktaları soldan sağa sırayla belirir
  revealedCurveId: string | null;
  // Değeri girilmeyi bekleyen eksen noktası; grafikte işaretli durur
  pendingPoint: { px: number; py: number } | null;
  // screen: tıklanan yerin penceredeki konumu
  onAxisPointClick: (px: number, py: number, screen: { x: number; y: number }) => void;
  onCurvePointClick: (px: number, py: number) => void;
  onColorPickClick: (px: number, py: number) => void;
  // Sürükleme bitince (fare bırakılınca) bir kez çağrılır
  onPointMoved: (
    kind: PointKind,
    pointId: string,
    newPx: number,
    newPy: number,
  ) => void;
  onPointDeleted: (kind: PointKind, pointId: string) => void;
  // Seçili nokta: değeri grafikte yazar, tablodaki satırı işaretlenir
  selectedPointId: string | null;
  onPointSelected: (pointId: string | null) => void;
  // İmleç görselin dışındaysa null, null gelir
  onCursorMove: (px: number | null, py: number | null) => void;
  onImageLoaded?: (img: HTMLImageElement) => void;
}

export interface MagnifierLoupeProps {
  imageElement: HTMLImageElement | null;
  cursorPx: number | null;
  cursorPy: number | null;
  zoomFactor?: number;
  size?: number;
}

export interface AxisPointModalProps {
  isOpen: boolean;
  px: number;
  py: number;
  // 0'dan başlar (axis_points.length verilebilir), ekranda 1 fazlası gösterilir
  pointIndex: number;
  screen: { x: number; y: number };
  onConfirm: (realX: number, realY: number) => void;
  onCancel: () => void;
}

export interface DataPanelProps {
  curves: CurveSeries[];
  activeCurveId: string | null;
  isCalibrated: boolean;
  selectedPointId: string | null;
  onPointSelected: (pointId: string | null) => void;
  onDeletePoint: (curveId: string, pointId: string) => void;
  onSortActiveCurve: () => void;
  onClearActiveCurve: () => void;
  onExport: (format: ExportFormat) => void;
  onCopyClipboard: () => void;
}

export interface PreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  calibration: CalibrationConfig;
  curves: CurveSeries[];
  onRequestProcess: (
    operation: ProcessOperation,
    method: InterpolationMethod,
    numPoints: number,
    windowSize: number,
  ) => Promise<ProcessedCurve[]>;
}

export interface CurveFormula {
  id: string;
  name: string;
  color_hex: string;
  formula: string | null;
  r_squared: number | null;
}
