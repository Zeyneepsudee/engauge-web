from typing import NamedTuple

import cv2
import numpy as np

from app.vision.color_filter import create_color_mask
from app.vision.curve_tracer import trace_curve
from app.vision.preprocessor import color_distance, get_background_bgr, remove_gridlines, to_lab

MIN_CHROMA = 14  # bundan az renkli pikseller (siyah, gri) eksen veya yazı olabilir
MIN_CONTRAST = 20  # arka plana bundan yakın renkler sayılmaz
MIN_CURVE_WIDTH = 0.25  # eğri, görselin en az %25'i kadar geniş olmalı (lejant ve yazılar elenir)
MIN_CONFIDENCE = 25
MAX_CURVES = 10
MAX_COLORS = 30  # denenecek en fazla renk
SAME_COLOR = 12  # bundan yakın iki renk aynı çizginindir


Area = tuple[float, float, float, float]  # sol, üst, sağ, alt


class FoundCurve(NamedTuple):
    bgr: tuple[int, int, int]
    points: list[tuple[float, float]]
    confidence: int
    tolerance: int


# Verilen piksellerde en çok geçen renk
def get_most_common_bgr(pixels: np.ndarray) -> tuple[int, int, int]:
    levels = (pixels // 16).astype(np.int32)
    groups = levels[:, 0] * 256 + levels[:, 1] * 16 + levels[:, 2]
    b, g, r = np.median(pixels[groups == np.bincount(groups).argmax()], axis=0)
    return int(b), int(g), int(r)


# Görseldeki farklı renkleri, en çok yer kaplayandan başlayarak bulur
def find_colors(img_bgr: np.ndarray) -> list[tuple[int, int, int]]:
    chroma = np.linalg.norm(to_lab(img_bgr)[:, :, 1:], axis=2)
    contrast = color_distance(img_bgr, get_background_bgr(img_bgr))
    # Kenarlar bulanıktır; gerçek renk, çizginin zeminden en farklı olan orta kısmındadır
    is_center = contrast > 0.8 * cv2.dilate(contrast, np.ones((5, 5), np.uint8))
    remaining = (chroma > MIN_CHROMA) & (contrast > MIN_CONTRAST) & is_center
    min_pixels = img_bgr.shape[1] * MIN_CURVE_WIDTH

    colors: list[tuple[int, int, int]] = []
    while remaining.sum() > min_pixels and len(colors) < MAX_COLORS:
        color = get_most_common_bgr(img_bgr[remaining])
        colors.append(color)
        # Bu rengi ve çevresindeki soluk kenar piksellerini çıkar, kalanlarda devam et
        found = (color_distance(img_bgr, color) < SAME_COLOR).astype(np.uint8)
        remaining &= cv2.dilate(found, np.ones((7, 7), np.uint8)) == 0
    return colors


# Benzer renkli çizgiler karışmasın diye toleransı en yakın rengin yarısına kadar düşürür
def limit_tolerance(color: tuple[int, int, int], colors: list[tuple[int, int, int]], tolerance: int) -> int:
    others = [other for other in colors if other != color]
    if not others:
        return tolerance
    nearest = color_distance(np.array([others], np.uint8), color).min()
    return min(tolerance, int(nearest / 2))


# Bulunan renk ince bir çizgi mi? Dolu alanlar (sütun, pasta) çizgi değildir.
def is_thin(mask: np.ndarray) -> bool:
    heights = np.count_nonzero(mask, axis=0)
    return np.median(heights[heights > 0]) < 0.1 * mask.shape[0]


# Noktaların çoğu eksenlerin içinde mi? Renkli başlıklar dışarıda kalır.
def is_inside(points: list[tuple[float, float]], area: Area) -> bool:
    left, top, right, bottom = area
    inside_count = sum(left <= x <= right and top <= y <= bottom for x, y in points)
    return inside_count > len(points) / 2


# Görseldeki bütün renkli çizgileri bulur (yukarıdan aşağıya sıralı)
def find_curves(
    img_bgr: np.ndarray,
    tolerance: int = 30,
    num_samples: int = 50,
    axes_area: Area | None = None,
    inside_axes_only: bool = False,
) -> list[FoundCurve]:
    image = remove_gridlines(img_bgr)
    roi = axes_area if inside_axes_only else None
    colors = find_colors(image)

    curves = []
    for color in colors:
        color_tolerance = limit_tolerance(color, colors, tolerance)
        points, confidence = trace_curve(image, color, color_tolerance, num_samples, roi)
        if points and axes_area and not is_inside(points, axes_area):
            # Aynı renkteki başlık bulundu, bir de sadece eksenlerin içine bak
            points, confidence = trace_curve(image, color, color_tolerance, num_samples, axes_area)
        if not points or confidence < MIN_CONFIDENCE:
            continue
        is_wide = points[-1][0] - points[0][0] > MIN_CURVE_WIDTH * image.shape[1]
        if is_wide and is_thin(create_color_mask(image, color, color_tolerance)):
            curves.append(FoundCurve(color, points, confidence, color_tolerance))

    curves = curves[:MAX_CURVES]
    return sorted(curves, key=lambda curve: np.mean([y for _, y in curve.points]))
