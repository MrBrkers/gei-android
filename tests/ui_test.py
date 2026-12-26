"""Arayüz testi: gerçek geçmiş kayıtlar (USGS Şubat 2018 haftası, Global CMT 1976-2013) USGS API biçiminde yerelden sunulur,
tarayıcı saati o tarihe alınır. Kullanım: ui_test.py <usgs_hafta.json> <gcmt.csv> <cikti>"""
import re, sys, json, csv, datetime as dt, urllib.parse as up, asyncio
from playwright.async_api import async_playwright
import os; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
wk = json.load(open(sys.argv[1])); out = sys.argv[3]; U = dt.timezone.utc
gc = []
for i, r in enumerate(csv.DictReader(open(sys.argv[2]))):
    t = int(dt.datetime(int(r['year']), int(r['month']), int(r['day']), 12, tzinfo=U).timestamp()*1000)
    gc.append({'type': 'Feature', 'id': f'gcmt{i}', 'properties': {'mag': round(float(r['mag']), 1), 'place': '', 'time': t, 'updated': t, 'status': 'reviewed', 'net': 'gcmt', 'magType': 'mw', 'type': 'earthquake', 'url': ''}, 'geometry': {'type': 'Point', 'coordinates': [float(r['lon']), float(r['lat']), float(r['depth'])]}})
allf = gc + wk['features']
from math import radians as R, sin, cos, asin, sqrt
def sel(q):
    g = lambda k, d=None: float(q[k][0]) if k in q else d
    P = lambda s: dt.datetime.fromisoformat(s).replace(tzinfo=U).timestamp()*1000
    t0 = P(q['starttime'][0]) if 'starttime' in q else 0; t1 = P(q['endtime'][0]) if 'endtime' in q else 9e15; m = g('minmagnitude', -9); r = []
    for f in allf:
        p = f['properties']; x, y = f['geometry']['coordinates'][:2]
        if p['mag'] is None or p['mag'] < m or not t0 <= p['time'] <= t1: continue
        if 'minlongitude' in q:
            a, b = g('minlongitude'), g('maxlongitude')
            if not any(a <= x+o <= b for o in (-360, 0, 360)) or not g('minlatitude') <= y <= g('maxlatitude'): continue
        if 'maxradiuskm' in q:
            la, lo = g('latitude'), g('longitude'); h = sin(R(y-la)/2)**2+cos(R(la))*cos(R(y))*sin(R(x-lo)/2)**2
            if 12742*asin(min(1, sqrt(h))) > g('maxradiuskm'): continue
        r.append(f)
    return sorted(r, key=lambda f: -f['properties']['time'])
H = {'Access-Control-Allow-Origin': '*'}; log = []
def router(now):
    async def go(route):
        u = up.urlparse(route.request.url); q = up.parse_qs(u.query); log.append(route.request.url)
        if 'usgs' in u.netloc:
            if 'summary' in u.path:
                n = now.timestamp()*1000; d = {'all_hour': 36e5, 'all_day': 864e5, 'all_week': 7*864e5}[u.path.split('/')[-1].split('.')[0]]
                return await route.fulfill(json={'features': [f for f in allf if n-d <= f['properties']['time'] <= n]}, headers=H)
            if u.path.endswith('count'): return await route.fulfill(json={'count': len(sel(q)), 'maxAllowed': 20000}, headers=H)
            return await route.fulfill(json={'features': sel(q)}, headers=H)
        if 'seismicportal' in u.netloc:  # aynı gerçek olaylar EMSC alan adlarıyla (eşleme sınaması)
            P = lambda s: dt.datetime.fromisoformat(s).replace(tzinfo=U).timestamp()*1000
            fs = [f for f in allf if P(q['start'][0]) <= f['properties']['time'] <= P(q['end'][0]) and (f['properties']['mag'] or 0) >= 4]
            return await route.fulfill(json={'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'id': 'E'+f['id'], 'geometry': f['geometry'], 'properties': {'unid': 'E'+f['id'], 'time': dt.datetime.fromtimestamp(f['properties']['time']/1000+1.4, U).isoformat().replace('+00:00', 'Z'), 'lastupdate': '2018-02-07T00:00:00Z', 'lat': f['geometry']['coordinates'][1]+.03, 'lon': f['geometry']['coordinates'][0], 'depth': f['geometry']['coordinates'][2], 'mag': f['properties']['mag'], 'magtype': 'mb', 'evtype': 'ke', 'auth': 'EMSC', 'flynn_region': 'X'}} for f in fs]}, headers=H)
        if 'unr.edu' in u.netloc:  # biçim sınaması: iki satır, README sütun düzeni
            L = [f'T{i:03d} MIDAS5 1999.0 2026.9 27.9 8472 8023 13434 {e/1000:.6f} {n/1000:.6f} 0.0016 0.0002 0.0002 0.0006 0 0 0 0 0 0 0 0 0 2 {la} {lo} 100' for i, (la, lo, e, n) in enumerate([(39.9, 32.8, 2, -11), (41.0, -331.0, 24, 12), (36.9, 30.7, 8, -9), (36, 138, -20, 5), (35, 133, 25, -8), (37, -120, -35, 30)])]
            return await route.fulfill(body='\n'.join(L), headers=H)
        if 'ngdc.noaa.gov' in u.netloc:  # gerçek NOAA satırları, API sayfalama biçiminde
            if DOWN: return await route.abort()
            pg = int(q['page'][0]); it = NOAA[(pg-1)*80:pg*80]; return await route.fulfill(json={'items': it, 'page': pg, 'totalPages': 2, 'itemsPerPage': 80, 'totalItems': len(NOAA)}, headers=H)
        if u.path.endswith('GEM-GHEC-v1.txt'): return await route.fulfill(body=open(ROOT+'/tests/data/ghec_kaf.txt').read(), headers=H)
        if 'emidius' in u.netloc: return await route.fulfill(body='#EventID|Time|Latitude|Longitude|Depth/km|Author|Catalog|Contributor|ContributorID|MagType|Magnitude|MagAuthor|EventLocationName\n15090910_0000|1509-09-10T00:00:00|41.022|28.786||AHEAD|EPICA|||Mw|7.14||Istanbul\n17190525_0000|1719-05-25T00:00:00|40.733|29.777||AHEAD|EPICA|||Mw|6.75||Izmit\n', headers=H)
        return await route.abort()
    return go
NOAA = []; DOWN = []
for i, l in enumerate(x for x in open(ROOT+'/tests/data/noaa_kaf.txt') if x[0] != '#'):
    c = l.rstrip('\n').split('|'); d = {'id': i+1, 'year': int(c[0]), 'latitude': float(c[3]), 'longitude': float(c[4]), 'locationName': 'TURKEY: '+c[7] if c[7] != 'TURKEY' else 'TURKEY', 'publish': True}
    for k, v, f in (('month', c[1], int), ('day', c[2], int), ('eqMagnitude', c[5], float), ('intensity', c[6], int)):
        if v: d[k] = f(v)
    NOAA.append(d)
async def history(b, out):
    now = dt.datetime(2026, 12, 26, 14, tzinfo=U); p = await ctx(b, now, 390, 844); n = [0]
    async def shot(x): n[0] += 1; await p.wait_for_timeout(700); await p.screenshot(path=f'{out}/h{n[0]:02d}_{x}.png')
    await p.evaluate("GEIApp.fault(GEI.faults.find(f=>f.id==='ME_TRCS001'),true)"); await p.wait_for_timeout(900); await p.evaluate("document.querySelector('#sbody').scrollTop=9999"); await shot('fay_dugme')
    await p.click('[data-hsys=kaf]'); await p.wait_for_selector('#hu', timeout=60000); await shot('grafik'); print('KAF:', (await p.inner_text('#sbody'))[:420].replace('\n', ' / '))
    for i in range(1, 6): await p.evaluate(f"document.querySelector('#sbody').scrollTop={i*560}"); await shot(f'grafik{i}')
    await p.evaluate("document.querySelector('#sbody').scrollTop=0"); await p.click('[data-hf="1000"]'); await p.click('[data-hm="7"]'); await shot('m7_1000'); print('M7:', (await p.inner_text('#sbody'))[:230].replace('\n', ' / '))
    await p.evaluate("[...document.querySelectorAll('#sbody svg [data-q]')].find(g=>/1509/.test(g.getAttribute('aria-label'))).dispatchEvent(new MouseEvent('click',{bubbles:true}))"); await shot('d1509'); print('1509:', (await p.inner_text('#sheet'))[:560].replace('\n', ' / '))
    await p.click('[data-hback]'); await p.wait_for_selector('#hu'); await p.evaluate("document.querySelector('[data-hmap]').click()"); await p.wait_for_timeout(1500); print('harita:', await p.inner_text('#count'), '|', await p.inner_text('#sub')); await shot('harita'); await p.click('#play'); await p.wait_for_timeout(5000); print('oynat:', await p.inner_text('#count')); await shot('harita_oynat'); await p.click('#play'); await p.click('#reset')
    await p.click('[data-t=list]'); await shot('liste')
    await p.click('[data-t=ai]')
    for q in ['Marmara’da kaç yılda bir M7 oluyor?', 'Kuzey Anadolu Fayında en eski deprem hangisi?', 'Türkiye’de 30 günde M6 olasılığı nedir?']: print(q, await p.evaluate('q=>JSON.stringify([GEIAssistant.parse(q).i,GEIAssistant.parse(q).region.tr])', q))
    await p.fill('#askt', 'Marmara’da kaç yılda bir M7 oluyor?'); await p.click('#askf button'); await p.wait_for_timeout(60); await p.wait_for_selector('#prg', state='detached', timeout=60000); print('Y:', (await p.locator('.msg').last.inner_text())[:500].replace('\n', ' / ')); await shot('asistan'); await p.close()
    DOWN.append(1); p = await ctx(b, now, 360, 640); await p.evaluate("GEIHistory.open(GEI.systems[0])"); await p.wait_for_selector('#hu', timeout=60000); print('NOAA kapalı:', [x for x in (await p.inner_text('#sbody')).split('\n') if 'laşılamadı' in x]); await shot('kaynak_eksik'); await p.close(); DOWN.clear()
async def ctx(b, now, w, h, mobile=True):
    c = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=mobile, has_touch=mobile, locale='tr-TR', timezone_id='Europe/Istanbul'); p = await c.new_page()
    p.on('pageerror', lambda e: print('SAYFA HATASI', e)); p.on('console', lambda m: print('KONSOL', m.type, m.text[:300]) if m.type in ('error', 'warning') and 'ERR_' not in m.text and 'WebSocket' not in m.text and 'GPU stall' not in m.text else None)
    await c.route(re.compile('^https:'), router(now)); await p.clock.install(time=now); await p.goto('file://'+ROOT+'/web/index.html'); await p.wait_for_timeout(200); await p.clock.resume(); await p.wait_for_timeout(3500); return p
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        await history(b, out)
        if '--tarih' in sys.argv: return await b.close()
        now = dt.datetime(2018, 2, 7, 1, 40, tzinfo=U); p = await ctx(b, now, 390, 844); n = [0]
        async def shot(name): n[0] += 1; await p.wait_for_timeout(900); await p.screenshot(path=f'{out}/{n[0]:02d}_{name}.png')
        print('sayaç', await p.inner_text('#count'), '|', await p.inner_text('#sub')); await shot('acilis')
        await p.click('[data-t=list]'); await shot('liste')
        await p.click('#sbody [data-q]'); await p.wait_for_timeout(1500); await shot('deprem'); print('çözüm satırı', await p.locator('#sols tr').count()-1)
        await p.click('#sclose'); await p.click('#bLayers'); await p.click('[data-lay=gnss]'); await p.wait_for_timeout(500); await p.click('[data-lay=pvec]'); await shot('katman'); await p.click('#sclose'); await p.evaluate("GEIApp.globe.flyTo(33,39,.42)"); await p.wait_for_timeout(2500); await shot('turkiye')
        await p.evaluate("GEIApp.globe.flyTo(30,40.6,.06)"); await p.wait_for_timeout(2500); await shot('marmara_yakin')
        await p.evaluate("GEIApp.fault(GEI.faults.find(f=>f.id==='ME_TRCS001'),true)"); await p.wait_for_timeout(1500); await shot('fay'); await p.click('#sclose')
        await p.click('#bSources'); await shot('kaynak'); await p.click('#sclose'); await p.close()
        now = dt.datetime(2013, 12, 31, 20, tzinfo=U); p = await ctx(b, now, 390, 844)
        await p.click('[data-w=y1]'); await p.wait_for_timeout(2500); await p.evaluate("GEIApp.globe.flyTo(140,20,2)"); await p.click('#bLayers'); await p.click('[data-lay=heat]'); await p.click('#sclose'); await p.wait_for_timeout(1500); await shot('yil_yogunluk'); await p.click('#bLayers'); await p.click('[data-lay=quakes]'); await p.click('#sclose'); await shot('yogunluk'); await p.click('#bLayers'); await p.click('[data-lay=quakes]'); await p.click('#sclose'); print(await p.inner_text('#count'))
        await p.click('#play'); await p.wait_for_timeout(9000); await shot('oynat'); await p.click('#play'); await p.click('#reset')
        await p.click('[data-t=an]'); await p.select_option('#reg', 'jp'); await p.wait_for_timeout(600); await p.click('#run'); await p.wait_for_selector('#res .ch', timeout=120000); await shot('analiz')
        for i in range(1, 4): await p.evaluate(f"document.querySelector('#sbody').scrollTop={i*560}"); await shot(f'analiz{i}')
        await p.evaluate("document.querySelectorAll('#res details').forEach(d=>d.open=true)"); await p.evaluate("document.querySelector('#res .kv').scrollIntoView()"); await shot('analiz_ayrinti')
        await p.click('[data-t=ai]')
        for q in ['Son 30 günde hangi bölgelerde aktivite arttı?', 'Japonya için M7 olasılığı 1 yıl', 'Kuzey Anadolu Fayı hakkında veriler ne gösteriyor?', 'Yarın İstanbul’da deprem olacak mı?', 'Artçı olasılığı nerede yüksek?', 'Uydu verisi ne diyor?', 'Nerede daha fazla veri gerekli?', 'Dünyada en aktif bölgeler hangileri?', 'bana şiir yaz', 'Şili en büyük depremler']:
            await p.fill('#askt', q); await p.click('#askf button'); await p.wait_for_timeout(60); await p.wait_for_selector('#prg', state='detached', timeout=120000); t = await p.locator('.msg').last.inner_text(); print('\nS:', q, '\nY:', t[:420].replace('\n', ' / ')); await shot('asistan')
        await p.close(); p = await ctx(b, now, 1180, 800, False); await p.click('[data-w="all"]'); await p.wait_for_timeout(3000); await p.click('[data-t=list]'); await shot('tablet'); print(await p.inner_text('#count')); await p.close()
        p = await ctx(b, now, 360, 640); await p.click('[data-t=an]'); await shot('kucuk'); await p.click('#sclose'); await p.locator('[data-w=cus]').scroll_into_view_if_needed(); await p.click('[data-w=cus]'); await shot('tarih'); await p.click('[data-pre^="2004"]'); await p.wait_for_timeout(2500); await shot('sumatra'); print('Sumatra 2004-05:', await p.inner_text('#count')); await p.close()
        # çevrimdışı
        c = await b.new_context(viewport={'width': 390, 'height': 844}, locale='tr-TR'); await c.route(re.compile('^https:'), lambda r: r.abort()); p = await c.new_page(); await p.goto('file://'+ROOT+'/web/index.html'); await p.wait_for_timeout(2500); print('çevrimdışı:', await p.inner_text('#count'), '|', await p.inner_text('#sub')); await shot('cevrimdisi'); await b.close()
    print('\nistek örnekleri:'); [print(' ', x[:200]) for x in list(dict.fromkeys(log))[:14]]
asyncio.run(main())
