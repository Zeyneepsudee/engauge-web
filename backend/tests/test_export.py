import io
import json

import numpy as np
import openpyxl
import pytest
from fastapi.testclient import TestClient

from app.export.exporters import export_csv_bytes, export_excel_bytes, export_json_bytes
from app.export.processor import (
    curves_to_dataframe,
    interpolate_curve,
    smooth_curve,
    sort_points_by_x,
)
from app.main import app
from app.models import CurveSeries, DataPoint

client = TestClient(app)


def make_points(pairs: list[tuple[float, float]]) -> list[DataPoint]:
    return [
        DataPoint(id=f"p{i}", px=float(i * 10), py=float(100 - i * 5), real_x=x, real_y=y)
        for i, (x, y) in enumerate(pairs)
    ]


def make_curve(
    name: str,
    pairs: list[tuple[float, float]],
    curve_id: str = "c1",
    color_hex: str = "#22c55e",
) -> CurveSeries:
    return CurveSeries(id=curve_id, name=name, color_hex=color_hex, points=make_points(pairs))


def test_sort_points_by_x_calibrated_and_pixel_fallback():
    calibrated = make_points([(5.0, 25.0), (1.0, 1.0), (3.0, 9.0)])
    sorted_cal = sort_points_by_x(calibrated)
    assert [p.real_x for p in sorted_cal] == [1.0, 3.0, 5.0]

    uncalibrated = [
        DataPoint(id="a", px=200.0, py=10.0),
        DataPoint(id="b", px=50.0, py=20.0),
        DataPoint(id="c", px=120.0, py=15.0),
    ]
    sorted_px = sort_points_by_x(uncalibrated)
    assert [p.px for p in sorted_px] == [50.0, 120.0, 200.0]


def test_interpolate_curve_linear_and_duplicate_x_averaging():
    # x=2 için iki nokta (y=3 ve y=5) -> ortalama 4 olmalı
    points = make_points([(4.0, 8.0), (0.0, 0.0), (2.0, 3.0), (2.0, 5.0)])
    result = interpolate_curve(points, method="linear", num_points=5)

    assert len(result) == 5
    xs = [x for x, _ in result]
    ys = [y for _, y in result]
    assert xs == pytest.approx([0.0, 1.0, 2.0, 3.0, 4.0])
    assert ys == pytest.approx([0.0, 2.0, 4.0, 6.0, 8.0])


def test_interpolate_curve_cubic_and_short_fallback():
    # Parabol: y = x^2 -> cubic spline yüksek doğrulukla üretmeli
    points = make_points([(float(x), float(x * x)) for x in range(6)])
    result = interpolate_curve(points, method="cubic", num_points=11)

    assert len(result) == 11
    for x, y in result:
        assert y == pytest.approx(x * x, abs=1e-4)

    # 4'ten az noktada cubic istense bile linear'a güvenle düşmeli
    short = make_points([(0.0, 0.0), (2.0, 4.0), (4.0, 8.0)])
    fallback = interpolate_curve(short, method="cubic", num_points=5)
    assert [y for _, y in fallback] == pytest.approx([0.0, 2.0, 4.0, 6.0, 8.0])

    # Tek nokta çökmemeli
    single = make_points([(3.0, 7.0)])
    assert interpolate_curve(single, method="linear", num_points=10) == [(3.0, 7.0)]


def test_smooth_curve_reduces_noise_and_handles_edge_windows():
    xs = np.linspace(0.0, 10.0, 21)
    true_y = 2.0 * xs + 1.0
    noise = np.array([0.8 if i % 2 == 0 else -0.8 for i in range(len(xs))])
    noisy_points = make_points(list(zip(xs.tolist(), (true_y + noise).tolist())))

    # Çift veya çok büyük pencere boyutu güvenli ayarlanmalı
    smoothed = smooth_curve(noisy_points, window_size=6)
    assert len(smoothed) == len(xs)

    smoothed_err = np.mean(np.abs(np.array([y for _, y in smoothed]) - true_y))
    raw_err = np.mean(np.abs(noise))
    assert smoothed_err < raw_err

    # 3'ten az nokta güvenli dönmeli
    two = make_points([(1.0, 2.0), (3.0, 4.0)])
    assert smooth_curve(two, window_size=5) == [(1.0, 2.0), (3.0, 4.0)]


def test_curves_to_dataframe():
    curve = make_curve("Eğri 1", [(1.0, 2.0), (3.0, 6.0)])
    df = curves_to_dataframe([curve])
    assert list(df.columns) == ["curve_name", "x", "y", "px", "py", "is_auto"]
    assert len(df) == 2

    empty_df = curves_to_dataframe([])
    assert list(empty_df.columns) == ["curve_name", "x", "y", "px", "py", "is_auto"]
    assert empty_df.empty


def test_exporters_csv_excel_json():
    curves = [
        make_curve("Eğri [1]: Test/Veri", [(0.0, 1.0), (2.0, 5.0)], curve_id="c1"),
        make_curve("Eğri [1]: Test/Veri", [(1.0, 3.0)], curve_id="c2"),
    ]

    csv_bytes = export_csv_bytes(curves)
    assert csv_bytes.startswith(b"\xef\xbb\xbf")
    csv_text = csv_bytes.decode("utf-8-sig")
    assert "curve_name,x,y,px,py,is_auto" in csv_text
    assert "Eğri [1]: Test/Veri" in csv_text

    excel_bytes = export_excel_bytes(curves)
    workbook = openpyxl.load_workbook(io.BytesIO(excel_bytes))
    assert workbook.sheetnames[0] == "Tum_Veriler"
    assert len(workbook.sheetnames) == 3
    assert len(set(workbook.sheetnames)) == 3
    assert workbook["Tum_Veriler"].max_row == 4  # başlık + 3 nokta

    json_bytes = export_json_bytes(curves)
    parsed = json.loads(json_bytes.decode("utf-8"))
    assert len(parsed["curves"]) == 2
    assert parsed["curves"][0]["points"][1]["y"] == 5.0


def test_export_api_endpoints():
    curve_payload = make_curve("Eğri 1", [(0.0, 0.0), (1.0, 1.0), (2.0, 4.0), (3.0, 9.0)]).model_dump(mode="json")

    proc_resp = client.post(
        "/api/export/process",
        json={
            "curves": [curve_payload],
            "operation": "interpolate",
            "method": "cubic",
            "num_points": 7,
            "window_size": 5,
        },
    )
    assert proc_resp.status_code == 200
    proc_data = proc_resp.json()
    assert len(proc_data["curves"]) == 1
    assert len(proc_data["curves"][0]["points"]) == 7

    csv_resp = client.post("/api/export/csv", json={"curves": [curve_payload]})
    assert csv_resp.status_code == 200
    assert "digitized_data.csv" in csv_resp.headers["content-disposition"]
    assert csv_resp.content.startswith(b"\xef\xbb\xbf")

    excel_resp = client.post("/api/export/excel", json={"curves": [curve_payload]})
    assert excel_resp.status_code == 200
    assert "digitized_data.xlsx" in excel_resp.headers["content-disposition"]
    wb = openpyxl.load_workbook(io.BytesIO(excel_resp.content))
    assert "Tum_Veriler" in wb.sheetnames

    json_resp = client.post("/api/export/json", json={"curves": [curve_payload]})
    assert json_resp.status_code == 200
    assert "digitized_data.json" in json_resp.headers["content-disposition"]
    assert json_resp.json()["curves"][0]["name"] == "Eğri 1"
