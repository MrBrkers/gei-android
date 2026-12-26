"""Paylaşım kartları (1080x1350). Kullanım: make_cards.py <ekran_klasoru> <cikti>"""
import sys, asyncio, base64, os
from playwright.async_api import async_playwright
S, O = sys.argv[1:3]; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); b64 = lambda p: base64.b64encode(open(p, 'rb').read()).decode()
C = [('1_globe_live', 'Live earthquakes on a 3D globe', 'Shown: one week of USGS records, February 2018', 'top'), ('2_timeline', 'Every fault gets a timeline', 'Historical catalogues reach back to 2150 BC', 'top'), ('3_recurrence', 'How often does it break?', 'Return periods with their uncertainty, not predictions', 'top'), ('4_time_machine', 'Replay any period since 1900', 'Sumatra, December 2004 to April 2005', 'top'), ('5_assistant', 'Ask in plain language', 'Answers are computed from data, with source and method', 'top')]
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(); p = await b.new_page(viewport={'width': 1080, 'height': 1350})
        for f, h, t, _ in C:
            await p.set_content(f'''<style>@font-face{{font-family:F;font-weight:600;src:url(data:font/woff;base64,{b64(ROOT+"/web/fonts/FiraSans-SemiBold.woff")})}}@font-face{{font-family:F;font-weight:400;src:url(data:font/woff;base64,{b64(ROOT+"/web/fonts/FiraSans-Regular.woff")})}}
            body{{margin:0;width:1080px;height:1350px;overflow:hidden;background:#1d3a47;color:#ece6d8;font-family:F}}h1{{font:600 64px/1.08 F;letter-spacing:-.015em;margin:58px 72px 10px}}p{{font:400 31px/1.3 F;color:#b9c7c9;margin:0 72px}}
            .ph{{position:absolute;left:50%;top:262px;width:740px;margin-left:-382px;border:12px solid #071016;border-radius:58px;overflow:hidden;background:#071016}}img{{display:block;width:100%}}</style><h1>{h}</h1><p>{t}</p><div class="ph"><img src="data:image/png;base64,{b64(f"{S}/{f}.png")}"></div>'''); await p.wait_for_timeout(300); await p.screenshot(path=f'{O}/GEI-{f[0]}-{f[2:].replace("_", "-")}.png')
        await b.close()
asyncio.run(main())
