"""Web sürümü: web/ + site/ -> dist/site. GitHub Pages iş akışı çalıştırır.
Kullanım: build_site.py [--mirror]   (--mirror: NOAA ve GHEC kopyalarını indirir)

Kopyası alınanlar yalnızca yeniden dağıtıma açık olanlardır: NOAA (kamu malı) ve GEM GHEC (CC BY-SA 3.0).
İndirme başarısız olursa yayındaki son kopya, kendi tarihiyle korunur."""
import sys, os, re, json, time, shutil, datetime, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = ROOT+'/dist/site'; URL = 'https://mrbrkers.github.io/gei-android/'
V = json.load(open(ROOT+'/version.json'))
shutil.rmtree(OUT, ignore_errors=True); shutil.copytree(ROOT+'/web', OUT); shutil.copytree(ROOT+'/site', OUT, dirs_exist_ok=True)
shutil.copy(ROOT+'/LICENSE', OUT+'/LICENSE.txt'); shutil.copy(ROOT+'/DATA_LICENSES.md', OUT+'/DATA_LICENSES.md')

DESC = 'Earthquakes, active faults and 4,000 years of earthquake history on a 3D globe. Free, open source, runs in your browser. Not a prediction tool.'
HEAD = f"""<meta name="description" content="{DESC}">
<meta name="theme-color" content="#0a161d">
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" type="image/png" href="icon-192.png"><link rel="apple-touch-icon" href="icon-touch.png">
<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="GEI"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="canonical" href="{URL}">
<meta property="og:type" content="website"><meta property="og:url" content="{URL}"><meta property="og:title" content="GEI – Global Earthquake Intelligence"><meta property="og:description" content="{DESC}">
<meta property="og:image" content="{URL}og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="app.css">"""
def sub(s, a, b):
    assert s.count(a) == 1, a
    return s.replace(a, b)
h = open(OUT+'/index.html').read()
h = sub(h, '<link rel="stylesheet" href="app.css">', HEAD); h = sub(h, 'worker-src blob:; connect-src ', "worker-src 'self' blob:; manifest-src 'self'; connect-src 'self' ")
h = sub(h, '<script src="js/app.js"></script>', '<script src="js/app.js"></script>\n<script src="site.js"></script>\n<noscript>GEI needs JavaScript to draw the globe.</noscript>')
TAG = V['name']+'-'+os.environ.get('GITHUB_RUN_NUMBER', '0')
h = re.sub(r'((?:src|href)="(?:js|data)/[\w.]+\.js|(?:src|href)="(?:site\.js|app\.css))"', r'\1?v='+TAG+'"', h)   # yeni sürüm hemen görünsün
open(OUT+'/index.html', 'w').write(h)
sw = open(OUT+'/sw.js').read(); open(OUT+'/sw.js', 'w').write(sub(sw, '__VERSION__', TAG))

def get(u, ms=60):
    for k in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'GEI-open-source-app/'+V['name']+' (+https://github.com/MrBrkers/gei-android)'}), timeout=ms) as r: return r.read()
        except Exception as e:
            err = e; time.sleep(3*(k+1))
    raise err
KEEP = 'id year month day latitude longitude eqMagnitude eqMagMw eqMagMs eqMagUnk eqMagMb eqMagMl eqMagMfa intensity eqDepth locationName deaths tsunamiEventId'.split()
def noaa():
    items, p, n = [], 1, 1
    while p <= n:
        j = json.loads(get(f'https://www.ngdc.noaa.gov/hazel/hazard-service/api/v1/earthquakes?minYear=-2200&maxYear=2100&page={p}')); items += j['items']; n = j['totalPages']; total = j['totalItems']; p += 1; time.sleep(.3)
    assert len(items) >= total*.98 and total > 5000, (len(items), total)
    return json.dumps({'source': 'NOAA NCEI/WDS Significant Earthquake Database, doi:10.7289/V5TD9V7K, public domain; selected fields', 'items': [{k: i[k] for k in KEEP if i.get(k) not in (None, '')} for i in items]}, ensure_ascii=False, separators=(',', ':')).encode()
def ghec():
    b = get('https://emidius.eu/GEH/download/GEM-GHEC-v1.txt'); assert b'\tYear\t' in b and len(b) > 50000, len(b); return b
if '--mirror' in sys.argv:
    os.makedirs(OUT+'/mirror'); meta = {}
    try: old = json.loads(get(URL+'mirror/meta.json'))
    except Exception: old = {}
    for k, f, fn, lic in (('noaa', 'noaa.json', noaa, 'Public domain'), ('ghec', 'ghec.txt', ghec, 'CC BY-SA 3.0, (c) 2013 GEM Foundation, Albini et al. 2013')):
        # Kaynak sunucuları yormamak için yayındaki kopya 6 günden yeniyse yeniden indirilmez.
        try:
            if k in old and (datetime.datetime.now(datetime.timezone.utc)-datetime.datetime.fromisoformat(old[k]['at'].replace('Z', '+00:00'))).days < 6:
                b = get(URL+'mirror/'+f); open(OUT+'/mirror/'+f, 'wb').write(b); meta[k] = {'file': f, 'at': old[k]['at'], 'license': lic}; print(k, 'mevcut kopya', old[k]['at']); continue
        except Exception as e: print(k, 'mevcut kopya okunamadı', repr(e)[:120])
        try: b = fn(); at = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
        except Exception as e:
            print('::warning::'+k, 'could not be downloaded:', repr(e)[:300])
            if k not in old: continue
            try: b = get(URL+'mirror/'+f); at = old[k]['at']
            except Exception as e2: print('::warning::no earlier copy either', repr(e2)[:200]); continue
        open(OUT+'/mirror/'+f, 'wb').write(b); meta[k] = {'file': f, 'at': at, 'license': lic}; print(k, len(b)//1024, 'KB', at)
    json.dump(meta, open(OUT+'/mirror/meta.json', 'w'))
print('site', V['name'], sum(os.path.getsize(os.path.join(d, f)) for d, _, F in os.walk(OUT) for f in F)//1024, 'KB')
