# Engauge Studio

Grafik resimlerini sayılara çeviren web uygulaması. Bir grafiğin görselini yüklersin, eksenlerde değerini bildiğin 3 noktayı gösterirsin, uygulama eğrinin noktalarını çıkarıp Excel, CSV veya JSON olarak verir.

[Engauge Digitizer](https://github.com/akhuettel/engauge-digitizer) programından esinlenen bir ders projesidir.

## Özellikler

- **Dosya türleri:** PNG, JPG, BMP, WEBP, TIFF ve PDF.
- **PDF'ten grafik bulma:** 100 sayfaya kadar PDF'teki çizgi grafiklerini kendisi bulup listeler. Hazır olanlar tek Excel dosyasında indirilir.
- **Eksen kalibrasyonu:** Pikselleri gerçek değerlere çevirir. Doğrusal ve logaritmik eksenlerde, eğik taranmış grafiklerde de çalışır.
- **Otomatik eğri çıkarma:** Seçilen renkteki eğriyi bulup noktalarını çıkarır.
- **Bütün çizgileri bulma:** Grafikteki renkli çizgileri tek tıkla, ayrı ayrı çıkarır. Siyah ve gri çizgiler üstüne tıklanarak seçilir.
- **Güven puanı:** Çizginin ne kadarının resimde net görüldüğünü gösterir. Çizgi kesikse veya aynı renkte başka çizgiler varsa puan düşer, o zaman noktaları kontrol etmek gerekir.
- **Elle düzenleme:** Nokta ekleme, sürükleme, silme ve geri alma. Eklenen nokta istenirse en yakın eğriye yapışır.
- **Izgara temizleme:** Arka plandaki kareli çizgileri kendiliğinden siler, istenirse kapatılır.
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

Ekranın üstündeki rehber sıradaki adımı gösterir:

1. **Dosya Seç** veya **Örnek grafikle dene**'ye bas.
2. Eksenlerde değeri yazan 3 noktaya tıkla ve değerlerini gir. Örnek grafikte: sol alt (0, 0), sağ alt (10, 0), sol üst (0, 30). Eksen 1, 10, 100 diye artıyorsa yanındaki kutuyu işaretle.
3. Sayılara çevirmek istediğin çizginin üstüne tıkla, noktalar kendiliğinden çıkar. Birden fazla çizgi varsa **Bütün çizgileri bul**'a bas.
4. **Excel indir**'e bas. CSV ve JSON için sağdaki tablonun altındaki düğmeleri kullan.

Tam yerine tıklamak için nokta seçerken imlecin yanında büyüteç çıkar. Grafiğin sağ üstündeki düğmelerle de yakınlaştırılır, tutup çekerek kaydırılır. Farenle bir düğmenin üstüne gelince ne işe yaradığı yazar.

## Nasıl çalışır?

Kalibrasyon, 3 veya daha fazla noktadan en küçük kareler yöntemiyle bir dönüşüm matrisi (affine) hesaplar. Bu matris ölçekleme, kaydırma ve döndürmeyi birlikte çözer. Logaritmik eksende hesap değerin `log10`'u ile yapılır, sonuç `10 ** w` ile geri çevrilir.

`sample_graphs` klasöründeki, formülü bilinen ilk 4 grafikte ortalama hata %1'in altındadır. 05, 06 ve 07 numaralı grafikler ızgara temizleme, bütün çizgileri bulma ve güven puanı gibi özellikleri denemek içindir.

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
    vision/          Renk seçme, maske, otomatik eğri çıkarma, PDF'te grafik bulma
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
