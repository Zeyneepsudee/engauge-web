import base64

import cv2
import numpy as np

from app.vision.preprocessor import color_distance, get_background_bgr, remove_gridlines

BACKGROUND_DISTANCE = 12  # arka plana bundan yakın renkler arka plan sayılır
SEARCH_RATIO = 0.008  # çizgi, görselin uzun kenarının bu oranı kadar uzakta aranır
PIXEL_PENALTY = 15  # çizgiden uzaklaşan her piksel için ceza
SAME_COLOR_DISTANCE = 15
MIN_BLOB_AREA = 4  # bundan küçük lekeler gürültüdür
MASK_RGBA = (34, 211, 238, 150)  # yarı saydam cyan


# Tıklanan yere en yakın çizginin gerçek rengini seçer
def pick_color_bgr(img_bgr: np.ndarray, px: int, py: int, radius: int = 2) -> tuple[int, int, int]:
    height, width = img_bgr.shape[:2]
    px, py = min(max(px, 0), width - 1), min(max(py, 0), height - 1)

    # Tıklama çizgiyi biraz kaçırabilir, bu yüzden çevresine de bakıyoruz
    search_radius = max(radius, round(max(height, width) * SEARCH_RATIO))
    top, left = max(py - search_radius, 0), max(px - search_radius, 0)
    area = (slice(top, py + search_radius + 1), slice(left, px + search_radius + 1))
    background = get_background_bgr(img_bgr)

    # Izgara çizgisi eğri sanılmasın diye ızgarasız görselde arıyoruz
    window = remove_gridlines(img_bgr)[area]
    contrast = color_distance(window, background)
    is_line = contrast > BACKGROUND_DISTANCE
    if not is_line.any():
        return background  # yakında çizgi yok

    # Tıklanan yere en yakın çizgi pikseli
    rows, cols = np.indices(contrast.shape)
    click_distance = np.where(is_line, np.hypot(rows + top - py, cols + left - px), np.inf)
    row, col = np.unravel_index(click_distance.argmin(), contrast.shape)

    # Çizginin kenarları arka planla karışıp soluklaşır. Bu yüzden o pikselin
    # çevresinde hem arka plandan en farklı hem de en yakın olanı arıyoruz.
    line_distance = np.hypot(rows - row, cols - col)
    is_near = is_line & (line_distance <= max(radius, 1))
    score = np.where(is_near, contrast - PIXEL_PENALTY * line_distance, -np.inf)
    best = window[np.unravel_index(score.argmax(), score.shape)]

    # Tek piksele güvenmek yerine ona benzeyenlerin medyanını alıyoruz
    similar = window[is_near & (color_distance(window, best) < SAME_COLOR_DISTANCE)]
    b, g, r = np.median(similar, axis=0)
    return int(b), int(g), int(r)


# Renk görselin zemin rengiyle aynıysa True döner
def is_background(img_bgr: np.ndarray, bgr: tuple[int, int, int]) -> bool:
    background = np.array([[get_background_bgr(img_bgr)]], np.uint8)
    return bool(color_distance(background, bgr)[0, 0] <= BACKGROUND_DISTANCE)


def bgr_to_hex(bgr: tuple[int, int, int]) -> str:
    b, g, r = bgr
    return f"#{r:02x}{g:02x}{b:02x}"


# Hedef renge yakın pikselleri 255, diğerlerini 0 yapar
def create_color_mask(img_bgr: np.ndarray, target_bgr: tuple[int, int, int], tolerance: int = 30) -> np.ndarray:
    mask = (color_distance(img_bgr, target_bgr) <= tolerance).astype(np.uint8) * 255
    # Çizgideki bir piksellik delikleri kapat
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))

    # Küçük lekeleri sil (morfolojik açma ince çizgileri de silerdi)
    _, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    is_small = stats[:, cv2.CC_STAT_AREA] < MIN_BLOB_AREA
    mask[is_small[labels]] = 0
    return mask


# Maskeyi tarayıcının gösterebileceği saydam PNG'ye çevirir
def mask_to_base64_rgba_png(mask: np.ndarray) -> str:
    r, g, b, a = MASK_RGBA
    image = np.zeros((*mask.shape, 4), np.uint8)
    image[mask > 0] = (b, g, r, a)  # OpenCV sırası BGRA
    png = cv2.imencode(".png", image)[1]
    return "data:image/png;base64," + base64.b64encode(png).decode("ascii")
