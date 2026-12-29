# Engauge Studio

Grafik resimlerini sayılara çeviren web uygulaması. Bir grafiğin görselini yüklersin, eksenlerde değerini bildiğin 3 noktayı gösterirsin, uygulama eğrinin noktalarını çıkarıp Excel, CSV veya JSON olarak verir.

[Engauge Digitizer](https://github.com/akhuettel/engauge-digitizer) programından esinlenen bir ders projesidir.

## Özellikler

- **Dosya türleri:** PNG, JPG, BMP, WEBP, TIFF ve PDF (ilk sayfa).
- **Eksen kalibrasyonu:** Pikselleri gerçek değerlere çevirir. Doğrusal ve logaritmik eksenlerde, eğik taranmış grafiklerde de çalışır.
- **Otomatik eğri çıkarma:** Seçilen renkteki eğriyi bulup noktalarını çıkarır.
- **Elle düzenleme:** Nokta ekleme, sürükleme, silme ve geri alma. Eklenen nokta istenirse en yakın eğriye yapışır.
- **Izgara temizleme:** Arka plandaki kareli çizgileri siler.
- **Önizleme:** Çıkan noktaları grafik olarak çizer, interpolasyon ve yumuşatma uygular.
- **Yaklaşık formül:** Grafiğin üstünde eğriye uyan doğru, parabol, kübik, üstel, doğal logaritma veya sinüs formülünü gösterir.
- **Dışa aktarma:** Excel, CSV, JSON ve panoya kopyalama.
- **Proje kaydetme:** Çalışma `.json` olarak kaydedilip aynı bilgisayarda yeniden açılabilir.

## Kurulum ve çalıştırma

Gerekenler: **Python 3.10+** ve **Node.js 22.12+**

```bash
git clone https://github.com/Zeyneepsudee/engauge-web.git
cd engauge-web
```

Mac / Linux:

```bash
bash start.sh
```

Windows:

```powershell
powershell -ExecutionPolicy Bypass -File start.ps1
```

Komut eksik paketleri kurar, backend'i ve frontend'i birlikte başlatır. İlk çalıştırma birkaç dakika sürebilir.

- Uygulama: http://localhost:5173
- API belgeleri: http://localhost:8000/docs

## Kullanım

1. **Görsel yükle** veya **Örnek grafikle dene**'ye bas.
2. Eksenlerde değeri yazan 3 noktaya tıkla ve değerlerini gir. Örnek grafikte: sol alt (0, 0), sağ alt (10, 0), sol üst (0, 30).
3. Çıkarmak istediğin eğrinin üzerine tıkla.
4. **Eğriyi çıkar**'a bas.
5. Sağ panelden indir.

Eksen 1, 10, 100 diye artıyorsa sol panelden **Log10** seç.

## Nasıl çalışır?

Kalibrasyon, 3 veya daha fazla noktadan en küçük kareler yöntemiyle bir dönüşüm matrisi (affine) hesaplar. Bu matris ölçekleme, kaydırma ve döndürmeyi birlikte çözer. Logaritmik eksende hesap değerin `log10`'u ile yapılır, sonuç `10 ** w` ile geri çevrilir.

`sample_graphs` klasöründeki, formülü bilinen 4 grafikte ortalama hata %1'in altındadır.

## Teknolojiler

- **Backend:** Python, FastAPI, NumPy, OpenCV, SciPy, pandas
- **Frontend:** React, TypeScript, Tailwind CSS, Recharts

## Klasör yapısı

```text
backend/
  app/
    main.py          API adresleri
    models.py        Ortak veri modelleri
    storage.py       Görsel kaydetme ve okuma
    calibration.py   Pikselden gerçek değere dönüşüm
    vision/          Renk seçme, maske, otomatik eğri çıkarma
    export/          Sıralama, interpolasyon, dosya çıktıları
    routers/         Vision ve export API adresleri
  tests/             Testler
frontend/src/        React arayüzü
sample_graphs/       Test grafikleri ve gerçek değerleri
scripts/             Test grafiklerini üreten kod
```

## Testler

Uygulama en az bir kez çalıştırıldıktan sonra:

```bash
cd backend
.venv/bin/python -m pytest          # Mac / Linux
.venv\Scripts\python -m pytest      # Windows
```
