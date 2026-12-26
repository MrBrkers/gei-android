# GEI çalışma notları

- Uygulamanın varsayılan dili İngilizce, ikinci dili Türkçe.
- İmza anahtarı depoya asla eklenmez; GitHub gizli değeri `GEI_SIGNING_KEY`.
- Uygulama = `web/` (çerçevesiz JS) + tek etkinlikli WebView kabuğu (`android/`). Harici JS kütüphanesi yok.
- Dosyalar: `models.js` istatistik (Worker ve Node), `globe.js` WebGL2 küre, `data.js` kaynaklar ve önbellek, `history.js` tarihsel kataloglar ve zaman grafiği, `charts.js`, `assistant.js`, `app.js` arayüz.
- Her arayüz metni kodda iki dilde yazılır: `($en ? 'English' : 'Türkçe')`. Yeni metinde ikisini de ekle. Sayı ve tarihte `GEI_LOC` kullan. Dil denetimi: `python3 tests/shots.py <usgs_23k.csv> /tmp --dil` (veri: plotly/datasets deposu).
- `web/data/*.js` üretilmiş dosyadır; elle düzenleme, `tools/build_data.py` ile yeniden üret.
- Her değişiklikte: `version.json` içindeki `code` değerini artır, model testini çalıştır.
- `MainActivity.java` değişirse `tools/build_apk.py` içindeki `dex()` de değişmeli; değişmiyorsa yalnız Actions derlemesini kullan.
- Yeni bir sunucuya bağlanırken `web/index.html` içindeki CSP `connect-src` satırına ekle.
- Dışarıdan gelen her metni `E()` ile kaçır.

- Web sürümü: `web/` + `site/` → `tools/build_site.py` → GitHub Pages. `D.web` tarayıcıda çalışıldığını söyler. Tarayıcının okuyamadığı kaynak "bağlı değil" gösterilir; kopyası yalnız lisansı izin veriyorsa sunulur. Denetim: `tests/web_test.py`.

## Bilimsel kurallar (değişmez)
- Kesin tarih, saat, büyüklük tahmini iddia edilmez. Sahte veri, sahte animasyon, çalışmayan kaynağı çalışır gösterme yok.
- Ölçüm, model ve tahmin görsel olarak ayrılır. Kurumların özgün çözümleri `sols[]` içinde ayrı kalır, ortalaması alınmaz.
- İstatistik tek kaynaktan (USGS) hesaplanır. Yeni model, zaman sıralı sınamada Poisson'dan kötüyse başlıkta kullanılmaz.
