import logging
from pathlib import Path
from uuid import UUID, uuid4

import cv2
import numpy as np

logger = logging.getLogger(__name__)

# Görsellerin kaydedileceği klasör (yoksa oluşturulur)
UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

ALLOWED_EXTENSIONS = [".png", ".jpg", ".jpeg", ".bmp", ".webp"]


def save_uploaded_image(file_bytes: bytes, original_filename: str) -> tuple[str, int, int]:
    # Durum 1: Dosya uzantısı desteklenmiyor
    extension = Path(original_filename).suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise ValueError("Desteklenmeyen dosya türü. PNG, JPG, BMP veya WEBP yükleyin.")

    # Durum 2: Dosya boş
    if not file_bytes:
        raise ValueError("Dosya boş.")

    # Durum 3: Dosyanın içeriği görsel değil (OpenCV açamazsa None döner)
    image = cv2.imdecode(np.frombuffer(file_bytes, np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("Dosya geçerli bir görsel değil.")

    # Görsele benzersiz bir kimlik verip diske kaydediyoruz
    image_id = str(uuid4())
    path = UPLOAD_DIR / (image_id + extension)
    path.write_bytes(file_bytes)

    # OpenCV boyutu (yükseklik, genişlik, kanal) sırasıyla verir
    height, width = image.shape[:2]
    logger.info("Image saved: %s (%dx%d)", path.name, width, height)
    return image_id, width, height


def get_image_path(image_id: str) -> Path:
    # Güvenlik: kimlik UUID değilse reddet ("../" ile başka dosyalara erişilemesin)
    try:
        UUID(image_id)
    except ValueError:
        raise FileNotFoundError(image_id)

    # Uzantıyı bilmediğimiz için izin verilen uzantıları sırayla deniyoruz
    for extension in ALLOWED_EXTENSIONS:
        path = UPLOAD_DIR / (image_id + extension)
        if path.exists():
            return path

    raise FileNotFoundError(image_id)
