import base64

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.vision.color_filter import bgr_to_hex, create_color_mask, mask_to_base64_rgba_png, pick_color_bgr
from app.vision.curve_finder import find_curves
from app.vision.curve_tracer import auto_trace_curve, snap_to_curve, trace_curve
from app.vision.preprocessor import load_image_bgr, remove_gridlines

client = TestClient(app)

BLUE = (200, 80, 30)  # BGR
RED = (40, 40, 220)
BLACK = (0, 0, 0)
GRID = (200, 200, 200)
WIDTH, HEIGHT = 600, 400


# Test eğrisinin gerçek formülü (piksel cinsinden)
def sine_y(x):
    return 200 + 100 * np.sin(np.asarray(x) / 60)


# Beyaz zeminde gri ızgaralı sinüs grafiği çizer, eğri x = 50-550 arasındadır
def make_graph(color=BLUE):
    image = np.full((HEIGHT, WIDTH, 3), 255, np.uint8)
    for x in range(50, WIDTH, 50):
        cv2.line(image, (x, 0), (x, HEIGHT - 1), GRID, 1)
    for y in range(50, HEIGHT, 50):
        cv2.line(image, (0, y), (WIDTH - 1, y), GRID, 1)
    xs = np.arange(50, 551)
    points = np.column_stack([xs, np.round(sine_y(xs))]).astype(np.int32)
    cv2.polylines(image, [points], False, color, 3, cv2.LINE_AA)
    return image


# Çıkarılan noktaların formülden en büyük sapması (piksel)
def max_error(points):
    xs, ys = np.array(points).T
    # Çizginin yuvarlak uçları formülün aralığından birkaç piksel taşar, onları ölçmüyoruz
    is_inside = (xs >= 53) & (xs <= 547)
    assert is_inside.sum() >= len(xs) - 2
    xs, ys = xs[is_inside], ys[is_inside]
    return np.abs(ys - sine_y(xs)).max()


def test_load_image_with_turkish_path(tmp_path):
    path = tmp_path / "ğüşıöç İĞÜ.png"
    cv2.imencode(".png", make_graph())[1].tofile(path)

    assert np.array_equal(load_image_bgr(path), make_graph())


def test_transparent_png_gets_white_background(tmp_path):
    path = tmp_path / "transparent.png"
    cv2.imencode(".png", np.zeros((10, 10, 4), np.uint8))[1].tofile(path)

    assert (load_image_bgr(path) == 255).all()


def test_load_invalid_image(tmp_path):
    path = tmp_path / "broken.png"
    path.write_bytes(b"not an image")

    with pytest.raises(ValueError):
        load_image_bgr(path)


def test_remove_gridlines_keeps_curve():
    image = make_graph()
    cleaned = remove_gridlines(image)

    assert (cleaned[10, 100] == 255).all()  # ızgara silindi
    before = create_color_mask(image, BLUE) > 0
    after = create_color_mask(cleaned, BLUE) > 0
    assert (before & after).sum() > 0.99 * before.sum()  # eğri duruyor


# Çizginin üstüne, kenarına ve hemen yanına tıklamak aynı rengi vermeli
@pytest.mark.parametrize("offset", [0, 2, 3, 6, -6])
def test_pick_color(offset):
    color = pick_color_bgr(make_graph(), 144, round(float(sine_y(144))) + offset)
    assert color == pytest.approx(BLUE, abs=5)


# Boş zemine tıklanınca renk yerine açıklayıcı hata dönmeli
def test_pick_color_on_background(image_id):
    response = client.post("/api/vision/pick-color", json={"image_id": image_id, "px": 144, "py": 5})
    assert response.status_code == 400
    assert "çizgi yok" in response.json()["detail"]


def test_bgr_to_hex():
    assert bgr_to_hex((94, 197, 34)) == "#22c55e"


def test_mask_png():
    mask = np.zeros((20, 30), np.uint8)
    mask[5, 7] = 255
    url = mask_to_base64_rgba_png(mask)
    prefix = "data:image/png;base64,"
    assert url.startswith(prefix)

    data = np.frombuffer(base64.b64decode(url[len(prefix):]), np.uint8)
    image = cv2.imdecode(data, cv2.IMREAD_UNCHANGED)
    assert image.shape == (20, 30, 4)
    assert image[5, 7].tolist() == [238, 211, 34, 150]  # BGRA sırası
    assert image[0, 0].tolist() == [0, 0, 0, 0]


@pytest.mark.parametrize("remove_grid", [False, True])
def test_auto_trace(remove_grid):
    points = auto_trace_curve(make_graph(), BLUE, num_samples=50, remove_grid=remove_grid)
    xs = [x for x, _ in points]

    assert len(points) == 50
    assert xs == sorted(xs)
    assert xs[0] == pytest.approx(50, abs=2) and xs[-1] == pytest.approx(550, abs=2)
    assert max_error(points) < 1.5


def test_auto_trace_ignores_legend():
    image = make_graph()
    cv2.line(image, (480, 30), (520, 30), BLUE, 3)  # aynı renkte lejant çizgisi

    assert max_error(auto_trace_curve(image, BLUE)) < 1.5


def test_auto_trace_dashed_curve():
    image = make_graph()
    for x in range(60, 550, 20):
        image[:, x:x + 8] = 255  # eğride boşluklar aç
    cv2.line(image, (480, 30), (520, 30), BLUE, 3)

    points = auto_trace_curve(image, BLUE)
    assert len(points) == 50
    assert max_error(points) < 3


def test_auto_trace_dotted_steep_curve():
    # Dik yerlerde aynı sütuna birden fazla nokta düşer
    image = np.full((HEIGHT, WIDTH, 3), 255, np.uint8)
    for t in np.arange(50, 550, 1.2):
        cv2.circle(image, (round(t), round(200 + 150 * np.sin(t / 20))), 1, BLUE, -1)
    cv2.line(image, (480, 20), (520, 20), BLUE, 3)

    points = auto_trace_curve(image, BLUE)
    assert points[0][0] < 60 and points[-1][0] > 540
    assert min(y for _, y in points) > 40  # lejant çizgisine atlamadı


def test_auto_trace_black_curve_with_axes():
    # Eğri ile eksen çerçevesi aynı renkte
    image = make_graph(BLACK)
    cv2.rectangle(image, (30, 20), (570, 380), BLACK, 2)

    points = auto_trace_curve(image, BLACK, remove_grid=True)
    assert len(points) > 40
    assert max_error(points) < 1.5


def test_auto_trace_roi():
    points = auto_trace_curve(make_graph(), BLUE, roi=(100, 0, 300, HEIGHT))
    assert points[0][0] == 100 and points[-1][0] == 300


def test_auto_trace_missing_color():
    assert auto_trace_curve(make_graph(), (0, 0, 255)) == []


@pytest.mark.parametrize("target", [BLUE, None])
def test_snap(target):
    curve_y = float(sine_y(144))
    px, py, snapped = snap_to_curve(make_graph(), 144.3, curve_y + 8.4, target)

    assert snapped
    assert py == pytest.approx(sine_y(px), abs=1.5)


def test_snap_too_far():
    assert snap_to_curve(make_graph(), 144, 20, BLUE) == (144, 20, False)


@pytest.fixture
def image_id(tmp_path, monkeypatch):
    # Test görseli gerçek uploads klasörüne değil geçici klasöre kaydedilsin
    monkeypatch.setattr("app.storage.UPLOAD_DIR", tmp_path)
    image_bytes = cv2.imencode(".png", make_graph())[1].tobytes()
    return client.post("/api/images/upload", files={"file": ("graph.png", image_bytes)}).json()["image_id"]


# Arayüzdeki sıra: renk seç, maskeyi gör, eğriyi çıkar, nokta yapıştır
def test_vision_endpoints(image_id):
    y = float(sine_y(144))
    color = client.post("/api/vision/pick-color", json={"image_id": image_id, "px": 143.6, "py": y, "radius": 2}).json()
    assert color["hex"] == bgr_to_hex(color["bgr"])

    body = {"image_id": image_id, "target_bgr": color["bgr"], "tolerance": 30, "remove_grid": True}
    mask = client.post("/api/vision/preview-mask", json=body).json()
    assert mask["mask_png_base64"].startswith("data:image/png;base64,")

    trace = client.post("/api/vision/auto-trace", json={**body, "num_samples": 20, "roi": None}).json()
    assert len(trace["points"]) == 20
    assert max_error([(p["px"], p["py"]) for p in trace["points"]]) < 1.5

    snap_body = {"image_id": image_id, "px": 144, "py": y + 6, "target_bgr": None, "search_radius": 12, "tolerance": 35}
    assert client.post("/api/vision/snap", json=snap_body).json()["snapped"]


@pytest.mark.parametrize("path, extra", [
    ("pick-color", {"px": 1, "py": 1}),
    ("preview-mask", {"target_bgr": BLUE}),
    ("auto-trace", {"target_bgr": BLUE}),
    ("snap", {"px": 1, "py": 1}),
])
def test_missing_image_returns_404(path, extra):
    assert client.post(f"/api/vision/{path}", json={"image_id": "yok", **extra}).status_code == 404


def test_pick_color_ignores_gridline():
    # Tıklanan yer ızgara çizgisinin üstünde, eğri birkaç piksel altta
    image = make_graph()
    y = round(float(sine_y(100)))
    assert image[y - 6, 100].tolist() == list(GRID)
    assert pick_color_bgr(image, 100, y - 6) == pytest.approx(BLUE, abs=5)


def test_pick_color_far_from_curve_returns_background():
    # Yakında eğri yoksa ızgaranın rengi değil zemin rengi dönmeli
    image = make_graph()
    assert image[50, 320].tolist() == list(GRID)
    assert pick_color_bgr(image, 320, 50) == (255, 255, 255)


# Mavi sinüsün üstüne kırmızı düz bir çizgi ekler
def make_two_curve_graph():
    image = make_graph()
    cv2.line(image, (50, 380), (550, 330), RED, 3, cv2.LINE_AA)
    return image


def test_find_curves_finds_each_color():
    sine, line = find_curves(make_two_curve_graph())
    assert sine.bgr == pytest.approx(BLUE, abs=5)
    assert line.bgr == pytest.approx(RED, abs=5)
    assert max_error(sine.points) < 1.5
    assert min(sine.confidence, line.confidence) > 95


def test_find_curves_skips_colored_title():
    image = make_graph()
    cv2.putText(image, "KIRMIZI BIR BASLIK", (60, 40), cv2.FONT_HERSHEY_SIMPLEX, 1.4, RED, 2)
    found = find_curves(image, axes_area=(50, 60, 550, 390))
    assert [curve.bgr for curve in found] == [pytest.approx(BLUE, abs=5)]


def test_find_curves_finds_curve_under_same_colored_line():
    # Grafiğin üstünde eğriyle aynı renkte süs çizgisi var
    image = make_graph()
    cv2.line(image, (20, 20), (580, 20), BLUE, 3)
    found = find_curves(image, axes_area=(50, 60, 550, 390))
    assert len(found) == 1 and max_error(found[0].points) < 1.5


def test_find_curves_ignores_black_lines():
    assert find_curves(make_graph(BLACK)) == []


def test_confidence_drops_when_curve_is_hidden():
    image = make_graph()
    assert trace_curve(image, BLUE)[1] > 95
    image[:, 250:350] = 255  # eğrinin 100 / 500 kadarını sil
    assert trace_curve(image, BLUE)[1] == pytest.approx(80, abs=2)


def test_confidence_drops_when_grid_has_same_color():
    # Izgara eğriyle aynı renkteyse hangisinin eğri olduğu belli değildir
    image = make_graph()
    for y in range(50, HEIGHT, 50):
        cv2.line(image, (0, y), (WIDTH - 1, y), BLUE, 3)
    assert trace_curve(image, BLUE)[1] < 30


def test_confidence_is_zero_when_everything_is_selected():
    assert trace_curve(make_graph(), BLUE, tolerance=200)[1] == 0


def test_find_curves_and_clean_image_endpoints(image_id):
    curves = client.post("/api/vision/find-curves", json={"image_id": image_id}).json()["curves"]
    assert len(curves) == 1 and len(curves[0]["points"]) == 50

    response = client.get(f"/api/vision/clean-image/{image_id}")
    image = cv2.imdecode(np.frombuffer(response.content, np.uint8), cv2.IMREAD_COLOR)
    assert image[25, 300].tolist() == [255, 255, 255]  # burada ızgara vardı
    assert client.get("/api/vision/clean-image/yok").status_code == 404
