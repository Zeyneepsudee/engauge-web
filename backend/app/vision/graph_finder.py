import cv2
import numpy as np

MIN_GRAPH_RATIO = 0.15  # sayfa genişliğinin %15'inden kısa eksenler sayılmaz
INK_LEVEL = 200  # bundan koyu pikseller yazı veya çizgi kabul edilir
CORNER_GAP = 0.03  # iki eksenin köşesi arasındaki en büyük boşluk (sayfa genişliğine oranı)
MIN_CURVE_WIDTH = 0.3  # eğri, grafiğin en az %30'u kadar geniş olmalı
MIN_CURVE_HEIGHT = 0.1
MAX_FILL_RATIO = 0.5  # eğri ince bir şekildir; yazı bloğu ise kutusunu doldurur
DASH_GAP = 15  # kesik çizginin parçaları arasındaki en büyük boşluk (piksel)

# Eksen sayıları ve başlıklar da görünsün diye bırakılan kenar payları
LEFT_MARGIN, TOP_MARGIN, RIGHT_MARGIN, BOTTOM_MARGIN = 0.2, 0.12, 0.06, 0.25

Box = tuple[int, int, int, int]  # sol, üst, sağ, alt


# Uzun yatay veya dikey çizgileri bulur, her birinin kutusunu döner
def find_lines(ink: np.ndarray, length: int, is_horizontal: bool) -> list[Box]:
    kernel = np.ones((1, length) if is_horizontal else (length, 1), np.uint8)
    lines = cv2.morphologyEx(ink, cv2.MORPH_OPEN, kernel)
    boxes = cv2.connectedComponentsWithStats(lines)[2][1:]  # ilki arka plandır
    return [(int(x), int(y), int(x + w), int(y + h)) for x, y, w, h, _ in boxes]


# Eksen ve ızgara gibi uzun düz çizgileri siler, eğri ve yazılar kalır
def remove_long_lines(area: np.ndarray) -> np.ndarray:
    height, width = area.shape
    horizontal_kernel = np.ones((1, width // 4), np.uint8)
    vertical_kernel = np.ones((height // 4, 1), np.uint8)
    for kernel in (horizontal_kernel, vertical_kernel):
        lines = cv2.morphologyEx(area, cv2.MORPH_OPEN, kernel)
        lines = cv2.dilate(lines, np.ones((3, 3), np.uint8))  # çizginin soluk kenarları da silinsin
        area = cv2.subtract(area, lines)
    return area


# Kutunun içinde eğri var mı? Tabloda geniş bir şekil yoktur, yazı bloğu ise kutusunu doldurur.
def has_curve(ink: np.ndarray, box: Box) -> bool:
    left, top, right, bottom = box
    area = remove_long_lines(ink[top:bottom, left:right])
    height, width = area.shape

    # Kalınlaştırınca kesik çizginin parçaları birleşir
    area = cv2.dilate(area, np.ones((DASH_GAP, DASH_GAP), np.uint8))
    for _, _, w, h, pixel_count in cv2.connectedComponentsWithStats(area)[2][1:]:
        is_wide = w > MIN_CURVE_WIDTH * width
        is_tall = h > MIN_CURVE_HEIGHT * height
        is_thin = pixel_count < MAX_FILL_RATIO * w * h
        if is_wide and is_tall and is_thin:
            return True
    return False


def get_box_size(box: Box) -> int:
    left, top, right, bottom = box
    return (right - left) * (bottom - top)


def overlaps(a: Box, b: Box) -> bool:
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


# Sol alt köşede buluşan bir dikey ve bir yatay çizgi eksen adayıdır
def find_candidates(ink: np.ndarray) -> list[Box]:
    page_width = ink.shape[1]
    min_length = int(page_width * MIN_GRAPH_RATIO)
    max_gap = page_width * CORNER_GAP
    vertical_lines = find_lines(ink, min_length // 2, is_horizontal=False)
    horizontal_lines = find_lines(ink, min_length, is_horizontal=True)

    candidates = []
    for axis_x, top, _, bottom in vertical_lines:
        for left, axis_y, right, _ in horizontal_lines:
            if abs(axis_x - left) < max_gap and abs(bottom - axis_y) < max_gap:
                candidates.append((axis_x, top, right, axis_y))
    return candidates


# Sayfadaki grafiklerin eksen kutularını bulur (yukarıdan aşağıya sıralı)
def find_axes_boxes(page_bgr: np.ndarray) -> list[Box]:
    ink = (cv2.cvtColor(page_bgr, cv2.COLOR_BGR2GRAY) < INK_LEVEL).astype(np.uint8)

    # Büyükten küçüğe bak; seçilen kutunun içindekiler (ızgara, açıklama kutusu) elenir
    boxes: list[Box] = []
    for box in sorted(find_candidates(ink), key=get_box_size, reverse=True):
        is_inside_other = any(overlaps(box, other) for other in boxes)
        if not is_inside_other and has_curve(ink, box):
            boxes.append(box)

    # Üstleri yaklaşık aynı hizada olanlar aynı satırdadır, onları soldan sağa sırala
    row_height = page_bgr.shape[1] * MIN_GRAPH_RATIO
    return sorted(boxes, key=lambda box: (box[1] // row_height, box[0]))


# Soldaki komşu grafiğin bittiği yer, komşu yoksa 0
def find_left_limit(box: Box, boxes: list[Box]) -> int:
    left, top, _, bottom = box
    limit = 0
    for _, other_top, other_right, other_bottom in boxes:
        is_same_row = other_top < bottom and top < other_bottom
        if is_same_row and other_right <= left:
            limit = max(limit, other_right + 5)
    return limit


# Sayfadaki her grafiği, eksen yazılarıyla birlikte ayrı görsel olarak keser
def crop_graphs(page_bgr: np.ndarray) -> list[np.ndarray]:
    boxes = find_axes_boxes(page_bgr)
    graphs = []
    for box in boxes:
        left, top, right, bottom = box
        width, height = right - left, bottom - top
        # Yan yana grafiklerde komşunun çizgisi kesilen yere girmesin
        x1 = max(int(left - width * LEFT_MARGIN), find_left_limit(box, boxes))
        y1 = max(int(top - height * TOP_MARGIN), 0)
        x2 = int(right + width * RIGHT_MARGIN)
        y2 = int(bottom + height * BOTTOM_MARGIN)
        graphs.append(page_bgr[y1:y2, x1:x2])  # sayfadan taşan kısmı NumPy kendisi keser
    return graphs
