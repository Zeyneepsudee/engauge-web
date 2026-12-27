"""Sunum ve doğruluk testi için gerçek formülleri bilinen 4 adet sentetik grafik üretir."""

from pathlib import Path

import cv2
import matplotlib
import numpy as np
import pandas as pd

matplotlib.use("Agg")
import matplotlib.pyplot as plt

REPO_ROOT = Path(__file__).resolve().parent.parent
OUTPUT_DIR = REPO_ROOT / "sample_graphs"
DPI = 150


def _save_figure(fig: plt.Figure, filename: str) -> Path:
    output_path = OUTPUT_DIR / filename
    fig.savefig(output_path, dpi=DPI, facecolor="white", bbox_inches="tight")
    plt.close(fig)
    return output_path


def _generate_linear_sine() -> Path:
    xs = np.linspace(0.0, 10.0, 200)
    ys = 10.0 * np.sin(xs) + 15.0

    fig, ax = plt.subplots(figsize=(8, 5))
    ax.plot(xs, ys, color="#1d4ed8", linewidth=2.8, label="y = 10·sin(x) + 15")
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 30)
    ax.set_xticks(np.arange(0, 11, 2))
    ax.set_yticks(np.arange(0, 31, 5))
    ax.grid(True, color="#cbd5e1", linestyle="-", linewidth=0.8)
    ax.set_title("Lineer Sinüs Test Grafiği")
    ax.set_xlabel("X")
    ax.set_ylabel("Y")
    ax.legend(loc="upper right")

    png_path = _save_figure(fig, "01_linear_sine.png")
    pd.DataFrame({"x": xs, "y": ys}).to_csv(
        OUTPUT_DIR / "01_linear_sine_truth.csv", index=False, encoding="utf-8-sig"
    )
    return png_path


def _generate_multi_curve() -> None:
    xs = np.linspace(0.0, 10.0, 200)
    y_parabola = 0.5 * (xs ** 2)
    y_line = 3.0 * xs + 5.0

    fig, ax = plt.subplots(figsize=(8, 5))
    ax.plot(xs, y_parabola, color="#dc2626", linewidth=2.8, label="Parabol: y = 0.5x²")
    ax.plot(xs, y_line, color="#16a34a", linewidth=2.8, label="Doğru: y = 3x + 5")
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 55)
    ax.set_xticks(np.arange(0, 11, 2))
    ax.set_yticks(np.arange(0, 56, 10))
    ax.grid(True, color="#cbd5e1", linestyle="-", linewidth=0.8)
    ax.set_title("Çoklu Eğri Test Grafiği")
    ax.set_xlabel("X")
    ax.set_ylabel("Y")
    ax.legend(loc="upper left")

    _save_figure(fig, "02_multi_curve.png")
    truth_df = pd.concat(
        [
            pd.DataFrame({"curve_name": "Parabol", "x": xs, "y": y_parabola}),
            pd.DataFrame({"curve_name": "Doğru", "x": xs, "y": y_line}),
        ],
        ignore_index=True,
    )
    truth_df.to_csv(OUTPUT_DIR / "02_multi_curve_truth.csv", index=False, encoding="utf-8-sig")


def _generate_log_scale() -> None:
    xs = np.linspace(0.0, 10.0, 200)
    ys = 10.0 ** (0.4 * xs)

    fig, ax = plt.subplots(figsize=(8, 5))
    ax.plot(xs, ys, color="#7c3aed", linewidth=2.8, label="y = 10^(0.4x)")
    ax.set_yscale("log")
    ax.set_xlim(0, 10)
    ax.set_ylim(1, 1e4)
    ax.set_xticks(np.arange(0, 11, 2))
    ax.grid(True, which="both", color="#cbd5e1", linestyle="-", linewidth=0.7)
    ax.set_title("Logaritmik Y Ekseni Test Grafiği")
    ax.set_xlabel("X")
    ax.set_ylabel("Y (Log10)")
    ax.legend(loc="upper left")

    _save_figure(fig, "03_log_scale.png")
    pd.DataFrame({"x": xs, "y": ys}).to_csv(
        OUTPUT_DIR / "03_log_scale_truth.csv", index=False, encoding="utf-8-sig"
    )


def _generate_rotated_scan(source_png: Path, angle_degrees: float = -6.0) -> None:
    # Türkçe karakterli dosya yollarında güvenli okuma/yazma
    raw = np.fromfile(str(source_png), dtype=np.uint8)
    img = cv2.imdecode(raw, cv2.IMREAD_COLOR)
    if img is None:
        raise RuntimeError(f"Kaynak görsel okunamadı: {source_png}")

    height, width = img.shape[:2]
    center = (width / 2.0, height / 2.0)
    rot_mat = cv2.getRotationMatrix2D(center, angle_degrees, 1.0)

    cos_val = abs(rot_mat[0, 0])
    sin_val = abs(rot_mat[0, 1])
    new_width = int(np.ceil((height * sin_val) + (width * cos_val))) + 40
    new_height = int(np.ceil((height * cos_val) + (width * sin_val))) + 40

    rot_mat[0, 2] += (new_width / 2.0) - center[0]
    rot_mat[1, 2] += (new_height / 2.0) - center[1]

    rotated = cv2.warpAffine(
        img,
        rot_mat,
        (new_width, new_height),
        flags=cv2.INTER_CUBIC,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=(255, 255, 255),
    )

    ok, encoded = cv2.imencode(".png", rotated)
    if not ok:
        raise RuntimeError("Döndürülmüş görsel PNG olarak kodlanamadı.")

    (OUTPUT_DIR / "04_rotated_scan.png").write_bytes(encoded.tobytes())
    truth_src = OUTPUT_DIR / "01_linear_sine_truth.csv"
    (OUTPUT_DIR / "04_rotated_scan_truth.csv").write_bytes(truth_src.read_bytes())


def generate_all() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    sine_path = _generate_linear_sine()
    _generate_multi_curve()
    _generate_log_scale()
    _generate_rotated_scan(sine_path, angle_degrees=-6.0)
    print(f"4 test grafiği ve gerçek değer CSV dosyaları oluşturuldu: {OUTPUT_DIR}")


if __name__ == "__main__":
    generate_all()
