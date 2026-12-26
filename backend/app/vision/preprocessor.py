from pathlib import Path

import cv2
import numpy as np

# LAB renk mesafeleri: 0 aynı renk, yaklaşık 100 siyah ile beyaz arası
MIN_LINE_DISTANCE = 6  # arka plandan bu kadar farklı olmayan piksel çizgi sayılmaz
PALE_DISTANCE = 30  # arka plana bu kadar yakın renkler soluktur
GRAY_DISTANCE = 60  # gri ızgara için sınır (siyah çizgiler korunur)
GRAY_CHROMA = 12  # renk canlılığı bundan azsa gri kabul edilir
MAX_GRID_THICKNESS = 6  # piksel


# Görseli okur (cv2.imread Windows'ta Türkçe karakterli yolları açamaz)
def load_image_bgr(path: str | Path) -> np.ndarray:
    data = np.fromfile(path, np.uint8)
    image = cv2.imdecode(data, cv2.IMREAD_COLOR) if data.size else None
    if image is None:
        raise ValueError("Dosya geçerli bir görsel değil.")

    # Saydam PNG'lerde saydam yerler siyah okunur, bu yüzden beyaz zemine yerleştiriyoruz
    raw = cv2.imdecode(data, cv2.IMREAD_UNCHANGED)
    if raw is not None and raw.ndim == 3 and raw.shape[2] == 4 and raw.dtype == np.uint8:
        alpha = raw[:, :, 3:] / 255
        image = np.round(raw[:, :, :3] * alpha + 255 * (1 - alpha)).astype(np.uint8)
    return image


# BGR görseli LAB'a çevirir (LAB'da mesafe, gözün gördüğü renk farkına yakındır)
def to_lab(img_bgr: np.ndarray) -> np.ndarray:
    return cv2.cvtColor(img_bgr.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)


# Her pikselin verilen renge LAB mesafesini hesaplar
def color_distance(img_bgr: np.ndarray, bgr: tuple[int, int, int]) -> np.ndarray:
    color = to_lab(np.array([[bgr]], np.uint8))[0, 0]
    return np.linalg.norm(to_lab(img_bgr) - color, axis=2)


# Arka plan rengi: görselde en çok geçen renk
def get_background_bgr(img_bgr: np.ndarray) -> tuple[int, int, int]:
    # Benzer renkler aynı gruba düşsün diye her kanalı 16 seviyeye indiriyoruz
    levels = (img_bgr // 16).astype(np.int32)
    groups = levels[:, :, 0] * 256 + levels[:, :, 1] * 16 + levels[:, :, 2]
    largest = np.bincount(groups.ravel()).argmax()
    b, g, r = np.median(img_bgr[groups == largest], axis=0)
    return int(b), int(g), int(r)


# İnce, yatay veya dikey, gri ya da soluk ızgara çizgilerini arka plan rengine boyar
def remove_gridlines(img_bgr: np.ndarray) -> np.ndarray:
    background = get_background_bgr(img_bgr)
    distance = color_distance(img_bgr, background)
    chroma = np.linalg.norm(to_lab(img_bgr)[:, :, 1:], axis=2)

    # Izgara olabilecek pikseller: arka plandan farklı, ama gri veya soluk
    is_gray = (chroma < GRAY_CHROMA) & (distance < GRAY_DISTANCE)
    is_pale = distance < PALE_DISTANCE
    candidates = ((distance > MIN_LINE_DISTANCE) & (is_gray | is_pale)).astype(np.uint8)

    # Kalın gri alanlar çizgi değildir
    thick = cv2.morphologyEx(candidates, cv2.MORPH_OPEN, np.ones((MAX_GRID_THICKNESS + 1,) * 2, np.uint8))

    height, width = candidates.shape
    grid = np.zeros_like(candidates)
    for length, is_horizontal in [(max(20, width // 15), True), (max(20, height // 15), False)]:
        gap_kernel = np.ones((1, 9) if is_horizontal else (9, 1), np.uint8)
        line_kernel = np.ones((1, length) if is_horizontal else (length, 1), np.uint8)
        # Önce kesik çizgilerin boşluklarını kapat, sonra yalnızca uzun çizgileri bırak
        joined = cv2.morphologyEx(candidates, cv2.MORPH_CLOSE, gap_kernel)
        grid |= cv2.morphologyEx(joined, cv2.MORPH_OPEN, line_kernel)

    result = img_bgr.copy()
    result[(grid & candidates & (1 - thick)) == 1] = background
    return result
