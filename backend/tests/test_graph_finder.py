import io

import cv2
import matplotlib
import numpy as np
import pytest
from fastapi.testclient import TestClient
from matplotlib.backends.backend_pdf import PdfPages

from app.main import app
from app.storage import get_image_path, save_pdf_graphs

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

client = TestClient(app)
PAGE_SIZE = (8.27, 11.69)  # A4 (inç)


@pytest.fixture(autouse=True)
def temporary_uploads(tmp_path, monkeypatch):
    monkeypatch.setattr("app.storage.UPLOAD_DIR", tmp_path)


# 4 sayfa: iki grafik, tablo, çerçeveli yazı, kesik çizgili ve ızgaralı grafik
def make_report() -> bytes:
    x = np.linspace(0, 10, 200)
    buffer = io.BytesIO()
    with PdfPages(buffer) as pdf:
        figure = plt.figure(figsize=PAGE_SIZE)
        figure.add_axes([0.15, 0.6, 0.7, 0.25]).plot(x, np.sin(x))
        open_axes = figure.add_axes([0.15, 0.2, 0.7, 0.25])
        open_axes.plot(x, x**2)
        open_axes.spines[["top", "right"]].set_visible(False)
        pdf.savefig(figure)

        figure = plt.figure(figsize=PAGE_SIZE)
        table_axes = figure.add_axes([0.1, 0.4, 0.8, 0.3])
        table_axes.axis("off")
        table_axes.table(cellText=[["1.25", "3.50", "7.75"]] * 6, loc="center")
        pdf.savefig(figure)

        figure = plt.figure(figsize=PAGE_SIZE)
        figure.patches.append(plt.Rectangle((0.1, 0.4), 0.8, 0.2, fill=False, transform=figure.transFigure))
        for i in range(9):
            figure.text(0.12, 0.42 + i * 0.018, "Bu kutunun içinde sadece yazı var, grafik yok. " * 2, fontsize=8)
        pdf.savefig(figure)

        figure = plt.figure(figsize=PAGE_SIZE)
        dashed_axes = figure.add_axes([0.15, 0.5, 0.7, 0.3])
        dashed_axes.plot(x, np.sin(x), "--", lw=2)
        dashed_axes.grid(True, alpha=0.4)
        pdf.savefig(figure)
    plt.close("all")
    return buffer.getvalue()


def test_only_graphs_are_found():
    graphs = save_pdf_graphs(make_report())
    assert [page for page, *_ in graphs] == [1, 1, 4]
    for _, image_id, width, height in graphs:
        assert cv2.imread(str(get_image_path(image_id))).shape[:2] == (height, width)


def test_endpoint():
    response = client.post("/api/images/find-graphs", files={"file": ("rapor.pdf", make_report())})
    assert response.status_code == 200
    first = response.json()[0]
    assert first["page_number"] == 1
    assert client.get(first["url"]).status_code == 200


def test_broken_pdf():
    response = client.post("/api/images/find-graphs", files={"file": ("rapor.pdf", b"not a pdf")})
    assert response.status_code == 400
    assert "PDF açılamadı" in response.json()["detail"]
