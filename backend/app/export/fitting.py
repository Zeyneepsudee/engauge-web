import logging

import numpy as np
from scipy.optimize import curve_fit

from app.export.processor import _extract_unique_xy
from app.models import AxisScale, CurveFormula, CurveSeries

logger = logging.getLogger(__name__)

# Uyum (R²) bu değerin altındaysa formülü güvenilir saymıyoruz (1 = tam uyum)
MIN_R_SQUARED = 0.999
MIN_POINTS = 8
POWERS = ["", "x", "x²", "x³"]

# Her deneme (formül metni, formülün verdiği y değerleri) döner, uygulanamıyorsa None döner
Fit = tuple[str, np.ndarray] | None


# Sayıyı işaretiyle yazar: 5 -> " + 5", -3 -> " - 3"
def format_signed(value: float) -> str:
    return f" {'-' if value < 0 else '+'} {abs(value):.4g}"


# Katsayılardan polinom yazar: [3, 5] -> "3x + 5"
def format_polynomial(coefficients: np.ndarray, x_name: str = "x") -> str:
    text = f"{coefficients[0]:.4g}{POWERS[len(coefficients) - 1].replace('x', x_name)}"
    for index in range(1, len(coefficients)):
        text += format_signed(coefficients[index]) + POWERS[len(coefficients) - 1 - index].replace("x", x_name)
    return text


# Uyumu ölçer: 1'e ne kadar yakınsa formül noktalara o kadar iyi oturur
def compute_r_squared(y: np.ndarray, predicted: np.ndarray) -> float:
    total = np.sum((y - y.mean()) ** 2)
    if total == 0:
        return 1.0  # Yatay doğru: bütün y değerleri aynı
    return float(1 - np.sum((y - predicted) ** 2) / total)


# Doğru (derece 1), parabol (2) ve kübik (3)
def fit_polynomial(x: np.ndarray, y: np.ndarray, degree: int, x_name: str = "x") -> Fit:
    coefficients = np.polyfit(x, y, degree)
    return format_polynomial(coefficients, x_name), np.polyval(coefficients, x)


# Doğal logaritma: y = a·ln(x) + b
def fit_logarithm(x: np.ndarray, y: np.ndarray) -> Fit:
    if x.min() <= 0:
        return None  # Sıfır ve negatif sayının logaritması yok
    a, b = np.polyfit(np.log(x), y, 1)
    return f"{a:.4g}·ln(x){format_signed(b)}", a * np.log(x) + b


def exponential(x: np.ndarray, a: float, b: float) -> np.ndarray:
    return a * np.exp(b * x)


# Üstel: y = a·e^(bx)
def fit_exponential(x: np.ndarray, y: np.ndarray) -> Fit:
    positive = y > 0
    if positive.sum() < MIN_POINTS:
        return None
    # ln(y) = bx + ln(a) bir doğrudur, başlangıç tahminini buradan alıyoruz
    b, log_a = np.polyfit(x[positive], np.log(y[positive]), 1)
    try:
        a, b = curve_fit(exponential, x, y, p0=[np.exp(log_a), b])[0]
    except (RuntimeError, ValueError):
        return None  # Uygun değer bulunamadı
    return f"{a:.4g}·e^({b:.4g}x)", exponential(x, a, b)


def sine(x: np.ndarray, amplitude: float, frequency: float, phase: float, offset: float) -> np.ndarray:
    return amplitude * np.sin(frequency * x + phase) + offset


# Sinüs: y = a·sin(bx + c) + d
def fit_sine(x: np.ndarray, y: np.ndarray) -> Fit:
    best_fit, best_r_squared = None, 0.0

    # Dalga sayısını bilmediğimiz için 1'den 10'a kadar başlangıç tahmini veriyoruz
    for wave_count in range(1, 11):
        guess = [(y.max() - y.min()) / 2, 2 * np.pi * wave_count / (x[-1] - x[0]), 0, y.mean()]
        try:
            amplitude, frequency, phase, offset = curve_fit(sine, x, y, p0=guess)[0]
        except (RuntimeError, ValueError):
            continue  # Bu tahminle sonuç bulunamadı, sıradakini dene

        predicted = sine(x, amplitude, frequency, phase, offset)
        r_squared = compute_r_squared(y, predicted)
        if r_squared > best_r_squared:
            # Genlik eksi çıkarsa yarım tur (pi) kaydırıp artı yapıyoruz, açıyı -pi ile pi arasına alıyoruz
            if amplitude < 0:
                amplitude, phase = -amplitude, phase + np.pi
            phase = (phase + np.pi) % (2 * np.pi) - np.pi
            inside = format_polynomial([frequency, phase])
            best_fit = f"{amplitude:.4g}·sin({inside}){format_signed(offset)}", predicted
            best_r_squared = r_squared
    return best_fit


# Eğriye en uygun formülü bulur, bulamazsa formula None döner
def fit_curve(curve: CurveSeries, x_scale: AxisScale, y_scale: AxisScale) -> CurveFormula:
    result = CurveFormula(id=curve.id, name=curve.name, color_hex=curve.color_hex)
    x, y = _extract_unique_xy(curve.points)

    # Az noktaya her formül oturur ve yanıltır
    if len(x) < MIN_POINTS:
        return result

    # Logaritmik eksende değerin log10'u ile çalışıyoruz (kalibrasyondaki gibi)
    x_name = "x"
    if x_scale == AxisScale.LOG10:
        x, x_name = np.log10(x), "·log10(x)"
    if y_scale == AxisScale.LOG10:
        y = np.log10(y)

    # Basitten karmaşığa sıralı denemeler
    fits = [fit_polynomial(x, y, 1, x_name)]
    if x_scale == y_scale == AxisScale.LINEAR:
        fits += [fit_exponential(x, y), fit_logarithm(x, y)]
    fits += [fit_polynomial(x, y, 2, x_name), fit_polynomial(x, y, 3, x_name)]
    if x_scale == y_scale == AxisScale.LINEAR:
        fits.append(fit_sine(x, y))

    # Karmaşık formüle ancak hatayı yarıya indiriyorsa geçiyoruz, yoksa basit olan kalıyor
    best_text, best_error = None, 1 - MIN_R_SQUARED
    for fit in fits:
        if fit is None:
            continue
        text, predicted = fit
        error = 1 - compute_r_squared(y, predicted)
        if error < best_error / 2 or (best_text is None and error <= best_error):
            best_text, best_error = text, error

    if best_text is None:
        logger.info("No simple formula found for curve: %s", curve.name)
        return result

    result.formula = f"y = 10^({best_text})" if y_scale == AxisScale.LOG10 else f"y = {best_text}"
    result.r_squared = 1 - best_error
    return result
