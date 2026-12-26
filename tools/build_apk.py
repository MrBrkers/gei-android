#!/usr/bin/env python3
"""Android SDK olmadan imzalı APK üretir (yalnız Python + cryptography).
MainActivity.java ile AYNI davranan küçük bir DEX, ikili manifest, kaynak tablosu ve APK Signature Scheme v2 yazar.
Java kodunu değiştirirsen buradaki dex() işlevini de güncelle ya da GitHub Actions derlemesini kullan.
Kullanım: python3 tools/build_apk.py [cikti.apk]"""
import struct, zlib, hashlib, json, os, sys
from cryptography.hazmat.primitives.serialization import pkcs12, Encoding, PublicFormat
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec, padding
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); RES = ROOT+'/android/app/src/main/res'
OUT = sys.argv[1] if len(sys.argv) > 1 else ROOT+'/dist/GEI-Earthquake.apk'
VER = json.load(open(ROOT+'/version.json')); PKG = 'app.gei.earthquake'; P = struct.pack

# ---------------------------------------------------------------- DEX
def uleb(n):
    b = b''
    while True:
        c = n & 127; n >>= 7
        if n: b += bytes([c | 128])
        else: return b+bytes([c])
def dex():
    ACT, CTX, BUN, WV, WS, ME, VIEW, STR, V, Z, I = 'Landroid/app/Activity;', 'Landroid/content/Context;', 'Landroid/os/Bundle;', 'Landroid/webkit/WebView;', 'Landroid/webkit/WebSettings;', 'Lapp/gei/earthquake/MainActivity;', 'Landroid/view/View;', 'Ljava/lang/String;', 'V', 'Z', 'I'
    M = {  # ad: (sınıf, metot, dönüş, parametreler)
        'a.init': (ACT, '<init>', V, ()), 'a.onCreate': (ACT, 'onCreate', V, (BUN,)), 'a.back': (ACT, 'onBackPressed', V, ()),
        'm.init': (ME, '<init>', V, ()), 'm.onCreate': (ME, 'onCreate', V, (BUN,)), 'm.back': (ME, 'onBackPressed', V, ()), 'm.setContent': (ME, 'setContentView', V, (VIEW,)),
        'w.init': (WV, '<init>', V, (CTX,)), 'w.bg': (WV, 'setBackgroundColor', V, (I,)), 'w.settings': (WV, 'getSettings', WS, ()), 'w.load': (WV, 'loadUrl', V, (STR,)), 'w.canBack': (WV, 'canGoBack', Z, ()), 'w.goBack': (WV, 'goBack', V, ()),
        's.js': (WS, 'setJavaScriptEnabled', V, (Z,)), 's.dom': (WS, 'setDomStorageEnabled', V, (Z,)), 's.uni': (WS, 'setAllowUniversalAccessFromFileURLs', V, (Z,))}
    F = (ME, WV, 'w'); URL = 'file:///android_asset/index.html'; SRC = 'MainActivity.java'
    sh = lambda r, a: ''.join(('L' if len(x) > 1 else x) for x in (r,)+a)
    S = sorted({URL, SRC, F[2]} | {x for c, n, r, a in M.values() for x in (c, n, r, sh(r, a))+a} | {STR}, key=lambda s: s.encode('utf-16be')); si = {s: i for i, s in enumerate(S)}
    T = sorted({x for c, n, r, a in M.values() for x in (c, r)+a} | {STR}, key=lambda t: si[t]); ti = {t: i for i, t in enumerate(T)}
    PR = sorted({(r, a) for _, _, r, a in M.values()}, key=lambda p: (ti[p[0]], [ti[x] for x in p[1]])); pi = {p: i for i, p in enumerate(PR)}
    ML = sorted(M.values(), key=lambda m: (ti[m[0]], si[m[1]], pi[(m[2], m[3])])); mi = {k: ML.index(v) for k, v in M.items()}
    inv = lambda op, k, *r: P('<HHH', len(r) << 12 | op, mi[k], sum(x << 4*i for i, x in enumerate(r)))
    VI, SU, DI = 0x6e, 0x6f, 0x70; f21 = lambda op, a, b: P('<HH', a << 8 | op, b); f22 = lambda op, a, b, c: P('<HH', b << 12 | a << 8 | op, c); one = lambda op, a=0: P('<H', a << 8 | op)
    init = (1, 1, 1, inv(DI, 'a.init', 0)+one(0x0e))
    # v0=WebView v1=WebSettings v2=geçici v3=this v4=Bundle
    onc = (5, 2, 2, inv(SU, 'a.onCreate', 3, 4)+f21(0x22, 0, ti[WV])+inv(DI, 'w.init', 0, 3)+f22(0x5b, 0, 3, 0)+P('<HI', 2 << 8 | 0x14, 0xFF0A161D)+inv(VI, 'w.bg', 0, 2)
           + inv(VI, 'w.settings', 0)+one(0x0c, 1)+P('<H', 1 << 12 | 2 << 8 | 0x12)+inv(VI, 's.js', 1, 2)+inv(VI, 's.dom', 1, 2)+inv(VI, 's.uni', 1, 2)+inv(VI, 'm.setContent', 3, 0)+f21(0x1a, 2, si[URL])+inv(VI, 'w.load', 0, 2)+one(0x0e))
    yes = f22(0x54, 0, 1, 0)+inv(VI, 'w.goBack', 0)+one(0x0e)
    back = (2, 1, 1, f22(0x54, 0, 1, 0)+inv(VI, 'w.canBack', 0)+one(0x0a, 0)+f21(0x38, 0, 2+len(yes)//2)+yes+inv(SU, 'a.back', 1)+one(0x0e))
    hs = 0x70; o_s = hs; o_t = o_s+4*len(S); o_p = o_t+4*len(T); o_f = o_p+12*len(PR); o_m = o_f+8; o_c = o_m+8*len(ML); o_d = o_c+32
    D = bytearray(); off = lambda: o_d+len(D)
    def al(n):
        while off() % n: D.append(0)
    mp = [(0, 1, 0), (1, len(S), o_s), (2, len(T), o_t), (3, len(PR), o_p), (4, 1, o_f), (5, len(ML), o_m), (6, 1, o_c)]
    co = []; al(4); mp.append((0x2001, 3, off()))
    for r, i, o, c in (init, onc, back): al(4); co.append(off()); D += P('<HHHHII', r, i, o, 0, 0, len(c)//2)+c
    tl = {}; al(4); lists = [a for a in sorted({p[1] for p in PR if p[1]}, key=lambda a: [ti[x] for x in a])]; mp.append((0x1001, len(lists), off()))
    for a in lists: al(4); tl[a] = off(); D += P('<I', len(a))+b''.join(P('<H', ti[x]) for x in a)
    so = []; mp.append((0x2002, len(S), off()))
    for s in S: so.append(off()); D += uleb(len(s))+s.encode()+b'\0'
    cd = off(); mp.append((0x2000, 1, cd)); vm = sorted([(mi['m.onCreate'], 4, co[1]), (mi['m.back'], 1, co[2])])
    D += uleb(0)+uleb(1)+uleb(1)+uleb(2)+uleb(0)+uleb(2)+uleb(mi['m.init'])+uleb(0x10001)+uleb(co[0]); last = 0
    for k, fl, c in vm: D += uleb(k-last)+uleb(fl)+uleb(c); last = k
    al(4); mo = off(); mp.append((0x1000, 1, mo)); D += P('<I', len(mp))+b''.join(P('<HHII', t, 0, n, o) for t, n, o in mp)
    ids = b''.join(P('<I', x) for x in so)+b''.join(P('<I', si[t]) for t in T)+b''.join(P('<III', si[sh(*p)], ti[p[0]], tl.get(p[1], 0)) for p in PR)+P('<HHI', ti[F[0]], ti[F[1]], si[F[2]])+b''.join(P('<HHI', ti[c], pi[(r, a)], si[n]) for c, n, r, a in ML)+P('<8I', ti[ME], 1, ti[ACT], 0, si[SRC], 0, cd, 0)
    size = o_d+len(D); tail = P('<II', size, hs)+P('<IIIII', 0x12345678, 0, 0, mo, len(S))+P('<13I', o_s, len(T), o_t, len(PR), o_p, 1, o_f, len(ML), o_m, 1, o_c, len(D), o_d)
    body = tail+ids+bytes(D); sig = hashlib.sha1(body).digest(); return b'dex\n035\0'+P('<I', zlib.adler32(sig+body))+sig+body

# ---------------------------------------------------------------- ikili XML ve kaynak tablosu
def pool(L, utf8=False):
    o = []; d = b''
    for s in L:
        o.append(len(d))
        if utf8: b = s.encode(); assert len(b) < 128; d += bytes([len(s), len(b)])+b+b'\0'
        else: d += P('<H', len(s))+s.encode('utf-16le')+b'\0\0'
    d += b'\0'*(-len(d) % 4); st = 28+4*len(L); return P('<HHIIIIII', 1, 28, st+len(d), len(L), 0, 256 if utf8 else 0, st, 0)+b''.join(P('<I', x) for x in o)+d
ANS = 'http://schemas.android.com/apk/res/android'
ATTR = {'theme': 0x01010000, 'label': 0x01010001, 'icon': 0x01010002, 'name': 0x01010003, 'exported': 0x01010010, 'launchMode': 0x0101001d, 'configChanges': 0x0101001f, 'drawable': 0x01010199, 'minSdkVersion': 0x0101020c, 'versionCode': 0x0101021b, 'versionName': 0x0101021c, 'targetSdkVersion': 0x01010270, 'allowBackup': 0x01010280, 'glEsVersion': 0x01010281, 'required': 0x0101028e, 'hardwareAccelerated': 0x010102d3}
ref, num, hx, boo = (lambda v: (1, v)), (lambda v: (0x10, v)), (lambda v: (0x11, v)), (lambda v: (0x12, 0xffffffff if v else 0))
def axml(root):  # düğüm: (etiket, {öznitelik: değer}, [çocuk])
    used = []; st = []
    def walk(n):
        for k, v in n[1].items():
            if k in ATTR and k not in used: used.append(k)
        [walk(c) for c in n[2]]
    walk(root); used.sort(key=ATTR.get); st = used[:]
    def s(x):
        if x not in st: st.append(x)
        return st.index(x)
    s('android'); s(ANS); N = 0xffffffff; body = b''
    def emit(n):
        nonlocal body; at = b''; items = sorted(n[1].items(), key=lambda kv: ATTR.get(kv[0], 1 << 40))
        for k, v in items:
            raw, (t, d) = (s(v), (3, s(v))) if isinstance(v, str) else (N, v); at += P('<IIIHBBI', s(ANS) if k in ATTR else N, st.index(k) if k in ATTR else s(k), raw, 8, 0, t, d)
        tag = s(n[0]); body += P('<HHIII', 0x102, 16, 36+len(at), 1, N)+P('<IIHHHHHH', N, tag, 20, 20, len(items), 0, 0, 0)+at; [emit(c) for c in n[2]]; body += P('<HHIIIII', 0x103, 16, 24, 1, N, N, tag)
    emit(root); ns = lambda t: P('<HHIIIII', t, 16, 24, 1, N, s('android'), s(ANS)); rm = P('<HHI', 0x180, 8, 8+4*len(used))+b''.join(P('<I', ATTR[k]) for k in used); x = pool(st)+rm+ns(0x100)+body+ns(0x101); return P('<HHI', 3, 8, 8+len(x))+x
TYPES = ['mipmap', 'string', 'color', 'style']; rid = lambda t, i: 0x7f000000 | (TYPES.index(t)+1) << 16 | i
ICON, FG, NAME, BG, ABYSS, ACC, THEME = rid('mipmap', 0), rid('mipmap', 1), rid('string', 0), rid('color', 0), rid('color', 1), rid('color', 2), rid('style', 0)
def arsc():
    G = ['res/mipmap-xxxhdpi-v4/ic_launcher.png', 'res/mipmap-anydpi-v26/ic_launcher.xml', 'res/mipmap-xxxhdpi-v4/ic_fg.png', 'GEI Earthquake', 'GEI Deprem']; K = ['ic_launcher', 'ic_fg', 'app_name', 'bg', 'abyss', 'accent', 'AppTheme']
    cfg = lambda den=0, sdk=0, lang=0: P('<IHHHHBBHBBBBHHHHBBH', 64, 0, 0, lang, 0, 0, 0, den, 0, 0, 0, 0, 0, 0, sdk, 0, 0, 0, 0)+b'\0'*32
    val = lambda k, t, d: P('<HHIHBBI', 8, 0, K.index(k), 8, 0, t, d); out = b''
    style = P('<HHIII', 16, 1, K.index('AppTheme'), 0x0103022e, 5)+b''.join(P('<IHBBI', a, 8, 0, 1, v) for a, v in [(0x01010031, ABYSS), (0x01010054, ABYSS), (0x01010435, ACC), (0x01010451, ABYSS), (0x01010452, BG)])
    def typ(name, flags, cfgs):
        nonlocal out; i = TYPES.index(name)+1; out += P('<HHIBBHI', 0x202, 16, 16+4*len(flags), i, 0, 0, len(flags))+b''.join(P('<I', f) for f in flags)
        for c, E in cfgs:
            of = b''; d = b''
            for e in E: of += P('<I', 0xffffffff if e is None else len(d)); d += e or b''
            es = 84+len(of); out += P('<HHIBBHII', 0x201, 84, es+len(d), i, 0, 0, len(E), es)+c+of+d
    typ('mipmap', [0x100 | 0x400, 0x100], [(cfg(640, 4), [val('ic_launcher', 3, 0), val('ic_fg', 3, 2)]), (cfg(0xfffe, 26), [val('ic_launcher', 3, 1), None])])
    typ('string', [4], [(cfg(), [val('app_name', 3, 3)]), (cfg(lang=0x7274), [val('app_name', 3, 4)])]); typ('color', [0]*3, [(cfg(), [val('bg', 0x1d, 0xff10232d), val('abyss', 0x1d, 0xff0a161d), val('accent', 0x1d, 0xfff7a83b)])]); typ('style', [0], [(cfg(), [style])])
    tp, kp = pool(TYPES, True), pool(K, True); pk = P('<HHII', 0x200, 288, 288+len(tp)+len(kp)+len(out), 0x7f)+PKG.encode('utf-16le').ljust(256, b'\0')+P('<IIIII', 288, len(TYPES), 288+len(tp), len(K), 0)+tp+kp+out; g = pool(G, True); return P('<HHII', 2, 12, 12+len(g)+len(pk), 1)+g+pk
def manifest():
    cc = 0x80 | 0x400 | 0x800 | 0x100 | 0x10 | 0x20 | 0x200 | 0x1000 | 0x40000000
    return axml(('manifest', {'versionCode': num(VER['code']), 'versionName': VER['name'], 'package': PKG, 'platformBuildVersionCode': num(34), 'platformBuildVersionName': num(14)}, [
        ('uses-sdk', {'minSdkVersion': num(24), 'targetSdkVersion': num(34)}, []), ('uses-permission', {'name': 'android.permission.INTERNET'}, []), ('uses-feature', {'glEsVersion': hx(0x30000), 'required': boo(1)}, []),
        ('application', {'theme': ref(THEME), 'label': ref(NAME), 'icon': ref(ICON), 'allowBackup': boo(0), 'hardwareAccelerated': boo(1)}, [('activity', {'name': PKG+'.MainActivity', 'exported': boo(1), 'launchMode': num(2), 'configChanges': hx(cc)}, [('intent-filter', {}, [('action', {'name': 'android.intent.action.MAIN'}, []), ('category', {'name': 'android.intent.category.LAUNCHER'}, [])])])])]))

# ---------------------------------------------------------------- ZIP + v2 imza
def build():
    rd = lambda p: open(p, 'rb').read(); E = [('AndroidManifest.xml', manifest(), 1), ('classes.dex', dex(), 1), ('resources.arsc', arsc(), 0), ('res/mipmap-anydpi-v26/ic_launcher.xml', axml(('adaptive-icon', {}, [('background', {'drawable': ref(BG)}, []), ('foreground', {'drawable': ref(FG)}, [])])), 1)]
    for n in ('ic_launcher', 'ic_fg'): E.append((f'res/mipmap-xxxhdpi-v4/{n}.png', rd(f'{RES}/mipmap-xxxhdpi/{n}.png'), 0))
    for d, ds, fs in os.walk(ROOT+'/web'):
        ds.sort(); [E.append(('assets/'+os.path.relpath(d+'/'+f, ROOT+'/web').replace(os.sep, '/'), rd(d+'/'+f), 0 if f.endswith('.woff') else 1)) for f in sorted(fs)]
    z = b''; cd = b''
    for n, d, c in E:
        b = n.encode(); crc = zlib.crc32(d); q = d
        if c: o = zlib.compressobj(9, zlib.DEFLATED, -15); q = o.compress(d)+o.flush()
        m = 8 if c else 0; ex = b''
        if not c: pad = -(len(z)+30+len(b)) % 4; ex = P('<HH', 0xd935, 0)[:0]+(b'' if not pad else P('<HHH', 0xd935, pad+4-4+0, 4)+b'\0'*(pad-2) if pad >= 2 else P('<HHH', 0xd935, pad+4, 4)+b'\0'*(pad+2))
        at = len(z); z += P('<IHHHHHIIIHH', 0x04034b50, 20, 0x800, m, 0, 0x5a21, crc, len(q), len(d), len(b), len(ex))+b+ex
        if not c: assert len(z) % 4 == 0, n
        z += q; cd += P('<IHHHHHHIIIHHHHHII', 0x02014b50, 20, 20, 0x800, m, 0, 0x5a21, crc, len(q), len(d), len(b), 0, 0, 0, 0, 0, at)+b
    eo = lambda off: P('<IHHHHIIH', 0x06054b50, 0, 0, len(E), len(E), len(cd), off, 0); return z, cd, eo
def keystore():
    """GEI_KEYSTORE or a local development key, created on first use and ignored by git."""
    p = os.environ.get('GEI_KEYSTORE') or ROOT+'/android/local.p12'
    if not os.path.exists(p): new_key(p, 'GEI local build'); print('created development key', p)
    return p
def new_key(path, name):
    import datetime
    from cryptography import x509
    from cryptography.hazmat.primitives.serialization import BestAvailableEncryption
    k = ec.generate_private_key(ec.SECP256R1()); n = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, name)]); t = datetime.datetime(2026, 1, 1)
    c = x509.CertificateBuilder().subject_name(n).issuer_name(n).public_key(k.public_key()).serial_number(x509.random_serial_number()).not_valid_before(t).not_valid_after(t+datetime.timedelta(days=12000)).sign(k, hashes.SHA256())
    open(path, 'wb').write(pkcs12.serialize_key_and_certificates(b'gei', k, c, None, BestAvailableEncryption(b'gei'))); os.chmod(path, 0o600)
def sign(z, cd, eo):
    key, cert, _ = pkcs12.load_key_and_certificates(open(keystore(), 'rb').read(), b'gei'); lp = lambda b: P('<I', len(b))+b; C = 1 << 20
    ch = [hashlib.sha256(b'\xa5'+P('<I', len(s[i:i+C]))+s[i:i+C]).digest() for s in (z, cd, eo(len(z))) for i in range(0, len(s), C)]; dg = hashlib.sha256(b'\x5a'+P('<I', len(ch))+b''.join(ch)).digest()
    EC = isinstance(key, ec.EllipticCurvePrivateKey); alg = 0x0201 if EC else 0x0103; sd = lp(lp(P('<I', alg)+lp(dg)))+lp(lp(cert.public_bytes(Encoding.DER)))+lp(b''); sg = key.sign(sd, ec.ECDSA(hashes.SHA256())) if EC else key.sign(sd, padding.PKCS1v15(), hashes.SHA256()); pub = key.public_key().public_bytes(Encoding.DER, PublicFormat.SubjectPublicKeyInfo)
    v = lp(lp(lp(sd)+lp(lp(P('<I', alg)+lp(sg)))+lp(pub))); pair = P('<QI', len(v)+4, 0x7109871a)+v; n = len(pair)+24; blk = P('<Q', n)+pair+P('<Q', n)+b'APK Sig Block 42'; return z+blk+cd+eo(len(z)+len(blk))
if __name__ == '__main__':
    a = sign(*build()); os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True); open(OUT, 'wb').write(a); print(OUT, len(a)//1024, 'KB', VER['name'])
