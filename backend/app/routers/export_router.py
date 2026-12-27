from fastapi import APIRouter, HTTPException, Response

from app.export.exporters import export_csv_bytes, export_excel_bytes, export_json_bytes
from app.export.processor import process_curves
from app.models import ExportProcessRequest, ExportProcessResponse, ExportRequest

router = APIRouter(prefix="/api/export", tags=["export"])


@router.post("/process", response_model=ExportProcessResponse)
def process_export_curves(request: ExportProcessRequest) -> ExportProcessResponse:
    """Eğrilere sıralama, interpolasyon veya yumuşatma uygular."""
    try:
        processed = process_curves(
            curves=request.curves,
            operation=request.operation,
            method=request.method,
            num_points=request.num_points,
            window_size=request.window_size,
        )
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error

    return ExportProcessResponse(curves=processed)


@router.post("/csv")
def download_csv(request: ExportRequest) -> Response:
    """Eğrileri UTF-8 BOM'lu CSV dosyası olarak indirir."""
    content = export_csv_bytes(request.curves)
    return Response(
        content=content,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="digitized_data.csv"'},
    )


@router.post("/excel")
def download_excel(request: ExportRequest) -> Response:
    """Eğrileri çok sayfalı Excel (.xlsx) dosyası olarak indirir."""
    content = export_excel_bytes(request.curves)
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="digitized_data.xlsx"'},
    )


@router.post("/json")
def download_json(request: ExportRequest) -> Response:
    """Eğrileri JSON dosyası olarak indirir."""
    content = export_json_bytes(request.curves)
    return Response(
        content=content,
        media_type="application/json; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="digitized_data.json"'},
    )
