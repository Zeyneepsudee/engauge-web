import math

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.calibration import CoordinateMapper
from app.main import app
from app.models import AxisPoint, CalibrationConfig

client = TestClient(app)


# (px, py, real_x, real_y) listesinden kalibrasyon ayarı oluşturur
def make_config(rows, x_scale="linear", y_scale="linear"):
    points = [AxisPoint(id=str(i), px=r[0], py=r[1], real_x=r[2], real_y=r[3]) for i, r in enumerate(rows)]
    return CalibrationConfig(x_scale=x_scale, y_scale=y_scale, axis_points=points)


# Orijin (100, 500) pikselinde; X ekseni 0-10, Y ekseni 0-20
LINEAR_ROWS = [(100, 500, 0, 0), (600, 500, 10, 0), (100, 100, 0, 20)]


def test_linear_axes():
    mapper = CoordinateMapper()
    is_calibrated, error, rms = mapper.fit(make_config(LINEAR_ROWS))

    assert is_calibrated and error is None
    assert rms < 1e-6
    # Eksenlerin tam ortası (5, 10) olmalı
    assert mapper.pixel_to_data(350, 300) == pytest.approx((5, 10), abs=1e-6)


def test_rotated_graph():
    # Pikselleri 12 derece döndürerek eğik taranmış grafiği taklit ediyoruz
    angle = math.radians(12)

    def rotate(px, py):
        return px * math.cos(angle) - py * math.sin(angle), px * math.sin(angle) + py * math.cos(angle)

    rows = [(*rotate(px, py), x, y) for px, py, x, y in LINEAR_ROWS]
    mapper = CoordinateMapper()

    assert mapper.fit(make_config(rows))[0]
    assert mapper.pixel_to_data(*rotate(350, 300)) == pytest.approx((5, 10), abs=1e-6)


def test_log_axis():
    # Y ekseni 1'den 10000'e logaritmik: tam ortası 100 olmalı
    rows = [(100, 500, 0, 1), (600, 500, 10, 1), (100, 100, 0, 10000)]
    mapper = CoordinateMapper()

    assert mapper.fit(make_config(rows, y_scale="log10"))[0]
    assert mapper.pixel_to_data(350, 300) == pytest.approx((5, 100), rel=1e-6)


def test_rms_error_with_wrong_click():
    # Dördüncü nokta 4 piksel yanlış tıklanırsa hata sıfırdan büyük çıkmalı
    rows = LINEAR_ROWS + [(604, 100, 10, 20)]
    is_calibrated, _, rms = CoordinateMapper().fit(make_config(rows))

    assert is_calibrated
    assert 0 < rms < 4


# Hatalı girişlerin hepsi anlaşılır bir mesajla reddedilmeli
@pytest.mark.parametrize("rows, y_scale, expected_text", [
    (LINEAR_ROWS[:2], "linear", "En az 3"),
    ([(100, 500, 0, 0), (300, 500, 4, 5), (600, 501, 10, 0)], "linear", "aynı doğru"),
    ([(100, 500, 0, 0), (600, 500, 0, 5), (100, 100, 0, 20)], "linear", "farklılık"),
    ([(100, 500, 0, -1), (600, 500, 10, 1), (100, 100, 0, 100)], "log10", "0'dan büyük"),
])
def test_invalid_points(rows, y_scale, expected_text):
    is_calibrated, error, _ = CoordinateMapper().fit(make_config(rows, y_scale=y_scale))

    assert not is_calibrated
    assert expected_text in error


CURVE = {"id": "c1", "name": "Eğri 1", "color_hex": "#22c55e", "points": [{"id": "p1", "px": 350, "py": 300}]}


def test_calibrate_endpoint():
    body = {"calibration": make_config(LINEAR_ROWS).model_dump(mode="json"), "curves": [CURVE]}
    result = client.post("/api/calibrate", json=body).json()

    assert result["is_calibrated"]
    assert len(result["matrix_px_to_work"]) == 3
    point = result["curves"][0]["points"][0]
    assert (point["real_x"], point["real_y"]) == pytest.approx((5, 10))


def test_validate_endpoint(tmp_path, monkeypatch):
    # Test görseli gerçek uploads klasörüne değil geçici klasöre kaydedilsin
    monkeypatch.setattr("app.storage.UPLOAD_DIR", tmp_path)
    image_bytes = cv2.imencode(".png", np.zeros((40, 70, 3), np.uint8))[1].tobytes()
    image = client.post("/api/images/upload", files={"file": ("graph.png", image_bytes)}).json()
    project = {"image_id": image["image_id"], "calibration": make_config(LINEAR_ROWS).model_dump(mode="json")}

    assert client.post("/api/project/validate", json=project).json()["valid"]

    # Görseli olmayan proje geçersiz sayılmalı
    project["image_id"] = None
    result = client.post("/api/project/validate", json=project).json()
    assert not result["valid"]
    assert "görseli" in result["message"]
