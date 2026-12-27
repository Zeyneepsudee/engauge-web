import io
import json
import re

import pandas as pd

from app.export.processor import curves_to_dataframe
from app.models import CurveSeries

INVALID_SHEET_CHARS = re.compile(r"[\[\]:*?/\\]")
MAX_SHEET_NAME_LEN = 31


def _sanitize_sheet_name(raw_name: str, used_names: set[str]) -> str:
    """Excel çalışma sayfası adını geçerli ve benzersiz hale getirir (en fazla 31 karakter)."""
    cleaned = INVALID_SHEET_CHARS.sub("_", raw_name).strip().strip("'")
    base = cleaned or "Egri"
    candidate = base[:MAX_SHEET_NAME_LEN]

    counter = 2
    while candidate.lower() in used_names:
        suffix = f" ({counter})"
        candidate = f"{base[:MAX_SHEET_NAME_LEN - len(suffix)]}{suffix}"
        counter += 1

    used_names.add(candidate.lower())
    return candidate


def _auto_fit_columns(worksheet) -> None:
    """Excel sütun genişliklerini içeriğe göre okunaklı olacak şekilde ayarlar."""
    for column_cells in worksheet.columns:
        max_len = max(
            (len(str(cell.value)) if cell.value is not None else 0)
            for cell in column_cells
        )
        col_letter = column_cells[0].column_letter
        worksheet.column_dimensions[col_letter].width = min(max(max_len + 3, 10), 40)


def export_csv_bytes(curves: list[CurveSeries]) -> bytes:
    """Excel'de Türkçe karakterlerin düzgün açılması için UTF-8 BOM'lu CSV üretir."""
    df = curves_to_dataframe(curves)
    return df.to_csv(index=False).encode("utf-8-sig")


def export_excel_bytes(curves: list[CurveSeries]) -> bytes:
    """İlk sayfada birleşik özet, sonraki sayfalarda her eğri ayrı olacak şekilde .xlsx üretir."""
    buffer = io.BytesIO()
    summary_df = curves_to_dataframe(curves)
    used_names: set[str] = {"tum_veriler"}

    with pd.ExcelWriter(buffer, engine="openpyxl") as writer:
        summary_df.to_excel(writer, sheet_name="Tum_Veriler", index=False)
        _auto_fit_columns(writer.sheets["Tum_Veriler"])

        for curve in curves:
            sheet_name = _sanitize_sheet_name(curve.name, used_names)
            curve_df = curves_to_dataframe([curve]).drop(columns=["curve_name"])
            curve_df.to_excel(writer, sheet_name=sheet_name, index=False)
            _auto_fit_columns(writer.sheets[sheet_name])

    return buffer.getvalue()


def export_json_bytes(curves: list[CurveSeries]) -> bytes:
    """Eğrileri ve noktalarını okunaklı UTF-8 JSON olarak dışa aktarır."""
    payload = {
        "curves": [
            {
                "id": curve.id,
                "name": curve.name,
                "color_hex": curve.color_hex,
                "visible": curve.visible,
                "points": [
                    {
                        "x": point.real_x,
                        "y": point.real_y,
                        "px": point.px,
                        "py": point.py,
                        "is_auto": point.is_auto,
                    }
                    for point in curve.points
                ],
            }
            for curve in curves
        ]
    }
    return json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8")
