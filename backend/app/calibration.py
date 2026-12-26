import logging

import numpy as np

from app.models import AxisScale, CalibrateResponse, CalibrationConfig, CurveSeries

logger = logging.getLogger(__name__)


# Eksen noktalarını iki tabloya ayırır: piksel konumları ve gerçek değerler
def get_pixels_and_targets(config: CalibrationConfig) -> tuple[np.ndarray, np.ndarray]:
    pixels = np.array([[p.px, p.py] for p in config.axis_points])
    targets = np.array([[p.real_x, p.real_y] for p in config.axis_points])

    # Logaritmik eksende değerin kendisiyle değil log10'u ile çalışıyoruz
    if config.x_scale == AxisScale.LOG10:
        targets[:, 0] = np.log10(targets[:, 0])
    if config.y_scale == AxisScale.LOG10:
        targets[:, 1] = np.log10(targets[:, 1])
    return pixels, targets


# Eksen noktalarını kontrol eder: sorun varsa hata mesajı, yoksa None döner
def find_input_error(config: CalibrationConfig) -> str | None:
    points = config.axis_points

    # Durum 1: Yeterli nokta yok
    if len(points) < 3:
        return "En az 3 eksen noktası gerekli."

    # Durum 2: Logaritmik eksende sıfır veya negatif değer (logaritması alınamaz)
    if config.x_scale == AxisScale.LOG10 and any(p.real_x <= 0 for p in points):
        return "Logaritmik X ekseninde değerler 0'dan büyük olmalı."
    if config.y_scale == AxisScale.LOG10 and any(p.real_y <= 0 for p in points):
        return "Logaritmik Y ekseninde değerler 0'dan büyük olmalı."

    pixels, targets = get_pixels_and_targets(config)

    # Durum 3: Noktalar aynı doğru üzerinde (5 pikselden az sapma da doğru sayılır)
    if np.linalg.matrix_rank(pixels - pixels.mean(axis=0), tol=5) < 2:
        return "Eksen noktaları aynı doğru üzerinde olmamalı."

    # Durum 4: Girilen gerçek değerler aynı doğru üzerinde (örneğin hepsinin X'i aynı)
    if np.linalg.matrix_rank(targets - targets.mean(axis=0)) < 2:
        return "Girilen değerler hem X hem Y yönünde farklılık göstermeli."

    return None


# Pikseli gerçek değere çeviren 3x3 matrisi hesaplar
def compute_matrix(pixels: np.ndarray, targets: np.ndarray) -> np.ndarray:
    # En küçük kareler: pixels * solution = targets denklemini en az hatayla çözer
    pixels_with_one = np.column_stack([pixels, np.ones(len(pixels))])
    solution = np.linalg.lstsq(pixels_with_one, targets, rcond=None)[0]
    return np.vstack([solution.T, [0, 0, 1]])


# Gerçek değerleri ters matrisle piksele çevirip tıklanan yerle karşılaştırır
def compute_rms_error(matrix: np.ndarray, pixels: np.ndarray, targets: np.ndarray) -> float:
    targets_with_one = np.column_stack([targets, np.ones(len(targets))])
    predicted_pixels = (targets_with_one @ np.linalg.inv(matrix).T)[:, :2]
    squared_distances = np.sum((predicted_pixels - pixels) ** 2, axis=1)
    return float(np.sqrt(np.mean(squared_distances)))


# Piksel konumunu grafikteki gerçek değere çevirir
class CoordinateMapper:
    def __init__(self):
        self.config = None
        self.matrix = None

    # Eksen noktalarından kalibrasyon yapar: (başarılı mı, hata mesajı, piksel hatası)
    def fit(self, config: CalibrationConfig) -> tuple[bool, str | None, float | None]:
        self.config = config
        self.matrix = None

        try:
            error_message = find_input_error(config)
            if error_message:
                return False, error_message, None

            pixels, targets = get_pixels_and_targets(config)
            matrix = compute_matrix(pixels, targets)
            rms_error = compute_rms_error(matrix, pixels, targets)
        except np.linalg.LinAlgError as error:
            # Durum 5: Matris hesaplanamadı
            logger.error("Matrix calculation failed: %s", error)
            return False, "Kalibrasyon hesaplanamadı. Eksen noktalarını kontrol edin.", None

        self.matrix = matrix
        return True, None, rms_error

    def get_matrix(self) -> list[list[float]] | None:
        if self.matrix is None:
            return None
        return self.matrix.tolist()

    # Tek bir pikseli gerçek değere çevirir (önce fit çalışmış olmalı)
    def pixel_to_data(self, px: float, py: float) -> tuple[float, float]:
        x, y, _ = self.matrix @ [px, py, 1]

        # Logaritmik eksende log10'u geri alıyoruz
        if self.config.x_scale == AxisScale.LOG10:
            x = 10 ** x
        if self.config.y_scale == AxisScale.LOG10:
            y = 10 ** y
        return float(x), float(y)

    # Eğrilerdeki bütün noktaların gerçek değerlerini yeniden hesaplar
    def recalculate_curves(self, curves: list[CurveSeries]) -> list[CurveSeries]:
        for curve in curves:
            for point in curve.points:
                if self.matrix is None:
                    # Kalibrasyon yoksa eski değerler geçersizdir
                    point.real_x, point.real_y = None, None
                else:
                    point.real_x, point.real_y = self.pixel_to_data(point.px, point.py)
        return curves


# Kalibrasyonu yapar, eğrileri günceller ve API cevabını hazırlar
def calibrate(config: CalibrationConfig, curves: list[CurveSeries]) -> CalibrateResponse:
    mapper = CoordinateMapper()
    is_calibrated, error_message, rms_error = mapper.fit(config)

    if is_calibrated:
        logger.info("Calibrated with %d points, RMS error: %.3f px", len(config.axis_points), rms_error)
    else:
        logger.warning("Calibration failed: %s", error_message)

    return CalibrateResponse(
        is_calibrated=is_calibrated,
        error_message=error_message,
        matrix_px_to_work=mapper.get_matrix(),
        rms_pixel_error=rms_error,
        curves=mapper.recalculate_curves(curves),
    )
