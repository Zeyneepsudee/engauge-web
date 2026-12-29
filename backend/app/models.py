# ORTAK SÖZLEŞME: Alan adları frontend/src/types/api.ts ile birebir aynı olmalı
from enum import Enum
from typing import Literal

from pydantic import BaseModel

# OpenCV renkleri RGB değil BGR (mavi, yeşil, kırmızı) sırasıyla tutar
BGR = tuple[int, int, int]


# Eksen türü: doğrusal veya logaritmik
class AxisScale(str, Enum):
    LINEAR = "linear"
    LOG10 = "log10"


# --- Ortak veri modelleri ---

# Kalibrasyon noktası: piksel konumu (px, py) ve gerçek değeri (real_x, real_y)
class AxisPoint(BaseModel):
    id: str
    px: float
    py: float
    real_x: float
    real_y: float


# Eksen türleri ve kalibrasyon noktaları
class CalibrationConfig(BaseModel):
    x_scale: AxisScale = AxisScale.LINEAR
    y_scale: AxisScale = AxisScale.LINEAR
    axis_points: list[AxisPoint] = []


# Eğri üzerindeki nokta (kalibrasyon yapılmadıysa gerçek değerler None olur)
class DataPoint(BaseModel):
    id: str
    px: float
    py: float
    real_x: float | None = None
    real_y: float | None = None
    is_auto: bool = False


# Bir eğri ve noktaları
class CurveSeries(BaseModel):
    id: str
    name: str
    color_hex: str
    visible: bool = True
    points: list[DataPoint] = []


# Projenin tamamı (kaydet/yükle için)
class ProjectState(BaseModel):
    image_id: str | None = None
    image_url: str | None = None
    image_width: int = 0
    image_height: int = 0
    calibration: CalibrationConfig = CalibrationConfig()
    curves: list[CurveSeries] = []
    active_curve_id: str | None = None


# --- Görsel ve kalibrasyon (Kişi 1) ---

class ImageUploadResponse(BaseModel):
    image_id: str
    width: int
    height: int
    url: str


# PDF'te bulunan bir grafik ve olduğu sayfa
class FoundGraph(ImageUploadResponse):
    page_number: int


class CalibrateRequest(BaseModel):
    calibration: CalibrationConfig
    curves: list[CurveSeries] = []


class CalibrateResponse(BaseModel):
    is_calibrated: bool
    error_message: str | None = None
    matrix_px_to_work: list[list[float]] | None = None
    rms_pixel_error: float | None = None
    curves: list[CurveSeries] = []


class ProjectValidateResponse(BaseModel):
    valid: bool
    message: str | None = None
    calibration_result: CalibrateResponse


# --- Vision (Kişi 2) ---

class PixelPoint(BaseModel):
    px: float
    py: float


class PickColorRequest(BaseModel):
    image_id: str
    px: float
    py: float
    radius: int = 2


class PickColorResponse(BaseModel):
    bgr: BGR
    hex: str


class PreviewMaskRequest(BaseModel):
    image_id: str
    target_bgr: BGR
    tolerance: int = 30
    remove_grid: bool = False


class PreviewMaskResponse(BaseModel):
    mask_png_base64: str


class AutoTraceRequest(BaseModel):
    image_id: str
    target_bgr: BGR
    tolerance: int = 30
    num_samples: int = 50
    remove_grid: bool = False
    roi: tuple[float, float, float, float] | None = None


class AutoTraceResponse(BaseModel):
    points: list[PixelPoint]
    confidence: int = 0  # 0-100, çizginin ne kadarı gerçekten görüldü


class FindCurvesRequest(BaseModel):
    image_id: str
    tolerance: int = 30
    num_samples: int = 50
    axes_area: tuple[float, float, float, float] | None = None
    inside_axes_only: bool = False


class FoundCurveResponse(BaseModel):
    bgr: BGR
    hex: str
    points: list[PixelPoint]
    confidence: int
    tolerance: int


class FindCurvesResponse(BaseModel):
    curves: list[FoundCurveResponse]


class SnapRequest(BaseModel):
    image_id: str
    px: float
    py: float
    target_bgr: BGR | None = None
    search_radius: int = 12
    tolerance: int = 35


class SnapResponse(BaseModel):
    px: float
    py: float
    snapped: bool


# --- Export (Kişi 3) ---

class ExportRequest(BaseModel):
    curves: list[CurveSeries]


class ExportProcessRequest(BaseModel):
    curves: list[CurveSeries]
    operation: Literal["sort", "interpolate", "smooth"]
    method: Literal["linear", "cubic"] = "linear"
    num_points: int = 100
    window_size: int = 5


class ProcessedPoint(BaseModel):
    x: float
    y: float


# Sıralanmış, interpole edilmiş veya yumuşatılmış eğri
class ProcessedCurve(BaseModel):
    id: str
    name: str
    color_hex: str
    points: list[ProcessedPoint]


class ExportProcessResponse(BaseModel):
    curves: list[ProcessedCurve]


class FormulaRequest(BaseModel):
    curves: list[CurveSeries]
    x_scale: AxisScale = AxisScale.LINEAR
    y_scale: AxisScale = AxisScale.LINEAR


# Eğriye uyan yaklaşık formül (basit bir formül bulunamadıysa None)
class CurveFormula(BaseModel):
    id: str
    name: str
    color_hex: str
    formula: str | None = None
    r_squared: float | None = None


class FormulaResponse(BaseModel):
    formulas: list[CurveFormula]
