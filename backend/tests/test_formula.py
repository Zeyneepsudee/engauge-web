import cv2
import numpy as np
import pytest

from app.export.fitting import fit_curve
from app.models import AxisScale, CurveSeries, DataPoint
from app.storage import get_image_path, save_uploaded_image


# Verilen fonksiyondan 0-10 arasında 50 noktalı eğri üretir
def make_curve(function, count=50):
    points = [
        DataPoint(id=str(i), px=0, py=0, real_x=x, real_y=function(x))
        for i, x in enumerate(np.linspace(0, 10, count))
    ]
    return CurveSeries(id="c1", name="Test", color_hex="#22c55e", points=points)


@pytest.mark.parametrize("function, expected", [
    (lambda x: 3 * x + 5, "y = 3x + 5"),
    (lambda x: -2 * x + 1, "y = -2x + 1"),
    (lambda x: 2 * x**2 - 3 * x + 4, "y = 2x² - 3x + 4"),
    (lambda x: x**3 - 5 * x**2 + 2 * x + 1, "y = 1x³ - 5x² + 2x + 1"),
    (lambda x: 2 * np.exp(0.3 * x), "y = 2·e^(0.3x)"),
    (lambda x: 50 * np.exp(-0.5 * x), "y = 50·e^(-0.5x)"),
])
def test_simple_formulas(function, expected):
    assert fit_curve(make_curve(function), AxisScale.LINEAR, AxisScale.LINEAR).formula == expected


def test_sine_formula():
    result = fit_curve(make_curve(lambda x: 10 * np.sin(2 * x + 1) - 4), AxisScale.LINEAR, AxisScale.LINEAR)
    assert result.formula == "y = 10·sin(2x + 1) - 4"


def test_natural_logarithm_formula():
    # ln(0) tanımsız olduğu için eğriyi x = 1'den başlatıyoruz
    curve = make_curve(lambda x: 0)
    for point in curve.points:
        point.real_x += 1
        point.real_y = 3 * np.log(point.real_x) + 2
    assert fit_curve(curve, AxisScale.LINEAR, AxisScale.LINEAR).formula == "y = 3·ln(x) + 2"


def test_log_axis_formula():
    result = fit_curve(make_curve(lambda x: 10 ** (0.4 * x + 1)), AxisScale.LINEAR, AxisScale.LOG10)
    assert result.formula == "y = 10^(0.4x + 1)"


def test_no_simple_formula():
    # Sivri uçlu zikzak çizgi denenen formüllerin hiçbirine uymaz
    assert fit_curve(make_curve(lambda x: abs(x % 4 - 2)), AxisScale.LINEAR, AxisScale.LINEAR).formula is None
    # İki noktadan her zaman doğru geçer, bu yüzden formül verilmemeli
    assert fit_curve(make_curve(lambda x: x, count=2), AxisScale.LINEAR, AxisScale.LINEAR).formula is None


def test_tiff_is_saved_as_png(tmp_path, monkeypatch):
    monkeypatch.setattr("app.storage.UPLOAD_DIR", tmp_path)
    tiff_bytes = cv2.imencode(".tiff", np.zeros((40, 70, 3), np.uint8))[1].tobytes()
    image_id, width, height = save_uploaded_image(tiff_bytes, "graph.tiff")

    assert (width, height) == (70, 40)
    assert get_image_path(image_id).suffix == ".png"


def test_broken_pdf_is_rejected():
    with pytest.raises(ValueError, match="geçerli bir görsel değil"):
        save_uploaded_image(b"not a pdf", "graph.pdf")
