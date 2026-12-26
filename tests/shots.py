"""Tanıtım görüntüleri ve dil denetimi. Yalnız gerçek kayıtlar: USGS Şubat 2018 haftası, USGS M5,5+ 1965-2016 (plotly/datasets),
USGS M6+ Kuzey Anadolu 1900-2026, NOAA ve GHEC. EMSC ve AHEAD buradan alınamadığı için kapalıdır (uygulama bunu yazar).
Kullanım: shots.py <usgs_23k.csv> <cikti> [--dil]"""
import sys, re, csv, json, os, asyncio, datetime as dt, urllib.parse as up
sys.argv_ = sys.argv; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); T = ROOT+'/tests/data/'; out = sys.argv[2]; U = dt.timezone.utc
import importlib.util
from playwright.async_api import async_playwright
wk = json.load(open(T+'usgs_2018-02_hafta.json'))['features']
def feat(i, t, la, lo, z, m, mt, pl): return {'type': 'Feature', 'id': i, 'properties': {'mag': m, 'place': pl, 'time': t, 'updated': t, 'status': 'reviewed', 'net': 'us', 'magType': mt, 'type': 'earthquake', 'url': ''}, 'geometry': {'type': 'Point', 'coordinates': [lo, la, z]}}
kaf = [];
for l in open(T+'usgs_kaf_m6.txt'):
    if l[0] != '#': c = l.rstrip('\n').split('|'); kaf.append(feat(c[0], int(dt.datetime.fromisoformat(c[1]).replace(tzinfo=U).timestamp()*1000), float(c[2]), float(c[3]), float(c[4]), float(c[6]), c[5], c[7]))
g = []
for i, r in enumerate(csv.DictReader(open(sys.argv[1]))):
    try: d = dt.datetime.strptime(r['Date'], '%m/%d/%Y')
    except ValueError: d = dt.datetime.fromisoformat(r['Date'][:10])
    la, lo = float(r['Latitude']), float(r['Longitude'])
    if 38.8 <= la <= 41.6 and 25.3 <= lo <= 41.7 and float(r['Magnitude']) >= 6: continue
    g.append(feat(f'g{i}', int(d.replace(hour=12, tzinfo=U).timestamp()*1000), la, lo, None, float(r['Magnitude']), '', ''))
ALL = kaf+g+wk
NOAA = []
for i, l in enumerate(x for x in open(T+'noaa_kaf.txt') if x[0] != '#'):
    c = l.rstrip('\n').split('|'); d = {'id': i+1, 'year': int(c[0]), 'latitude': float(c[3]), 'longitude': float(c[4]), 'locationName': 'TURKEY: '+c[7] if c[7] != 'TURKEY' else 'TURKEY'}
    for k, v, f in (('month', c[1], int), ('day', c[2], int), ('eqMagnitude', c[5], float), ('intensity', c[6], int)):
        if v: d[k] = f(v)
    NOAA.append(d)
H = {'Access-Control-Allow-Origin': '*'}; LANG = ['en']
def rt(now):
    P = lambda s: dt.datetime.fromisoformat(s).replace(tzinfo=U).timestamp()*1000
    def sel(q):
        f = lambda k, d: float(q[k][0]) if k in q else d; a, b, m = P(q['starttime'][0]), P(q['endtime'][0]) if 'endtime' in q else 9e15, f('minmagnitude', -9); r = []
        for e in ALL:
            p = e['properties']; x, y = e['geometry']['coordinates'][:2]
            if p['mag'] is None or p['mag'] < m or not a <= p['time'] <= b: continue
            if 'minlongitude' in q and not (any(f('minlongitude', 0) <= x+o <= f('maxlongitude', 0) for o in (-360, 0, 360)) and f('minlatitude', 0) <= y <= f('maxlatitude', 0)): continue
            if 'latitude' in q and ((y-f('latitude', 0))**2+(x-f('longitude', 0))**2)**.5*100 > f('maxradiuskm', 0): continue
            r.append(e)
        return sorted(r, key=lambda e: -e['properties']['time'])
    async def go(r):
        u = up.urlparse(r.request.url); q = up.parse_qs(u.query)
        if 'usgs' in u.netloc:
            if 'summary' in u.path: n = now.timestamp()*1000; w = {'all_hour': 36e5, 'all_week': 6048e5}[u.path.split('/')[-1].split('.')[0]]; return await r.fulfill(json={'features': [e for e in ALL if n-w <= e['properties']['time'] <= n]}, headers=H)
            return await r.fulfill(json={'count': len(sel(q))} if u.path.endswith('count') else {'features': sel(q)}, headers=H)
        if 'ngdc' in u.netloc: return await r.fulfill(json={'items': NOAA, 'page': 1, 'totalPages': 1, 'totalItems': len(NOAA)}, headers=H)
        if u.path.endswith('GHEC-v1.txt'): return await r.fulfill(body=open(T+'ghec_kaf.txt').read(), headers=H)
        return await r.abort()
    return go
async def page(b, now, w=412, h=915, s=2.625, lang='en'):
    c = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=s, is_mobile=True, has_touch=True, locale='en-GB', timezone_id='Europe/Istanbul'); await c.add_init_script(f"try{{localStorage.setItem('gei.lang','{lang}')}}catch(e){{}}"); p = await c.new_page()
    p.on('pageerror', lambda e: print('SAYFA HATASI', e)); await c.route(re.compile('^https:'), rt(now)); await p.clock.install(time=now); await p.goto('file://'+ROOT+'/web/index.html'); await p.wait_for_timeout(200); await p.clock.resume(); await p.wait_for_timeout(3000); return p
W18, NOW = dt.datetime(2018, 2, 7, 1, 40, tzinfo=U), dt.datetime(2026, 12, 26, 14, tzinfo=U)
async def shots(b):
    async def s(p, n, ms=1500): await p.wait_for_timeout(ms); await p.screenshot(path=f'{out}/{n}.png')
    p = await page(b, W18); await p.click('[data-w=d7]'); await p.evaluate("GEIApp.lay.faults=true;GEIApp.globe.flyTo(152,12,1.42)"); await s(p, '1_globe_live', 4000); print(await p.inner_text('#count'), await p.inner_text('#sub')); await p.close()
    p = await page(b, NOW); await p.evaluate("GEIApp.goCus('1999-08-10','1999-12-30',5.5)"); await p.wait_for_timeout(1200); await p.evaluate("GEIHistory.open(GEI.systems[0])"); await p.wait_for_selector('#hu'); await p.evaluate("[...document.querySelectorAll('#sbody h3')].find(h=>/through time/.test(h.textContent)).scrollIntoView()"); await s(p, '2_timeline'); print((await p.inner_text('#sbody'))[:380].replace('\n', ' / '))
    await p.evaluate("[...document.querySelectorAll('#sbody h3')].find(h=>/How often/.test(h.textContent)).scrollIntoView()"); await s(p, '3_recurrence'); await p.evaluate("[...document.querySelectorAll('#sbody h3')].find(h=>/How many/.test(h.textContent)).scrollIntoView()"); await s(p, '3b_periods')
    await p.click('[data-t=ai]'); await p.fill('#askt', 'How often does an M7 happen on the North Anatolian Fault?'); await p.click('#askf button'); await p.wait_for_timeout(100); await p.wait_for_selector('#prg', state='detached', timeout=60000); await s(p, '5_assistant'); print((await p.locator('.msg').last.inner_text())[:600].replace('\n', ' / ')); await p.close()
    p = await page(b, NOW); await p.evaluate("GEIApp.goCus('2004-12-20','2005-04-30',5.5)"); await p.wait_for_timeout(1500); await p.evaluate("GEIApp.globe.flyTo(97,7,.62)"); await s(p, '4_time_machine', 3500); print(await p.inner_text('#count'), await p.inner_text('#sub')); await p.close()
    p = await page(b, NOW); await p.evaluate("GEIApp.goCus('1999-08-10','1999-12-30',5.5)"); await p.wait_for_timeout(1200); await p.evaluate("GEIApp.globe.flyTo(31,39.9,.16)"); await s(p, '6_faults', 3500); await p.close()
async def lang(b, L):
    seen = set(); p = await page(b, W18, 390, 844, 1, L)
    async def grab():
        await p.wait_for_timeout(350); t = await p.evaluate("[document.body.innerText,...[...document.querySelectorAll('[aria-label],[placeholder],[data-tip]')].flatMap(e=>[e.getAttribute('aria-label'),e.getAttribute('placeholder'),e.getAttribute('data-tip')])].filter(Boolean).join('\\n')"); seen.update(x.strip() for x in t.split('\n') if x.strip())
    await grab()
    for x in ['[data-t=list]', '#bLayers', '#bSources']: await p.click(x); await grab()
    await p.click('#sclose'); await p.click('[data-t=list]'); await p.wait_for_timeout(300); await p.click('#sbody [data-q]'); await grab(); await p.click('#sclose'); await p.evaluate("GEIApp.fault(GEI.faults.find(f=>f.id==='ME_TRCS001'))"); await grab(); await p.evaluate("document.querySelector('[data-f]').click()"); await grab(); await p.evaluate("document.querySelector('[data-w=cus]').click()"); await grab(); await p.click('#sclose')
    await p.evaluate("GEIApp.lay.gnss=false;GEIApp.close()"); await p.click('[data-t=an]'); await grab(); await p.select_option('#reg', 'jp'); await p.wait_for_timeout(400); await p.evaluate("document.querySelector('#run').click()"); await p.wait_for_selector('#res .ch', timeout=90000); await p.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)"); await grab()
    await p.evaluate("GEIHistory.open(GEI.systems[0])"); await p.wait_for_selector('#hu'); await p.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)"); await grab(); await p.evaluate("document.querySelector('#sbody svg [data-q]').dispatchEvent(new MouseEvent('click',{bubbles:true}))"); await grab()
    Q = {'en': ['Which regions are most active right now?', 'Where did activity increase in the last 30 days?', 'What is the 30-day probability of an M6 in Türkiye?', 'What do the data show about the North Anatolian Fault?', 'How often does an M7 happen in Marmara?', 'Latest earthquakes in Marmara', 'Where is aftershock probability high?', 'Where is more data needed?', 'Will there be an earthquake in Istanbul tomorrow?', 'Largest earthquakes in Japan', 'Are the data sources connected?', 'probability', 'write me a poem', '7-day probability for Japan', 'Is there satellite data?'], 'tr': ['Şu anda en aktif bölgeler hangileri?', 'Marmara’da kaç yılda bir M7 oluyor?', 'Yarın deprem olacak mı?', 'Japonya için 7 günlük olasılık']}[L]
    await p.evaluate("document.querySelector('[data-t=ai]').click()"); await grab()
    for q in Q: print(L, q, '->', await p.evaluate("q=>{const o=GEIAssistant.parse(q);return [o.i,o.region&&o.region.tr,o.mag,o.days].join(' ')}", q)); await p.fill('#askt', q); await p.click('#askf button'); await p.wait_for_timeout(80); await p.wait_for_selector('#prg', state='detached', timeout=90000); await grab()
    await p.close(); return seen
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        if '--dil' in sys.argv:
            e = await lang(b, 'en'); names = r'Türkiye|Düzce|Türkçe\S*|Kahramanmaraş|İ\w+|\w*[ğışçöüÇŞĞÖÜ]\w*, Turkey|Psará|Kamari\w+'; tr = [x for x in e if re.search(r'[çğıöşüÇĞİÖŞÜ’]', re.sub(names, '', x)) or re.search(r'\b(deprem|yıl|ve|ile|kaynak|bir|için|fay|olay|gün|büyük|kayıt|adet|yok|var|sn|kurum|istasyon|derin|veya|den|beri|MÖ)\b', x) or re.search(r'%\d|\d,\d(?!\d\d)', x)]; print('\nİNGİLİZCEDE ŞÜPHELİ', len(tr)); [print('  ', x[:160]) for x in sorted(tr)]
            t = await lang(b, 'tr'); en = [x for x in t if re.search(r'\b(the|and|of|with|since|earthquakes?|years?|days?|source|magnitude|depth|not)\b', x, re.I) and 'km' not in x]; print('\nTÜRKÇEDE ŞÜPHELİ', len(en)); [print('  ', x[:160]) for x in sorted(en)]
        else: await shots(b)
        await b.close()
asyncio.run(main())
