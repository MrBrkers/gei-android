"""Web sürümü denetimi (dist/site, http üzerinden): düzen, kaynak notları, kopya kataloglar, çevrimdışı açılış. Gerçek kayıtlarla.
Kullanım: web_test.py <usgs_23k.csv> <cikti>"""
import sys, os, json, asyncio, threading, functools, http.server, importlib.util, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sp = importlib.util.spec_from_file_location('shots', ROOT+'/tests/shots.py'); src = open(ROOT+'/tests/shots.py').read().rsplit('asyncio.run', 1)[0]; S = {'__file__': ROOT+'/tests/shots.py'}; exec(compile(src, 'shots', 'exec'), S)
from playwright.async_api import async_playwright
SITE, out = ROOT+'/dist/site', sys.argv[2]; os.makedirs(SITE+'/mirror', exist_ok=True)
json.dump({'items': S['NOAA']}, open(SITE+'/mirror/noaa.json', 'w')); open(SITE+'/mirror/ghec.txt', 'w').write(open(S['T']+'ghec_kaf.txt').read()); json.dump({k: {'file': f, 'at': '2026-12-21T03:17:00Z'} for k, f in (('noaa', 'noaa.json'), ('ghec', 'ghec.txt'))}, open(SITE+'/mirror/meta.json', 'w'))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), functools.partial(Q, directory=SITE)); threading.Thread(target=srv.serve_forever, daemon=True).start()
bad = []
async def pg(b, now, w, h, mob, s=1):
    c = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=s, is_mobile=mob, has_touch=mob, locale='en-GB'); p = await c.new_page(); p.on('pageerror', lambda e: bad.append(str(e))); p.on('console', lambda m: bad.append(m.text) if m.type == 'error' and 'net::ERR_FAILED' not in m.text and 'websocket' not in m.text.lower() else None)
    await c.route(re.compile('^https:'), S['rt'](now)); await p.clock.install(time=now); await p.goto('http://localhost:8765/'); await p.clock.resume(); await p.wait_for_timeout(2500); return c, p
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        c, p = await pg(b, S['NOW'], 1366, 768, False); await p.evaluate("GEIApp.goCus('1999-08-10','1999-12-30',5.5)"); await p.wait_for_timeout(1500); await p.screenshot(path=out+'/web_desktop.png')
        await p.evaluate("GEIHistory.open(GEI.systems[0])"); await p.wait_for_selector('#hu'); await p.wait_for_timeout(1500); await p.screenshot(path=out+'/web_desktop_hist.png'); await p.click('#bSources'); await p.wait_for_timeout(500); t = await p.inner_text('#sbody'); print(t[:1900]); assert 'Copy hosted with this site, taken on 21 Dec 2026' in t
        z = await p.evaluate("GEIApp.globe.z||null"); await p.click('#sclose'); await p.mouse.move(600, 400); await p.mouse.wheel(0, -600); await p.wait_for_timeout(500)
        print('sw', await p.evaluate("navigator.serviceWorker.ready.then(r=>!!r.active)")); await p.reload(); await p.wait_for_timeout(1500); srv.shutdown(); srv.server_close(); await p.reload(); await p.wait_for_timeout(2000); print('çevrimdışı:', await p.inner_text('#count')); await c.close()
        await b.close(); print('HATALAR', bad)
        srv2 = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), functools.partial(Q, directory=SITE)); threading.Thread(target=srv2.serve_forever, daemon=True).start()
        b = await pw.chromium.launch(args=['--disable-gpu', '--disable-3d-apis']); c, p = await pg(b, S['W18'], 390, 844, True); assert 'hardware acceleration' in await p.inner_text('#map')
        await p.click('[data-t=list]'); await p.wait_for_selector('#sbody [data-q]'); assert '-0 km' not in await p.inner_text('#sbody'); await p.click('#sbody [data-q]'); await p.wait_for_selector('#sols'); assert not await p.query_selector('[data-isc]'); print('3B olmadan ayrıntı açıldı')
        await p.evaluate("GEIApp.fault(GEI.faults.find(f=>f.id==='ME_TRCS001'))"); await p.wait_for_timeout(300); print((await p.inner_text('#stitle'))); await p.evaluate("GEIHistory.open(GEI.systems[0])"); await p.wait_for_selector('#hu'); await p.click('#bLayers'); await p.wait_for_timeout(200)
        await b.close(); print('HATALAR (3B yok)', bad); srv2.shutdown(); assert not bad
asyncio.run(main())
