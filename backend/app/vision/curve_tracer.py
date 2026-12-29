import cv2
import numpy as np

from app.vision.color_filter import create_color_mask, is_background, pick_color_bgr
from app.vision.preprocessor import GRAY_CHROMA, remove_gridlines, to_lab

MIN_AXIS_RATIO = 0.5  # görselin yarısından uzun düz çizgi eksen sayılır
SMALL_GAP = 10  # noktalı çizgilerdeki gibi küçük dikey boşluklar (piksel)
MAX_THICKNESS = 0.1  # görsel yüksekliğinin %10'undan kalın şekil çizgi değildir
MAX_RIVAL_RATIO = 0.5  # sütunların yarısından çoğunda aynı renkten başka çizgi varsa sonuç şüphelidir
JUMP_PENALTY = 10  # her sıçrama güven puanını bu kadar düşürür
MAX_SLOPE = 5  # kesik çizginin boşluğunda eğri sütun başına en çok bu kadar kayabilir


# 0/255 dizisindeki dolu parçaların başlangıç ve bitişlerini bulur (bitiş dahil)
def find_runs(line: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    padded = np.concatenate([[0], (line > 0).astype(np.int8), [0]])
    changes = np.diff(padded)
    return np.flatnonzero(changes == 1), np.flatnonzero(changes == -1) - 1


# Eğri siyahsa eksen çizgileri de maskeye girer: onları ve çerçevenin dışını siler
def remove_axes(mask: np.ndarray) -> np.ndarray:
    height, width = mask.shape
    horizontal = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((1, max(2, int(width * MIN_AXIS_RATIO))), np.uint8))
    vertical = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((max(2, int(height * MIN_AXIS_RATIO)), 1), np.uint8))
    if not horizontal.any() or not vertical.any():
        return mask

    # Çizgilerin soluk kenarları da gitsin diye bir piksel genişletiyoruz
    axes = cv2.dilate(horizontal | vertical, np.ones((3, 3), np.uint8))
    x, y, w, h = cv2.boundingRect(axes)
    result = np.zeros_like(mask)
    result[y:y + h, x:x + w] = mask[y:y + h, x:x + w]
    result[axes > 0] = 0
    return result if result.any() else mask


# Her sütundaki parçalardan en az sıçrayan yolu seçer: (sütunlar, üst kenarlar, alt kenarlar)
# Böylece aynı renkteki lejant çizgisi veya yazılar eğriye karışmaz.
def find_smoothest_path(mask: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    columns = np.flatnonzero(mask.any(axis=0))
    ranks, tops, bottoms = [], [], []
    for rank, column in enumerate(columns):
        starts, ends = find_runs(mask[:, column])
        ranks += [rank] * len(starts)
        tops += starts.tolist()
        bottoms += ends.tolist()
    ranks, tops, bottoms = np.array(ranks), np.array(tops), np.array(bottoms)

    # Bir sütunu atlamanın maliyeti 1. Sıçrama maliyeti sınırlı olmalı, yoksa
    # gerçekten kopuk olan eğrilerin (örneğin tan x) bir parçası kaybolur.
    limit = min(max(20, int(len(columns) * 0.12)), 100)
    costs = ranks.astype(float)  # yol bu parçadan başlarsa öncekiler atlanmış olur
    previous = np.full(len(ranks), -1)
    first_in_window = np.searchsorted(ranks, ranks - limit)
    first_in_column = np.searchsorted(ranks, ranks)

    for i in range(len(ranks)):
        window = slice(first_in_window[i], first_in_column[i])
        if window.start == window.stop:
            continue
        # İki parça arasındaki dikey boşluk (yan yana değiyorlarsa 0)
        gaps = np.maximum(np.maximum(tops[window] - bottoms[i], tops[i] - bottoms[window]) - 1, 0)
        skipped = ranks[i] - ranks[window] - 1
        # Kesik ve noktalı çizgilerin boşlukları normaldir, onlara çok az maliyet veriyoruz
        empty = columns[ranks[i]] - columns[ranks[window]] - 1 - skipped
        jumps = np.maximum(gaps - SMALL_GAP - MAX_SLOPE * empty, 0)
        gap_costs = np.minimum(jumps + 0.1 * gaps, limit)
        totals = costs[window] + gap_costs + skipped
        best = int(totals.argmin())
        if totals[best] <= costs[i]:
            costs[i] = totals[best]
            previous[i] = window.start + best

    # En ucuz bitişten geriye doğru yürüyüp yolu çıkar
    i = int((costs + len(columns) - 1 - ranks).argmin())
    path = []
    while i != -1:
        path.append(i)
        i = previous[i]
    path = np.array(path[::-1])
    return columns[ranks[path]], tops[path], bottoms[path]


# Güven puanı (0-100): çizginin yüzde kaçı görselde gerçekten görünüyor?
# Yol sıçradıysa veya aynı renkte başka çizgiler varsa yanlış çizgi izlenmiş olabilir, puan düşer.
def compute_confidence(mask: np.ndarray, xs: np.ndarray, tops: np.ndarray, bottoms: np.ndarray) -> int:
    # Tolerans çok yüksekse zemin de boyanır, bulunan şey artık çizgi değildir
    thickness = np.median(bottoms - tops + 1)
    if thickness > MAX_THICKNESS * mask.shape[0]:
        return 0

    visible_ratio = len(xs) / (xs[-1] - xs[0] + 1)
    gaps = np.maximum(tops[1:] - bottoms[:-1], tops[:-1] - bottoms[1:]) - 1
    empty = np.diff(xs) - 1
    jump_count = np.count_nonzero(gaps > SMALL_GAP + MAX_SLOPE * empty)
    score = 100 * visible_ratio - JUMP_PENALTY * int(jump_count)

    # Sütunda eğriye yakın kalınlıkta ikinci bir parça varsa eğrinin rakibi vardır
    min_height = thickness / 2
    rival_count = 0
    for x in xs:
        starts, ends = find_runs(mask[:, x])
        rival_count += np.count_nonzero(ends - starts + 1 > min_height) > 1
    rival_ratio = rival_count / len(xs)
    if rival_ratio > MAX_RIVAL_RATIO:
        score *= 1 - rival_ratio
    return max(0, round(score))


# Hedef renkteki eğriyi soldan sağa tarar: (noktalar, güven puanı)
# roi: (sol, üst, sağ, alt) piksel
def trace_curve(
    img_bgr: np.ndarray,
    target_bgr: tuple[int, int, int],
    tolerance: int = 30,
    num_samples: int = 50,
    roi: tuple[float, float, float, float] | None = None,
    remove_grid: bool = False,
) -> tuple[list[tuple[float, float]], int]:
    if remove_grid:
        img_bgr = remove_gridlines(img_bgr)
    mask = create_color_mask(img_bgr, target_bgr, tolerance)

    # Yalnızca gri veya siyah eğriler eksenle karışabilir
    lab = to_lab(np.array([[target_bgr]], np.uint8))[0, 0]
    if np.hypot(lab[1], lab[2]) < GRAY_CHROMA:
        mask = remove_axes(mask)

    if roi is not None:
        height, width = mask.shape
        left, right = sorted(int(np.clip(round(x), 0, width - 1)) for x in (roi[0], roi[2]))
        top, bottom = sorted(int(np.clip(round(y), 0, height - 1)) for y in (roi[1], roi[3]))
        inside = np.zeros_like(mask)
        inside[top:bottom + 1, left:right + 1] = mask[top:bottom + 1, left:right + 1]
        mask = inside

    if not mask.any():
        return [], 0
    xs, tops, bottoms = find_smoothest_path(mask)
    ys = (tops + bottoms) / 2

    # Eşit aralıklı sütunlar seç, küçük boşlukları komşularından tamamla
    samples = np.unique(np.round(np.linspace(xs[0], xs[-1], max(num_samples, 2))).astype(int))
    max_gap = max(10, (xs[-1] - xs[0]) * 0.04)
    points = []
    for x in samples:
        right = int(np.searchsorted(xs, x))
        if xs[right] != x and xs[right] - xs[right - 1] > max_gap:
            continue  # eğri burada gerçekten yok
        points.append((float(x), float(np.interp(x, xs, ys))))
    return points, compute_confidence(mask, xs, tops, bottoms)


# Yalnızca noktalar gerektiğinde kullanılır
def auto_trace_curve(*args, **kwargs) -> list[tuple[float, float]]:
    return trace_curve(*args, **kwargs)[0]


# Dizide index'i içeren dolu parçanın uzunluğu ve ortası
def measure_run(line: np.ndarray, index: int) -> tuple[int, float]:
    starts, ends = find_runs(line)
    i = int(np.searchsorted(ends, index))
    return int(ends[i] - starts[i] + 1), float(starts[i] + ends[i]) / 2


# Tıklanan noktayı yakındaki eğrinin ortasına yapıştırır: (px, py, yapıştı mı)
def snap_to_curve(
    img_bgr: np.ndarray,
    px: float,
    py: float,
    target_bgr: tuple[int, int, int] | None = None,
    search_radius: int = 12,
    tolerance: int = 35,
) -> tuple[float, float, bool]:
    # Renk verilmediyse çevredeki belirgin çizginin rengini kullan
    if target_bgr is None:
        target_bgr = pick_color_bgr(img_bgr, round(px), round(py), search_radius)
        if is_background(img_bgr, target_bgr):
            return px, py, False

    # Bütün görsel yerine tıklanan yerin çevresine bakmak yeterli
    margin = search_radius * 2 + 10
    left, top = max(round(px) - margin, 0), max(round(py) - margin, 0)
    area = img_bgr[top:max(round(py) + margin + 1, 0), left:max(round(px) + margin + 1, 0)]
    if area.size == 0:
        return px, py, False

    mask = create_color_mask(area, target_bgr, tolerance)
    rows, cols = np.nonzero(mask)
    distances = np.hypot(cols + left - px, rows + top - py)
    if distances.size == 0 or distances.min() > search_radius:
        return px, py, False

    # En yakın piksel çizginin kenarındadır; ince olan yönde ortasına kaydırıyoruz
    nearest = int(distances.argmin())
    row, col = int(rows[nearest]), int(cols[nearest])
    height, center_row = measure_run(mask[:, col], row)
    width, center_col = measure_run(mask[row], col)
    if height <= width:
        return float(col + left), center_row + top, True
    return center_col + left, float(row + top), True
