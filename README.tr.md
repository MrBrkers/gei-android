[English](README.md)

# GEI – Global Earthquake Intelligence (Android)

Telefonda tek başına çalışan küresel deprem, fay ve olasılık uygulaması. Sunucu gerektirmez.

## APK

- **GitHub:** `main` dalına her gönderimde `.github/workflows/apk.yml` testleri çalıştırır, APK derler ve Releases sayfasına koyar.
- **SDK olmadan:** `python3 tools/build_apk.py` → `dist/GEI-Earthquake.apk`, ardından `python3 tools/verify_apk.py dist/GEI-Earthquake.apk`

İmza anahtarı depoda yoktur. GitHub derlemesi onu `GEI_SIGNING_KEY` gizli değerinden okur; bu değer yoksa (örneğin çatallanmış depolarda) hata ayıklama APK'sı üretilir. Python betiği kendi geliştirme anahtarını `android/local.p12` olarak oluşturur.

**Tarayıcıda aç: https://mrbrkers.github.io/gei-android/**. Web sürümü `tools/build_site.py --mirror` ile `dist/site` klasörüne üretilir; `.github/workflows/pages.yml` her gönderimde yayınlar ve katalog kopyalarını haftalık yeniler.

## Test

    node tests/models.test.js tests/data/gcmt_1976_2013.csv tests/data/usgs_2018-02_hafta.json
    node tests/history.test.js
    python3 tests/ui_test.py tests/data/usgs_2018-02_hafta.json tests/data/gcmt_1976_2013.csv /tmp

Ayrıntılı mimari, veri şeması ve yol haritası: `docs/MIMARI.md`

## Veri ve atıf

Tarihsel: NOAA NCEI/WDS Global Significant Earthquake Database, MÖ 2150– (doi:10.7289/V5TD9V7K, kamu malı) · GEM GHEC v1.0, 1000–1903 (CC BY-SA 3.0; Albini ve ark. 2013) · AHEAD/EPICA v1.1, 1000–1899 (CC BY 4.0; Rovida ve Antonucci 2021)

USGS ComCat (kamu malı) · EMSC (CC BY 4.0) · ISC Bulletin (atıf gerekli) · GEM Global Active Faults (CC BY-SA 4.0; Styron ve Pagani 2020) · PB2002 (Bird 2003; Ahlenius, ODC-By) · NGL MIDAS (Blewitt ve ark. 2016, 2018) · Natural Earth (kamu malı) · Fira Sans (SIL OFL 1.1) · Test verisi: Global CMT, pyCSEP deposundan (BSD-3)

## Lisans

Kod [MIT](LICENSE) lisanslıdır. Gömülü veri ve yazı tipi kendi lisanslarını korur: [DATA_LICENSES.md](DATA_LICENSES.md).
