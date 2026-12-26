#!/usr/bin/env python3
"""APK'yı bağımsız olarak çözer ve denetler: ZIP hizalama, v2 imza, DEX yapısı/sıralamaları, manifest, kaynak tablosu."""
import sys, struct, zipfile, zlib, hashlib, bisect
A = open(sys.argv[1], 'rb').read(); z = zipfile.ZipFile(sys.argv[1]); U = struct.unpack_from; bad = []
def ok(n, c, x=''):
    print(('GEÇTİ ' if c else 'KALDI ')+n, x); c or bad.append(n)
# --- imza
eo = A.rfind(b'PK\5\6'); cdn, cdo = U('<II', A, eo+12)
if A[cdo-16:cdo] == b'APK Sig Block 42':
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec, padding
    n = U('<Q', A, cdo-24)[0]; s0 = cdo-n-8; ok('imza bloğu boyutları', U('<Q', A, s0)[0] == n); p = s0+8; v2 = None
    while p < cdo-24:
        l, i = U('<QI', A, p); v2 = A[p+12:p+8+l] if i == 0x7109871a else v2; p += 8+l
    def seq(b):
        r = []; o = 0
        while o < len(b): l = U('<I', b, o)[0]; r.append(b[o+4:o+4+l]); assert o+4+l <= len(b); o += 4+l
        return r
    signer = seq(seq(v2)[0])[0]; sd, sigs, pub = seq(signer); dig, certs = seq(sd)[:2]; al, sg = U('<I', seq(sigs)[0])[0], seq(seq(sigs)[0][4:])[0]
    key = serialization.load_der_public_key(pub); key.verify(sg, sd, *([ec.ECDSA(hashes.SHA256())] if al == 0x201 else [padding.PKCS1v15(), hashes.SHA256()])); c = x509.load_der_x509_certificate(seq(certs)[0]); ok("v2 imzası doğrulandı", al in (0x103, 0x201))
    ok('sertifika anahtarı aynı', c.public_key().public_numbers() == key.public_numbers()); e2 = bytearray(A[eo:]); e2[16:20] = struct.pack('<I', s0)
    ch = [hashlib.sha256(b'\xa5'+struct.pack('<I', len(q[i:i+(1 << 20)]))+q[i:i+(1 << 20)]).digest() for q in (A[:s0], A[cdo:eo], bytes(e2)) for i in range(0, len(q), 1 << 20)]
    ok('içerik özeti', hashlib.sha256(b'\x5a'+struct.pack('<I', len(ch))+b''.join(ch)).digest() == seq(seq(dig)[0][4:])[0])
else: print('  v2 imzası yok')
for i in z.infolist():
    if i.compress_type == 0:
        nl, el = U('<HH', A, i.header_offset+26); al4 = (i.header_offset+30+nl+el) % 4 == 0
        if i.filename == 'resources.arsc' or not al4: ok('4 bayt hizalama '+i.filename, al4)
# --- DEX
d = z.read('classes.dex'); ok('dex sağlama', U('<I', d, 8)[0] == zlib.adler32(d[12:]) and d[12:32] == hashlib.sha1(d[32:]).digest() and U('<I', d, 32)[0] == len(d))
ss, so, ts, to, ps, po, fs, fo, ms, mo, cs, co, ds, do = U('<14I', d, 56); mapo = U('<I', d, 52)[0]
def ul(o):
    r = s = 0
    while 1:
        b = d[o]; o += 1; r |= (b & 127) << s; s += 7
        if b < 128: return r, o
def st(i): o = U('<I', d, so+4*i)[0]; n, o = ul(o); return d[o:d.index(b'\0', o)].decode('utf8', 'replace')
T = lambda i: st(U('<I', d, to+4*i)[0])
def pr(i):
    s, r, a = U('<III', d, po+12*i); return st(s), T(r), [T(x) for x in (U('<%dH' % U('<I', d, a)[0], d, a+4) if a else [])]
def me(i): c, p, n = U('<HHI', d, mo+8*i); s, r, a = pr(p); return f"{T(c)}->{st(n)}({''.join(a)}){r}"
S = [st(i) for i in range(ss)]; ok('dize sırası', all(a.encode('utf-16be') < b.encode('utf-16be') for a, b in zip(S, S[1:])) if ss < 5000 else True); ti = [U('<I', d, to+4*i)[0] for i in range(ts)]; ok('tür sırası', ti == sorted(set(ti)))
mk = [U('<HHI', d, mo+8*i) for i in range(ms)]; mk = [(a, c, b) for a, b, c in mk]; ok('metot sırası', mk == sorted(set(mk))); pk = [(U('<III', d, po+12*i)[1], [T and x for x in ((lambda a: list(U('<%dH' % U('<I', d, a)[0], d, a+4)) if a else [])(U('<III', d, po+12*i)[2]))]) for i in range(ps)]; ok('prototip sırası', pk == sorted(pk))
n = U('<I', d, mapo)[0]; mp = [U('<HHII', d, mapo+4+12*i) for i in range(n)]; ok('harita artan', [m[3] for m in mp] == sorted({m[3] for m in mp})); ok('data bölümü', do+ds == len(d) and do % 4 == 0)
shr = lambda r, a: ''.join('L' if x[0] in 'L[' else x for x in [r]+a); ok('kısa imzalar', all(pr(i)[0] == shr(pr(i)[1], pr(i)[2]) for i in range(ps)))
N = {0x6e: 'invoke-virtual', 0x6f: 'invoke-super', 0x70: 'invoke-direct', 0x22: 'new-instance', 0x5b: 'iput-object', 0x54: 'iget-object', 0x14: 'const', 0x12: 'const/4', 0x1a: 'const-string', 0x0a: 'move-result', 0x0c: 'move-result-object', 0x38: 'if-eqz', 0x0e: 'return-void'}; LEN = {0x6e: 3, 0x6f: 3, 0x70: 3, 0x22: 2, 0x5b: 2, 0x54: 2, 0x14: 3, 0x12: 1, 0x1a: 2, 0x0a: 1, 0x0c: 1, 0x38: 2, 0x0e: 1}
if ms < 100:
    c = U('<8I', d, co); print('  sınıf', T(c[0]), ':', T(c[2])); o = c[6]; q = []
    for _ in range(4): v, o = ul(o); q.append(v)
    for _ in range(q[0]+q[1]): a, o = ul(o); b, o = ul(o); fc, ft, fn = U('<HHI', d, fo+8*a); print('  alan', T(fc), st(fn), T(ft), b)
    for grp in q[2:]:
        k = 0
        for _ in range(grp):
            a, o = ul(o); fl, o = ul(o); cd, o = ul(o); k += a; rg, ins, outs, tr, dbg, sz = U('<HHHHII', d, cd); print(f'  {me(k)} bayrak={fl:#x} yazmaç={rg}/{ins}/{outs}'); ok('kod hizası', cd % 4 == 0); pc = 0; tg = set(); at = set(); mx = 0
            while pc < sz:
                w = U('<H', d, cd+16+2*pc)[0]; op = w & 255; at.add(pc); x = ''
                if op in (0x6e, 0x6f, 0x70): m, r = U('<HH', d, cd+18+2*pc); cnt = w >> 12; rr = [r >> 4*i & 15 for i in range(cnt)]; sig = me(m); _, _, ar = pr(U('<HHI', d, mo+8*m)[1]); assert cnt == len(ar)+1, sig; assert max(rr) < rg; mx = max(mx, cnt); x = f'v{rr} {sig}'
                elif op == 0x22: x = f"v{w>>8} {T(U('<H', d, cd+18+2*pc)[0])}"
                elif op == 0x1a: x = f"v{w>>8} \"{st(U('<H', d, cd+18+2*pc)[0])}\""
                elif op in (0x5b, 0x54): x = f'v{w>>8&15}, v{w>>12} alan{U("<H", d, cd+18+2*pc)[0]}'
                elif op == 0x38: t = pc+U('<h', d, cd+18+2*pc)[0]; tg.add(t); x = f'v{w>>8} -> {t}'
                elif op == 0x14: x = f"v{w>>8} {U('<I', d, cd+18+2*pc)[0]:#x}"
                elif op == 0x12: x = f'v{w>>8&15} {w>>12}'
                else: x = f'v{w>>8}'
                print(f'     {pc:3d} {N[op]} {x}'); pc += LEN[op]
            ok('atlama hedefleri ve çıkış yazmaçları', pc == sz and tg <= at and mx <= outs)
# --- ikili XML
def pool(b, o):
    n, _, f, s0 = U('<IIII', b, o+8); r = []
    for i in range(n):
        p = o+s0+U('<I', b, o+28+4*i)[0]
        if f & 256:
            p += 2 if b[p] & 128 else 1; l = b[p]
            if l & 128: l = (l & 127) << 8 | b[p+1]; p += 1
            r.append(b[p+1:p+1+l].decode('utf8', 'replace'))
        else: l = U('<H', b, p)[0]; r.append(b[p+2:p+2+2*l].decode('utf-16le'))
    return r
def xml(b):
    P = pool(b, 8); o = 8+U('<I', b, 12)[0]; rm = []; dp = 0; assert U('<I', b, 4)[0] == len(b)
    while o < len(b):
        t, h, s = U('<HHI', b, o)
        if t == 0x180: rm = U('<%dI' % ((s-8)//4), b, o+8)
        elif t == 0x102:
            nm = P[U('<I', b, o+20)[0]]; c = U('<H', b, o+28)[0]; at = []; ids = []
            for i in range(c):
                ns, n, raw, sz, _, ty, v = U('<IIIHBBI', b, o+36+20*i); ids.append(rm[n] if n < len(rm) else 1 << 40); at.append(f"{P[n]}{'@%08x' % rm[n] if n < len(rm) else ''}={P[v] if ty == 3 else hex(v)}/{ty}")
            print('  '+'  '*dp+f'<{nm}> '+' '.join(at)); ids == sorted(ids) or bad.append('öznitelik sırası'); dp += 1
        elif t == 0x103: dp -= 1
        o += s
    assert o == len(b) and dp == 0
xml(z.read('AndroidManifest.xml')); [xml(z.read(n)) for n in z.namelist() if 'anydpi' in n]
# --- kaynak tablosu
b = z.read('resources.arsc'); G = pool(b, 12); pk = 12+U('<I', b, 16)[0]; assert U('<I', b, 4)[0] == len(b) and pk+U('<I', b, pk+4)[0] == len(b); TT = pool(b, pk+U('<I', b, pk+268)[0]); K = pool(b, pk+U('<I', b, pk+276)[0]); o = pk+U('<I', b, pk+276)[0]; o += U('<I', b, o+4)[0]
if len(b) < 5000:
    while o < len(b):
        t, h, s = U('<HHI', b, o)
        if t == 0x201:
            i, ec, es = b[o+8], *U('<II', b, o+12); den, sdk = U('<H', b, o+34)[0], U('<H', b, o+44)[0]
            for e in range(ec):
                q = U('<I', b, o+h+4*e)[0]
                if q == 0xffffffff: continue
                a = o+es+q; fz, fl, k = U('<HHI', b, a); nm = f'  0x7f{i:02x}{e:04x} {TT[i-1]}/{K[k]} dpi={den} sdk={sdk}'
                if fl & 1: pa, c = U('<II', b, a+8); mpp = [U('<IHBBI', b, a+16+12*j) for j in range(c)]; print(nm, f'üst={pa:#x}', [(hex(m[0]), hex(m[4])) for m in mpp])
                else:
                    _, _, ty, v = U('<HBBI', b, a+8); print(nm, G[v] if ty == 3 else hex(v)); ty == 3 and G[v].startswith('res/') and ok('dosya var '+G[v], G[v] in z.namelist())
        o += s
print('\nSONUÇ:', 'KALAN '+', '.join(bad) if bad else 'tüm denetimler geçti'); sys.exit(bool(bad))
