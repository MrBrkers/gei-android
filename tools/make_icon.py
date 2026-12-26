#!/usr/bin/env python3
"""Uygulama simgesi: küre üstünde sismograf izi. Çıktı: mipmap-xxxhdpi/ic_launcher.png ve ic_fg.png"""
import sys, math
from PIL import Image, ImageDraw
out = sys.argv[1]; S = 4
def art(n, r, bg):
    N = n*S; im = Image.new('RGBA', (N, N), bg); d = ImageDraw.Draw(im); c = N/2; R = r*S; w = lambda k: max(1, round(R*k))
    d.ellipse([c-R, c-R, c+R, c+R], fill='#1b3a47')
    for k in (.38, .78): d.ellipse([c-R*k, c-R, c+R*k, c+R], outline='#3a6473', width=w(.03))
    for y in (-.5, 0, .5):
        x = R*math.sqrt(1-y*y); d.line([c-x, c+y*R, c+x, c+y*R], fill='#3a6473', width=w(.03))
    P = [(-1.18, 0), (-.62, 0), (-.48, -.2), (-.32, .34), (-.12, -.82), (.1, .74), (.28, -.4), (.42, .16), (.54, 0), (1.18, 0)]
    q = [(c+x*R, c+y*R) for x, y in P]; d.line(q, fill='#13252f', width=w(.27), joint='curve'); d.line(q, fill='#f7a83b', width=w(.125), joint='curve')
    for x, y in (q[0], q[-1]): e = w(.06); d.ellipse([x-e, y-e, x+e, y+e], fill='#f7a83b')
    return im.resize((n, n), Image.LANCZOS)
art(432, 98, (0, 0, 0, 0)).save(f'{out}/ic_fg.png')
f = art(192, 62, '#10232d'); m = Image.new('L', (768, 768), 0); ImageDraw.Draw(m).rounded_rectangle([16, 16, 752, 752], 170, fill=255); f.putalpha(m.resize((192, 192), Image.LANCZOS)); f.save(f'{out}/ic_launcher.png')

if len(sys.argv) > 2:   # web sürümü simgeleri
    w = sys.argv[2]; f.save(f'{w}/icon-192.png'); art(512, 150, '#10232d').save(f'{w}/icon-maskable.png'); art(180, 58, '#10232d').convert('RGB').save(f'{w}/icon-touch.png')
    g = art(512, 165, '#10232d'); m = Image.new('L', (1024, 1024), 0); ImageDraw.Draw(m).rounded_rectangle([20, 20, 1004, 1004], 226, fill=255); g.putalpha(m.resize((512, 512), Image.LANCZOS)); g.save(f'{w}/icon-512.png')
