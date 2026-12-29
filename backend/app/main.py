import logging

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from app.calibration import calibrate
from app.models import (
    CalibrateRequest,
    CalibrateResponse,
    FoundGraph,
    ImageUploadResponse,
    ProjectState,
    ProjectValidateResponse,
)
from app.storage import get_image_path, save_pdf_graphs, save_uploaded_image

# Log formatı: zaman, seviye, dosya, mesaj
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger(__name__)

app = FastAPI(title="Engauge Studio API")

# Frontend farklı portta (5173) çalıştığı için isteklerine izin veriyoruz
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

# Kişi 2'nin modülü (dosya henüz yoksa uygulama yine de açılır)
try:
    from app.routers.vision_router import router as vision_router
    app.include_router(vision_router)
except ImportError as error:
    logger.warning("Vision router not loaded: %s", error)

# Kişi 3'ün modülü
try:
    from app.routers.export_router import router as export_router
    app.include_router(export_router)
except ImportError as error:
    logger.warning("Export router not loaded: %s", error)


# Sunucunun çalıştığını kontrol etmek için
@app.get("/api/health")
def health():
    return {"status": "ok"}


# Görseli kaydeder, kimliğini ve boyutunu döner
@app.post("/api/images/upload")
def upload_image(file: UploadFile) -> ImageUploadResponse:
    try:
        image_id, width, height = save_uploaded_image(file.file.read(), file.filename)
    except ValueError as error:
        # Kullanıcı hatası: geçersiz dosya
        logger.warning("Upload rejected (%s): %s", file.filename, error)
        raise HTTPException(status_code=400, detail=str(error))
    except OSError as error:
        # Sunucu hatası: dosya diske yazılamadı
        logger.error("Image could not be saved: %s", error)
        raise HTTPException(status_code=500, detail="Görsel kaydedilemedi.")

    return ImageUploadResponse(image_id=image_id, width=width, height=height, url=f"/api/images/{image_id}")


# PDF'in içindeki bütün grafikleri bulur
@app.post("/api/images/find-graphs")
def find_graphs(file: UploadFile) -> list[FoundGraph]:
    try:
        graphs = save_pdf_graphs(file.file.read())
    except ValueError as error:
        logger.warning("PDF rejected (%s): %s", file.filename, error)
        raise HTTPException(status_code=400, detail=str(error))
    except OSError as error:
        logger.error("Graph could not be saved: %s", error)
        raise HTTPException(status_code=500, detail="Grafikler kaydedilemedi.")

    return [
        FoundGraph(page_number=page, image_id=image_id, width=width, height=height, url=f"/api/images/{image_id}")
        for page, image_id, width, height in graphs
    ]


# Kaydedilmiş görseli döner
@app.get("/api/images/{image_id}")
def get_image(image_id: str) -> FileResponse:
    try:
        return FileResponse(get_image_path(image_id))
    except FileNotFoundError:
        logger.warning("Image not found: %s", image_id)
        raise HTTPException(status_code=404, detail="Görsel bulunamadı.")


# Eksen noktalarından kalibrasyon yapar, eğrilerin gerçek değerlerini hesaplar
@app.post("/api/calibrate")
def calibrate_curves(request: CalibrateRequest) -> CalibrateResponse:
    return calibrate(request.calibration, request.curves)


# Kaydedilmiş projenin görselini ve kalibrasyonunu kontrol eder
@app.post("/api/project/validate")
def validate_project(project: ProjectState) -> ProjectValidateResponse:
    result = calibrate(project.calibration, project.curves)
    message = result.error_message

    try:
        get_image_path(project.image_id or "")
    except FileNotFoundError:
        logger.warning("Project image not found: %s", project.image_id)
        message = "Projenin görseli bulunamadı."

    return ProjectValidateResponse(valid=message is None, message=message, calibration_result=result)
