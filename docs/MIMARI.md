# Mimari, veri şeması ve yol haritası

## 1. Neden sunucusuz

Şartname Next.js, FastAPI, PostGIS ve Redis istiyordu. APK içinde bunlar çalışmaz ve sürekli açık bir sunucu gerekir. İlk sürüm bu yüzden telefonda çalışır:

| Şartname | Uygulamadaki karşılığı |
|---|---|
| Next.js, React, Tailwind | Çerçevesiz JS ve CSS, WebView |
| CesiumJS, Three.js, Deck.gl | `globe.js`, doğrudan WebGL2 (21 KB) |
| Plotly | `charts.js`, SVG |
| FastAPI toplayıcıları | `data.js`, kaynak başına ayrı modül |
| PostgreSQL, PostGIS, Redis | IndexedDB ve bellek içi uzamsal işlevler |
| NumPy, SciPy, scikit-learn | `models.js`, Web Worker |

```
USGS  EMSC  ISC  NGL ──► data.js ──► doğrulama ──► eşleme (sols[]) ──► app.js ──► globe.js
GEM  PB2002  Natural Earth (gömülü) ─┘        └──► IndexedDB        └► models.js (Worker) ─► rapor, asistan
```

## 2. Veri şeması

Telefondaki deprem kaydı:

| Alan | Anlam |
|---|---|
| `id`, `src`, `net` | kaynak kimliği, kurum, katkı veren ağ |
| `t`, `upd` | oluş ve güncellenme zamanı (ms, UTC) |
| `lat`, `lon`, `dep`, `mag`, `mt` | konum, derinlik (km), büyüklük ve türü |
| `status`, `nst`, `gap`, `rms` | güvenilirlik göstergeleri |
| `sols[]` | her kurumun özgün, değiştirilmemiş çözümü |

IndexedDB anahtarları: `live`, `win:<aralık>`, `reg:<bölge>`, `gnss:<çerçeve>`; değer `{at, v}`.

Sunucu aşamasına geçilirse önerilen PostGIS şeması:

```sql
CREATE TABLE source   (id text PRIMARY KEY, name text, license text, url text);
CREATE TABLE event    (id bigserial PRIMARY KEY, preferred bigint, created_at timestamptz DEFAULT now());
CREATE TABLE solution (id bigserial PRIMARY KEY, event_id bigint REFERENCES event, source_id text REFERENCES source,
  source_event_id text, network text, origin_time timestamptz, geom geography(Point,4326), depth_km real,
  mag real, mag_type text, status text, nst int, gap real, rms real, updated_at timestamptz, fetched_at timestamptz,
  raw jsonb, UNIQUE (source_id, source_event_id, network));
CREATE TABLE fault    (id bigserial PRIMARY KEY, catalog text, catalog_id text, name text, slip_type text,
  rate real, rate_min real, rate_max real, dip real, rake real, geom geography(LineString,4326));
CREATE TABLE gnss_velocity (station text, frame text, geom geography(Point,4326), ve real, vn real, vu real,
  se real, sn real, su real, t0 real, t1 real, fetched_at timestamptz, PRIMARY KEY (station, frame));
CREATE TABLE insar_product (id text PRIMARY KEY, geom geography(Polygon,4326), t0 date, t1 date, path text, processor text);
CREATE TABLE forecast (id bigserial PRIMARY KEY, region text, model text, made_at timestamptz, horizon_days int,
  target_mag real, p real, p_lo real, p_hi real, params jsonb, outcome boolean);
CREATE INDEX ON solution USING gist (geom); CREATE INDEX ON solution (origin_time);
```

## 3. Modeller

| Konu | Yöntem |
|---|---|
| Tamlık (Mc) | En yüksek eğrilik + 0,2, b-kararlılığı |
| b değeri | Aki-Utsu, Shi ve Bolt belirsizliği |
| Uzun dönem olasılık | Poisson + kesikli Gutenberg-Richter, aşırı saçılım düzeltmeli aralık |
| Kısa dönem olasılık | Zamansal ETAS, en çok olabilirlik, 12.000 dallanma benzetimi |
| Artçı | Reasenberg ve Jones 1989, genel Kaliforniya parametreleri |
| Sınıflandırma | Zaliapin en yakın komşu + iki bileşenli Gauss karışımı |
| Aktivite değişimi | Negatif binom, Benjamini-Hochberg |
| Doğrulama | İlk %60 eğitim, kalanda sırayla 7 ve 30 günlük pencereler: Brier, bilgi kazancı, yanlış alarm, kaçırma, kalibrasyon |

### Tarihsel yinelenme (1.1.0)

| Adım | Yöntem |
|---|---|
| Kaynaklar | USGS M6+ (1900–), GHEC (1000–1903), AHEAD/EPICA M5,5+ (1000–1899, 32° doğuya kadar), NOAA (MÖ 2150–) |
| Eşleme | Aynı ay (±45 gün) ve 200 km; çözümler `sols[]` içinde. Büyüklük önceliği yukarıdaki sırada |
| Büyüklüğü olmayan kayıt | Aynı şiddetteki ölçülü olayların ortalaması; `est: true` ve sapmasıyla gösterilir. Şiddet de yoksa hesaba girmez |
| Ana olay | 200 km içinde, 1900 öncesi 2 yıl, sonrası 1 yıl penceresinde tek olay |
| Düzenli dönem | Poisson hızında artış yönlü değişim noktası; tüm kayıt değeri de yanında verilir |
| Yinelenme | Hız ve gama aralığı; CV, aynı sayıda aralıklı rastgele dizilerle karşılaştırılır |
| Periyot | Schuster taraması, 400 rastgele diziden %95 sınırı |
| Yenilenme | BPT ve lognormal; yalnız zaman sıralı sınamada Poisson'u geçerse öne çıkar |

`t` MÖ tarihler için negatif milisaniyedir; `yr` astronomik kesirli yıldır (MÖ 1 = 0); `prec` = `y`, `m`, `d`.

Bilinen sınırlar: ETAS yalnız zamansaldır (bölge dışındaki depremin etkisi yok); büyük şok sonrası ilk saatlerde katalog eksikliği düzeltilmez; paleosismik hendek verisi toplu olarak bağlı değildir, yalnız iki yayın değeri karşılaştırma için gösterilir.

## 4. Yol haritası

| Aşama | Durum |
|---|---|
| 1 Küre ve USGS | Kod hazır |
| 2 Tarihsel katalog, EMSC, ISC | Kod hazır; ISC olay bazında |
| 3 Fay ve plaka katmanları | Hazır, veri gömülü |
| 4 GNSS | Kod hazır (NGL) |
| 4 InSAR | Yok: Earthdata hesabı ve sunucu gerekir |
| 5 Olasılık modelleri, asistan | Hazır; asistan kural tabanlı, dil modeli değil |
| 6 Zaman makinesi | Hazır |
| Sonrası | AFAD/Kandilli kaynağı, hendek veritabanı, bildirim, uzamsal ETAS, sunucu, InSAR |
