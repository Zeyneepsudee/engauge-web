import logging
from pathlib import Path
from uuid import UUID, uuid4

import cv2
import numpy as np
import pypdfium2 as pdfium

logger = logging.getLogger(__name__)

# Görsellerin kaydedileceği klasör (yoksa oluşturulur)
UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

ALLOWED_EXTENSIONS = [".png", ".jpg", ".jpeg", ".bmp", ".webp"]

# Tarayıcı bunları gösteremez, PNG'ye çevirip saklıyoruz
CONVERTED_EXTENSIONS = [".pdf", ".tif", ".tiff"]


# PDF'in ilk sayfasını görsele çevirir (200 DPI), açılamazsa None döner
def read_pdf_page(file_bytes: bytes) -> np.ndarray | None:
    try:
        page = pdfium.PdfDocument(file_bytes)[0]
        return page.render(scale=200 / 72).to_numpy()
    except pdfium.PdfiumError as error:
        logger.warning("PDF could not be opened: %s", error)
        return None


def save_uploaded_image(file_bytes: bytes, original_filename: str) -> tuple[str, int, int]:
    # Durum 1: Dosya uzantısı desteklenmiyor
    extension = Path(original_filename).suffix.lower()
    if extension not in ALLOWED_EXTENSIONS + CONVERTED_EXTENSIONS:
        raise ValueError("Desteklenmeyen dosya türü. PNG, JPG, BMP, WEBP, TIFF veya PDF yükleyin.")

    # Durum 2: Dosya boş
    if not file_bytes:
        raise ValueError("Dosya boş.")

    # Durum 3: Dosyanın içeriği görsel değil (açılamazsa None döner)
    if extension == ".pdf":
        image = read_pdf_page(file_bytes)
    else:
        image = cv2.imdecode(np.frombuffer(file_bytes, np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("Dosya geçerli bir görsel değil.")

    if extension in CONVERTED_EXTENSIONS:
        file_bytes = cv2.imencode(".png", image)[1].tobytes()
        extension = ".png"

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
