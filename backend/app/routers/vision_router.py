import logging

import cv2
import numpy as np
from fastapi import APIRouter, HTTPException, Response

from app.models import (
    AutoTraceRequest,
    AutoTraceResponse,
    FindCurvesRequest,
    FindCurvesResponse,
    FoundCurveResponse,
    PickColorRequest,
    PickColorResponse,
    PixelPoint,
    PreviewMaskRequest,
    PreviewMaskResponse,
    SnapRequest,
    SnapResponse,
)
from app.storage import get_image_path
from app.vision.color_filter import (
    bgr_to_hex,
    create_color_mask,
    is_background,
    mask_to_base64_rgba_png,
    pick_color_bgr,
)
from app.vision.curve_finder import find_curves
from app.vision.curve_tracer import snap_to_curve, trace_curve
from app.vision.preprocessor import load_image_bgr, remove_gridlines

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/vision", tags=["vision"])


# Görseli açar, bulunamazsa 404 döner
def open_image(image_id: str) -> np.ndarray:
    try:
        return load_image_bgr(get_image_path(image_id))
    except FileNotFoundError:
        logger.warning("Image not found: %s", image_id)
        raise HTTPException(status_code=404, detail="Görsel bulunamadı.")
    except ValueError as error:
        logger.error("Image could not be read (%s): %s", image_id, error)
        raise HTTPException(status_code=500, detail="Görsel okunamadı.")


def to_pixel_points(points: list[tuple[float, float]]) -> list[PixelPoint]:
    return [PixelPoint(px=x, py=y) for x, y in points]


# Tıklanan yerdeki çizginin rengini döner
@router.post("/pick-color")
def pick_color(request: PickColorRequest) -> PickColorResponse:
    image = open_image(request.image_id)
    # int() aşağı yuvarlayıp yanlış piksele kaydırabilir, bu yüzden round()
    bgr = pick_color_bgr(image, round(request.px), round(request.py), max(request.radius, 0))
    if is_background(image, bgr):
        logger.warning("No line at clicked position (%.0f, %.0f)", request.px, request.py)
        raise HTTPException(status_code=400, detail="Burada çizgi yok. Çizginin tam üstüne tıkla.")
    return PickColorResponse(bgr=bgr, hex=bgr_to_hex(bgr))


# Seçilen rengin görselde nereleri kapladığını saydam PNG olarak döner
@router.post("/preview-mask")
def preview_mask(request: PreviewMaskRequest) -> PreviewMaskResponse:
    image = open_image(request.image_id)
    if request.remove_grid:
        image = remove_gridlines(image)
    mask = create_color_mask(image, request.target_bgr, request.tolerance)
    return PreviewMaskResponse(mask_png_base64=mask_to_base64_rgba_png(mask))


# Seçilen renkteki eğrinin noktalarını çıkarır (eğri yoksa boş liste)
@router.post("/auto-trace")
def auto_trace(request: AutoTraceRequest) -> AutoTraceResponse:
    points, confidence = trace_curve(
        open_image(request.image_id),
        request.target_bgr,
        tolerance=request.tolerance,
        num_samples=request.num_samples,
        roi=request.roi,
        remove_grid=request.remove_grid,
    )
    logger.info("Auto-trace found %d points, confidence %d", len(points), confidence)
    return AutoTraceResponse(points=to_pixel_points(points), confidence=confidence)


# Görseldeki bütün renkli çizgileri tek seferde bulur
@router.post("/find-curves")
def find_all_curves(request: FindCurvesRequest) -> FindCurvesResponse:
    found = find_curves(
        open_image(request.image_id),
        tolerance=request.tolerance,
        num_samples=request.num_samples,
        axes_area=request.axes_area,
        inside_axes_only=request.inside_axes_only,
    )
    logger.info("Found %d curves", len(found))
    return FindCurvesResponse(curves=[
        FoundCurveResponse(
            bgr=curve.bgr,
            hex=bgr_to_hex(curve.bgr),
            points=to_pixel_points(curve.points),
            confidence=curve.confidence,
            tolerance=curve.tolerance,
        )
        for curve in found
    ])


# Görselin ızgarası silinmiş halini PNG olarak döner
@router.get("/clean-image/{image_id}")
def clean_image(image_id: str) -> Response:
    _, png = cv2.imencode(".png", remove_gridlines(open_image(image_id)))
    return Response(png.tobytes(), media_type="image/png")


# Noktayı yakındaki eğriye yapıştırır
@router.post("/snap")
def snap(request: SnapRequest) -> SnapResponse:
    px, py, snapped = snap_to_curve(
        open_image(request.image_id),
        request.px,
        request.py,
        target_bgr=request.target_bgr,
        search_radius=max(request.search_radius, 0),
        tolerance=request.tolerance,
    )
    return SnapResponse(px=px, py=py, snapped=snapped)
