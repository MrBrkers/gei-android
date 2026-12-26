"""Bağlantı önizleme görseli (site/og.png, 1200x630). Gerçek kayıt: USGS Şubat 2018 haftası. Kullanım: make_og.py <usgs_23k.csv>"""
import sys, os, asyncio, base64
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.argv = [sys.argv[0], sys.argv[1], '/tmp']; S = {'__file__': ROOT+'/tests/shots.py'}; exec(compile(open(ROOT+'/tests/shots.py').read().rsplit('asyncio.run', 1)[0], 'shots', 'exec'), S)
b64 = lambda p: base64.b64encode(open(p, 'rb').read()).decode()
async def main():
    async with S['async_playwright']() as pw:
        b = await pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        p = await S['page'](b, S['W18'], 700, 700, 1.5); await p.click('[data-w=d7]'); await p.evaluate("GEIApp.lay.faults=true;GEIApp.globe.flyTo(150,14,1.25)"); await p.wait_for_timeout(4000)
        await p.add_style_tag(content='#top,#key,#strip,#nav,#toast,#sheet{visibility:hidden!important}'); await p.wait_for_timeout(300); await p.screenshot(path='/tmp/og_globe.png')
        q = await b.new_page(viewport={'width': 1200, 'height': 630}); F = ''.join(f'@font-face{{font-family:F;font-weight:{w};src:url(data:font/woff;base64,{b64(ROOT+"/web/fonts/FiraSans-"+n+".woff")})}}' for w, n in ((400, 'Regular'), (600, 'SemiBold')))
        await q.set_content(f'''<style>{F}body{{margin:0;width:1200px;height:630px;overflow:hidden;background:#0a161d;color:#ece6d8;font-family:F;position:relative}}img{{position:absolute;right:-60px;top:-35px;width:700px;height:700px;-webkit-mask:radial-gradient(closest-side,#000 88%,transparent)}}div{{position:absolute;left:64px;top:148px;width:520px}}h1{{font:600 68px/1.05 F;margin:0 0 22px;letter-spacing:-.015em}}p{{font:400 29px/1.35 F;margin:0 0 14px}}small{{position:absolute;left:64px;bottom:40px;font:400 19px F;color:#9fb0b4}}</style>
        <img src="data:image/png;base64,{b64('/tmp/og_globe.png')}"><div><h1>Global Earthquake Intelligence</h1><p>Earthquakes, active faults and 4,000 years of history on a 3D globe.</p></div><small>Shown: one week of USGS records, February 2018</small>'''); await q.wait_for_timeout(400); await q.screenshot(path=ROOT+'/site/og.png'); await b.close()
asyncio.run(main())
