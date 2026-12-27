import math
from typing import Literal

import numpy as np
import pandas as pd
from scipy.interpolate import CubicSpline, interp1d
from scipy.signal import savgol_filter

from app.models import CurveSeries, DataPoint, ProcessedCurve, ProcessedPoint

MIN_INTERPOLATION_POINTS = 2
MAX_INTERPOLATION_POINTS = 5000


def sort_points_by_x(points: list[DataPoint]) -> list[DataPoint]:
    """Noktaları kalibre edildiyse real_x'e, değilse px'e göre artan sıralar."""
    return sorted(points, key=lambda point: point.real_x if point.real_x is not None else point.px)


def _extract_unique_xy(points: list[DataPoint]) -> tuple[np.ndarray, np.ndarray]:
    """Geçerli gerçek (x, y) noktalarını X'e göre sıralar, aynı X değerlerinin Y ortalamasını alır."""
    valid = [
        (float(point.real_x), float(point.real_y))
        for point in points
        if point.real_x is not None
        and point.real_y is not None
        and math.isfinite(point.real_x)
        and math.isfinite(point.real_y)
    ]
    if not valid:
        return np.array([], dtype=float), np.array([], dtype=float)

    valid.sort(key=lambda pair: pair[0])
    xs_raw = np.array([pair[0] for pair in valid], dtype=float)
    ys_raw = np.array([pair[1] for pair in valid], dtype=float)

    unique_xs, inverse_indices = np.unique(xs_raw, return_inverse=True)
    if len(unique_xs) == len(xs_raw):
        return xs_raw, ys_raw

    avg_ys = np.zeros(len(unique_xs), dtype=float)
    counts = np.bincount(inverse_indices)
    np.add.at(avg_ys, inverse_indices, ys_raw)
    avg_ys /= counts
    return unique_xs, avg_ys


def interpolate_curve(
    points: list[DataPoint],
    method: Literal["linear", "cubic"] = "linear",
    num_points: int = 100,
) -> list[tuple[float, float]]:
    """Eğriye linear veya cubic spline interpolasyon uygular."""
    xs, ys = _extract_unique_xy(points)
    if len(xs) < 2:
        return [(float(x), float(y)) for x, y in zip(xs, ys)]

    count = max(MIN_INTERPOLATION_POINTS, min(int(num_points), MAX_INTERPOLATION_POINTS))
    x_new = np.linspace(xs[0], xs[-1], count)

    if method == "cubic" and len(xs) >= 4:
        interpolator = CubicSpline(xs, ys)
        y_new = interpolator(x_new)
    else:
        interpolator = interp1d(xs, ys, kind="linear")
        y_new = interpolator(x_new)

    return [(float(x), float(y)) for x, y in zip(x_new, y_new)]


def smooth_curve(
    points: list[DataPoint],
    window_size: int = 5,
) -> list[tuple[float, float]]:
    """Savitzky-Golay filtresi ile eğriyi güvenli şekilde yumuşatır."""
    xs, ys = _extract_unique_xy(points)
    n = len(xs)
    if n < 3:
        return [(float(x), float(y)) for x, y in zip(xs, ys)]

    win = max(3, min(int(window_size), n))
    if win % 2 == 0:
        win -= 1
    if win < 3:
        return [(float(x), float(y)) for x, y in zip(xs, ys)]

    polyorder = min(2, win - 1)
    y_smooth = savgol_filter(ys, window_length=win, polyorder=polyorder)
    return [(float(x), float(y)) for x, y in zip(xs, y_smooth)]


def process_curves(
    curves: list[CurveSeries],
    operation: Literal["sort", "interpolate", "smooth"],
    method: Literal["linear", "cubic"] = "linear",
    num_points: int = 100,
    window_size: int = 5,
) -> list[ProcessedCurve]:
    """Eğri listesine istenen veri işleme operasyonunu uygular."""
    results: list[ProcessedCurve] = []

    for curve in curves:
        if operation == "sort":
            sorted_points = sort_points_by_x(curve.points)
            pairs = [
                (float(p.real_x), float(p.real_y))
                for p in sorted_points
                if p.real_x is not None
                and p.real_y is not None
                and math.isfinite(p.real_x)
                and math.isfinite(p.real_y)
            ]
        elif operation == "interpolate":
            pairs = interpolate_curve(curve.points, method=method, num_points=num_points)
        elif operation == "smooth":
            pairs = smooth_curve(curve.points, window_size=window_size)
        else:
            raise ValueError(f"Desteklenmeyen işlem: {operation}")

        results.append(
            ProcessedCurve(
                id=curve.id,
                name=curve.name,
                color_hex=curve.color_hex,
                points=[ProcessedPoint(x=x, y=y) for x, y in pairs],
            )
        )

    return results


def curves_to_dataframe(curves: list[CurveSeries]) -> pd.DataFrame:
    """Eğrileri standart sütunlarla Pandas DataFrame'e dönüştürür."""
    columns = ["curve_name", "x", "y", "px", "py", "is_auto"]
    rows = [
        {
            "curve_name": curve.name,
            "x": point.real_x,
            "y": point.real_y,
            "px": point.px,
            "py": point.py,
            "is_auto": point.is_auto,
        }
        for curve in curves
        for point in curve.points
    ]
    if not rows:
        return pd.DataFrame(columns=columns)
    return pd.DataFrame(rows, columns=columns)
