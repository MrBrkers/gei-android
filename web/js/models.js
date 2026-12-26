/* GEI istatistik modelleri. Saf fonksiyonlar; hem Web Worker'da hem Node testlerinde çalışır.
   Olay biçimi: {t: ms, lat, lon, dep, mag}. Zaman birimi modellerde GÜN'dür. */
function GEI_MODELS_FACTORY(G) {
  'use strict'; const $en = G.$en !== undefined ? G.$en : true;
  const DAY = 864e5, LN10 = Math.LN10, R = 6371, D2R = Math.PI / 180;
  const M = {};

  /* ---------- yardımcılar ---------- */
  M.rng = function (seed) { let a = seed >>> 0; return function () { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  M.randn = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  M.randPois = function (r, l) {
    if (l <= 0) return 0;
    if (l > 40) return Math.max(0, Math.round(l + Math.sqrt(l) * M.randn(r)));
    const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= r(); } while (p > L); return k - 1;
  };
  M.randGamma = function (r, k) { // Marsaglia-Tsang
    if (k < 1) return M.randGamma(r, k + 1) * Math.pow(1 - r(), 1 / k);
    const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (;;) { let x, v; do { x = M.randn(r); v = 1 + c * x; } while (v <= 0); v = v * v * v; if (Math.log(1 - r()) < .5 * x * x + d - d * v + d * Math.log(v)) return d * v; }
  };
  M.quant = (a, q) => { const s = Array.from(a).sort((x, y) => x - y); if (!s.length) return NaN; const i = q * (s.length - 1), f = Math.floor(i); return s[f] + (s[Math.min(f + 1, s.length - 1)] - s[f]) * (i - f); };
  M.lgamma = function (x) {
    const g = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (x < .5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - M.lgamma(1 - x);
    x--; let a = .99999999999980993; for (let i = 0; i < 8; i++) a += g[i] / (x + i + 1);
    const t = x + 7.5; return .5 * Math.log(2 * Math.PI) + (x + .5) * Math.log(t) - t + Math.log(a);
  };
  M.dist = function (la1, lo1, la2, lo2) {
    const a = Math.sin((la2 - la1) * D2R / 2), b = Math.sin((lo2 - lo1) * D2R / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a * a + Math.cos(la1 * D2R) * Math.cos(la2 * D2R) * b * b)));
  };
  /* Negatif binom üst kuyruk P(X>=k); aşırı saçılım r (Infinity => Poisson) */
  M.nbTail = function (k, mean, size) {
    if (k <= 0) return 1; if (mean <= 0) return 0;
    let c = 0;
    for (let i = 0; i < k; i++) {
      const lp = isFinite(size) ? M.lgamma(i + size) - M.lgamma(size) - M.lgamma(i + 1) + size * Math.log(size / (size + mean)) + i * Math.log(mean / (size + mean))
        : i * Math.log(mean) - mean - M.lgamma(i + 1);
      c += Math.exp(lp);
    }
    return Math.max(0, 1 - c);
  };

  /* ---------- tamlık büyüklüğü ve b değeri ---------- */
  const bin = m => Math.round(m * 10);
  M.mc = function (mags) { // en yüksek eğrilik (MAXC) + 0.2
    const h = {}; let best = null; mags.forEach(m => { const k = bin(m); h[k] = (h[k] || 0) + 1; });
    Object.keys(h).forEach(k => { if (best === null || h[k] > h[best] || (h[k] === h[best] && +k > +best)) best = k; });
    if (best === null) return NaN; const m0 = Math.round(+best + 2) / 10;
    // b-kararlılığı (Cao & Gao 2002; Woessner & Wiemer 2005): b(Mc), sonraki 0,5 birimin ortalamasıyla uyuşana dek yükselt
    for (let c = m0; c < m0 + 1.5; c = Math.round(c * 10 + 1) / 10) { const g = M.bvalue(mags, c); if (g.n < 200) break; let s = 0, k = 0; for (let i = 1; i <= 5; i++) { const q = M.bvalue(mags, c + i / 10); if (q.n >= 50) { s += q.b; k++; } } if (k && Math.abs(s / k - g.b) <= g.sb) return c; }
    return m0;
  };
  M.bvalue = function (mags, mc) { // Aki-Utsu, 0.1 ayrıklaştırma düzeltmesi; Shi & Bolt (1982) belirsizliği
    const a = mags.filter(m => bin(m) >= bin(mc)), n = a.length; if (n < 2) return { b: NaN, sb: NaN, n };
    const mean = a.reduce((s, m) => s + bin(m) / 10, 0) / n;
    const b = (1 / LN10) / (mean - (mc - .05));
    const v = a.reduce((s, m) => s + (bin(m) / 10 - mean) ** 2, 0) / (n * (n - 1));
    return { b, sb: 2.30 * b * b * Math.sqrt(v), n, mean };
  };
  M.fmd = function (mags) {
    const h = {}; let lo = 1e9, hi = -1e9; mags.forEach(m => { const k = bin(m); h[k] = (h[k] || 0) + 1; lo = Math.min(lo, k); hi = Math.max(hi, k); });
    const o = []; let c = 0; for (let k = hi; k >= lo; k--) { c += h[k] || 0; o.push([k / 10, h[k] || 0, c]); } return o.reverse();
  };

  /* ---------- durağan Poisson + Gutenberg-Richter ---------- */
  M.poisson = function (ev, o) { // o:{mc,t0,t1,target,horizons,mmax,seed}
    const mags = ev.map(e => e.mag), g = M.bvalue(mags, o.mc), T = (o.t1 - o.t0) / DAY, n = g.n, r = M.rng(o.seed || 7);
    const mmax = o.mmax || 9;
    const frac = b => { const x = Math.pow(10, -b * (o.target - (o.mc - .05))), y = Math.pow(10, -b * (mmax - (o.mc - .05))); return Math.max(0, (x - y) / (1 - y)); };
    // yıllık sayımların aşırı saçılımı: kümelenme nedeniyle Poisson aralığı dar kalır, düzelt
    const ny = Math.max(1, Math.floor(T / 365.25)), yc = new Array(ny).fill(0);
    ev.forEach(e => { if (bin(e.mag) >= bin(o.mc)) { const k = Math.floor((o.t1 - e.t) / DAY / 365.25); if (k >= 0 && k < ny) yc[k]++; } });
    const ym = yc.reduce((a, b) => a + b, 0) / ny, yv = ny > 2 ? yc.reduce((a, b) => a + (b - ym) ** 2, 0) / (ny - 1) : ym;
    const fano = Math.max(1, ym > 0 ? yv / ym : 1), neff = n / fano;
    const lam = n / T * frac(g.b), draws = [];
    for (let i = 0; i < 2000; i++) { const b = Math.max(.3, g.b + g.sb * M.randn(r)); draws.push(M.randGamma(r, neff + .5) / neff * n / T * frac(b)); }
    const lo = M.quant(draws, .025), hi = M.quant(draws, .975);
    return { b: g.b, sb: g.sb, n, rateMc: n / T, rate: lam, rateLo: lo, rateHi: hi, fano, yearly: yc.reverse(),
      nTarget: mags.filter(m => bin(m) >= bin(o.target)).length,
      probs: o.horizons.map(h => ({ h, p: 1 - Math.exp(-lam * h), lo: 1 - Math.exp(-lo * h), hi: 1 - Math.exp(-hi * h) })) };
  };

  /* ---------- ETAS (zamansal) ----------
     lambda(t)=mu + sum k(m_i) g(t-t_i);  k(m)=A*10^(a(m-Mc));  g(t)=(p-1)/c*(1+t/c)^-p */
  function gInt(t, c, p) { return 1 - Math.pow(1 + t / c, 1 - p); } // 0..t integrali
  M.branching = function (th, b, mc, mmax) { // ort. doğrudan artçı sayısı (kesikli GR)
    const B = b * LN10, a = th.a * LN10, d = mmax - mc; const Z = 1 - Math.exp(-B * d);
    return th.A * B / Z * (Math.abs(B - a) < 1e-6 ? d : (1 - Math.exp(-(B - a) * d)) / (B - a));
  };
  const unpack = x => ({ mu: Math.exp(x[0]), A: Math.exp(x[1]), a: x[2], c: Math.exp(x[3]), p: 1 + Math.exp(x[4]) });
  function prep(ev, mc, t0) { const a = ev.filter(e => bin(e.mag) >= bin(mc)).sort((x, y) => x.t - y.t); const t = new Float64Array(a.length), m = new Float64Array(a.length); a.forEach((e, i) => { t[i] = (e.t - t0) / DAY; m[i] = e.mag - mc; }); return { t, m }; }
  M.etasNLL = function (x, d, s, T, b, dm) { // s: olabilirliğin başladığı gün (öncesi yalnız koşullama)
    const th = unpack(x), n = d.t.length;
    if (th.a < 0 || th.a > 2.5 || th.p > 3 || th.p < 1.0005 || th.c > 5 || th.c < 1e-5) return 1e12;
    const br = M.branching(th, b, 0, dm); if (br > .99) return 1e9 * br;
    // Güç yasası çekirdeği üstellerin karışımıdır: (1+t/c)^-p = 1/Gamma(p) * int s^(p-1) e^(-s(1+t/c)) ds.
    // log s üzerinde yamuk kuralı ile O(N^2) toplam O(N*J) özyinelemeye iner (bağıl hata < 1e-3; testte ölçülür).
    const C = (th.p - 1) / th.c, hs = .6, x0 = Math.log(th.c / Math.max(T, 1)) - 7, J = Math.ceil((3.8 - x0) / hs), w = new Float64Array(J), rt = new Float64Array(J), S = new Float64Array(J), lg = M.lgamma(th.p);
    for (let q = 0; q < J; q++) { const x1 = x0 + q * hs, sv = Math.exp(x1); w[q] = C * hs * Math.exp(th.p * x1 - sv - lg); rt[q] = sv / th.c; }
    let ll = 0, I = th.mu * (T - s), prev = 0;
    for (let j = 0; j < n; j++) {
      const tj = d.t[j], k = th.A * Math.pow(10, th.a * d.m[j]), dt = tj - prev; prev = tj;
      I += k * (gInt(T - tj, th.c, th.p) - (tj < s ? gInt(s - tj, th.c, th.p) : 0));
      let l = 0; for (let q = 0; q < J; q++) { const e = rt[q] * dt; S[q] = e > 40 ? 0 : S[q] * Math.exp(-e); l += w[q] * S[q]; S[q] += k; }
      if (tj >= s) ll += Math.log(th.mu + l + 1e-300);
    }
    return I - ll;
  };
  M.nelder = function (f, x0, step, it) {
    const n = x0.length; let S = [{ x: x0.slice(), f: f(x0) }];
    for (let i = 0; i < n; i++) { const x = x0.slice(); x[i] += step[i]; S.push({ x, f: f(x) }); }
    for (let k = 0; k < it; k++) {
      S.sort((a, b) => a.f - b.f); if (Math.abs(S[n].f - S[0].f) < 1e-4) break;
      const c = x0.map((_, i) => S.slice(0, n).reduce((s, p) => s + p.x[i], 0) / n), w = S[n];
      const pt = q => { const x = c.map((v, i) => v + q * (w.x[i] - v)); return { x, f: f(x) }; };
      const r = pt(-1);
      if (r.f < S[0].f) { const e = pt(-2); S[n] = e.f < r.f ? e : r; }
      else if (r.f < S[n - 1].f) S[n] = r;
      else { const q = r.f < w.f ? pt(-.5) : pt(.5); if (q.f < Math.min(r.f, w.f)) S[n] = q; else for (let i = 1; i <= n; i++) { S[i].x = S[i].x.map((v, j) => S[0].x[j] + .5 * (v - S[0].x[j])); S[i].f = f(S[i].x); } }
    }
    S.sort((a, b) => a.f - b.f); return S[0];
  };
  function chol(A) { const n = A.length, L = A.map(r => r.map(() => 0)); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = A[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]; if (i === j) { if (s <= 0) return null; L[i][i] = Math.sqrt(s); } else L[i][j] = s / L[j][j]; } return L; }
  function inv(A) { const n = A.length, a = A.map((r, i) => r.concat(r.map((_, j) => +(i === j)))); for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r; if (Math.abs(a[p][i]) < 1e-14) return null;[a[i], a[p]] = [a[p], a[i]]; const q = a[i][i]; for (let j = 0; j < 2 * n; j++) a[i][j] /= q; for (let r = 0; r < n; r++) if (r !== i) { const f = a[r][i]; if (f) for (let j = 0; j < 2 * n; j++) a[r][j] -= f * a[i][j]; } } return a.map(r => r.slice(n)); }

  /* Uyum. En çok maxN olay kullanılır; fazlası varsa Mc yükseltilir (veri atılmaz, eşik bildirilir). */
  M.etasFit = function (ev, o) { // o:{mc,t0,t1,b,mmax,maxN,cov}
    let mc = o.mc; const maxN = o.maxN || 3000;
    while (ev.filter(e => bin(e.mag) >= bin(mc)).length > maxN) mc = Math.round(mc * 10 + 1) / 10;
    const d = prep(ev, mc, o.t0), T = (o.t1 - o.t0) / DAY, n = d.t.length, dm = (o.mmax || 9) - mc;
    if (n < 60) return { ok: false, n, mc, why: ($en ? 'ETAS needs at least 60 complete events' : 'ETAS için en az 60 tam olay gerekir') };
    const s = T * .05, nS = d.t.filter(t => t >= s).length, r = nS / (T - s), f = x => M.etasNLL(x, d, s, T, o.b, dm);
    let best = null;
    [[.6, .05, .9, .01, .15], [.3, .15, .7, .03, .1]].forEach(q => {
      const x0 = [Math.log(r * q[0]), Math.log(q[1]), q[2], Math.log(q[3]), Math.log(q[4])];
      const z = M.nelder(f, x0, [.4, .5, .2, .7, .5], o.iter || 260); if (!best || z.f < best.f) best = z;
    });
    const th = unpack(best.x), nr = nS / (T - s), nllP = nr * (T - s) - nS * Math.log(nr), br = M.branching(th, o.b, 0, dm);
    const out = { ok: best.f < 1e8, th, x: best.x, mc, n, b: o.b, dm, br, nll: best.f, nllPoisson: nllP, dAIC: 2 * (nllP + 1) - 2 * (best.f + 5), t0: o.t0 };
    out.edge = th.p > 2.5 || th.c < 3e-5 || br > .95 || th.a < .05; // çözüm sınırda: parametreler fiziksel yorumlanmamalı
    if (o.cov !== false && out.ok) { // sayısal Hessian -> parametre örnekleri
      const N = 5, h = [.05, .05, .03, .08, .08], H = []; const F = (i, a, j, b2) => { const x = best.x.slice(); x[i] += a; x[j] += b2; return f(x); };
      for (let i = 0; i < N; i++) { H.push([]); for (let j = 0; j < N; j++) H[i].push(0); }
      for (let i = 0; i < N; i++) for (let j = 0; j <= i; j++) { const v = i === j ? (F(i, h[i], i, 0) - 2 * best.f + F(i, -h[i], i, 0)) / (h[i] * h[i]) : (F(i, h[i], j, h[j]) - F(i, h[i], j, -h[j]) - F(i, -h[i], j, h[j]) + F(i, -h[i], j, -h[j])) / (4 * h[i] * h[j]); H[i][j] = H[j][i] = v; }
      for (let i = 0; i < N; i++) H[i][i] += 1; // zayıf önsel: tekil Hessian'ı dengeler
      const V = inv(H), L = V && chol(V); if (L) out.L = L;
    }
    return out;
  };
  /* T anındaki koşullu yoğunluk ve [T,T+h] beklenen olay sayısı (Mc üstü) */
  M.etasExpect = function (th, d, T, h, br) {
    let dir = 0; for (let i = 0; i < d.t.length; i++) { const u = T - d.t[i]; if (u < 0) break; dir += th.A * Math.pow(10, th.a * d.m[i]) * (gInt(u + h, th.c, th.p) - gInt(u, th.c, th.p)); }
    // ikincil artçılar: pencere içi ortalama çoğalma katsayısı
    const amp = 1 / (1 - Math.min(.98, br) * gInt(h / 2, th.c, th.p));
    return (th.mu * h + dir) * amp;
  };
  M.etasForecast = function (fit, ev, o) { // o:{now,target,horizons,sims,seed,sb}
    const d = prep(ev, fit.mc, fit.t0), T = (o.now - fit.t0) / DAY, r = M.rng(o.seed || 11), mmax = fit.mc + fit.dm;
    const frac = b => { const D = fit.dm + .05, x = Math.pow(10, -b * (o.target - fit.mc + .05)), y = Math.pow(10, -b * D); return Math.max(0, (x - y) / (1 - y)); };
    const draws = [fit.th].concat(fit.L ? Array.from({ length: 150 }, () => { const z = [0, 0, 0, 0, 0].map(() => M.randn(r)); return unpack(fit.x.map((v, i) => v + fit.L[i].reduce((s, l, j) => s + l * z[j], 0))); }).filter(q => q.a > 0 && q.p < 3 && M.branching(q, fit.b, 0, fit.dm) < .99) : []);
    const res = o.horizons.map(h => {
      const P = draws.map((q, i) => { const b = i ? Math.max(.4, fit.b + (o.sb || .05) * M.randn(r)) : fit.b; return 1 - Math.exp(-M.etasExpect(q, d, T, h, M.branching(q, fit.b, 0, fit.dm)) * frac(b)); });
      return { h, p: P[0], lo: Math.min(P[0], M.quant(P, .025)), hi: Math.max(P[0], M.quant(P, .975)), n: M.etasExpect(fit.th, d, T, h, fit.br) };
    });
    if (o.sims) { // dallanma benzetimi: kümelenmeyi tam taşır
      const hm = Math.max.apply(null, o.horizons), hits = o.horizons.map(() => 0), th = fit.th, B = fit.b * LN10, Z = 1 - Math.exp(-B * fit.dm);
      const mag = () => -Math.log(1 - r() * Z) / B; const pr = []; for (let i = 0; i < d.t.length; i++) { const u = T - d.t[i]; if (u < 0) break; const k = th.A * Math.pow(10, th.a * d.m[i]), g0 = gInt(u, th.c, th.p), w = k * (gInt(u + hm, th.c, th.p) - g0); if (w > 1e-7) pr.push([w, u, g0]); }
      const W = pr.reduce((s, q) => s + q[0], 0), tg = o.target - fit.mc;
      for (let s = 0; s < o.sims; s++) {
        let first = Infinity, guard = 0; const st = [];
        const add = (t, m) => { if (t > hm) return; if (m >= tg - 1e-9 && t < first) first = t; st.push([t, m]); };
        for (let k = M.randPois(r, th.mu * hm); k > 0; k--) add(r() * hm, mag());
        for (let k = M.randPois(r, W); k > 0; k--) { let q = r() * W, i = 0; while (i < pr.length - 1 && (q -= pr[i][0]) > 0) i++; const u = pr[i][1], g = pr[i][2] + r() * (gInt(u + hm, th.c, th.p) - pr[i][2]); add(th.c * (Math.pow(1 - g, 1 / (1 - th.p)) - 1) - u, mag()); }
        while (st.length && guard++ < 5000) { const [t, m] = st.pop(), rem = hm - t, G0 = gInt(rem, th.c, th.p); for (let k = M.randPois(r, th.A * Math.pow(10, th.a * m) * G0); k > 0; k--) add(t + th.c * (Math.pow(1 - r() * G0, 1 / (1 - th.p)) - 1), mag()); }
        o.horizons.forEach((h, i) => { if (first <= h) hits[i]++; });
      }
      res.forEach((q, i) => { q.sim = hits[i] / o.sims; q.ana = q.p; if (hits[i] >= 25 && q.p > 0) { const f = q.sim / q.p, se = 1.96 * Math.sqrt(q.sim * (1 - q.sim) / o.sims); q.p = q.sim; q.lo = Math.max(0, Math.min(q.lo * f, q.sim - se)); q.hi = Math.min(1, Math.max(q.hi * f, q.sim + se)); } });
    }
    return res;
  };

  /* ---------- artçı olasılığı: Reasenberg & Jones (1989) genel Kaliforniya parametreleri ---------- */
  M.RJ = { a: -1.67, b: .91, p: 1.08, c: .05 };
  M.rjProb = function (mMain, tSince, m, h, q) {
    q = q || M.RJ; const F = t => (Math.pow(t + q.c, 1 - q.p)) / (1 - q.p);
    const N = Math.pow(10, q.a + q.b * (mMain - m)) * (F(tSince + h) - F(tSince)); return { n: N, p: 1 - Math.exp(-N) };
  };

  /* ---------- Zaliapin en yakın komşu kümeleme + 2 bileşenli Gauss karışımı (denetimsiz ML) ---------- */
  M.cluster = function (ev, b, mc) {
    let a = ev.filter(e => bin(e.mag) >= bin(mc)).sort((x, y) => x.t - y.t); if (a.length > 2500) a = a.slice(-2500);
    const n = a.length, df = 1.6; if (n < 50) return { ok: false, n };
    const eta = new Float64Array(n).fill(NaN);
    for (let j = 1; j < n; j++) { let best = Infinity; for (let i = 0; i < j; i++) { const dt = Math.max((a[j].t - a[i].t) / DAY / 365.25, 1e-9), rr = Math.max(M.dist(a[j].lat, a[j].lon, a[i].lat, a[i].lon), .1); const e = Math.log10(dt) + df * Math.log10(rr) - b * (a[i].mag - mc); if (e < best) best = e; } eta[j] = best; }
    const x = Array.from(eta).slice(1), N = x.length, md = M.quant(x, .5), mean = x.reduce((s, v) => s + v, 0) / N, vr = x.reduce((s, v) => s + (v - mean) ** 2, 0) / N;
    let g = [{ w: .5, m: M.quant(x, .15), v: vr / 2 }, { w: .5, m: M.quant(x, .75), v: vr / 2 }], ll = 0; const pdf = (v, q) => Math.exp(-((v - q.m) ** 2) / 2 / q.v) / Math.sqrt(2 * Math.PI * q.v);
    for (let k = 0; k < 200; k++) {
      const s = [[0, 0, 0], [0, 0, 0]]; let l2 = 0; x.forEach(v => { const p = g.map(q => q.w * pdf(v, q)), t = p[0] + p[1] + 1e-300; l2 += Math.log(t); p.forEach((u, i) => { u /= t; s[i][0] += u; s[i][1] += u * v; s[i][2] += u * v * v; }); });
      g = s.map(q => ({ w: q[0] / N, m: q[1] / q[0], v: Math.max(.02, q[2] / q[0] - (q[1] / q[0]) ** 2) })); if (Math.abs(l2 - ll) < 1e-6) break; ll = l2;
    }
    const ll1 = -N / 2 * (Math.log(2 * Math.PI * vr) + 1), dBIC = (-2 * ll1 + 2 * Math.log(N)) - (-2 * ll + 5 * Math.log(N));
    if (g[0].m > g[1].m) g.reverse();
    const pc = x.map(v => { const p = g.map(q => q.w * pdf(v, q)); return p[0] / (p[0] + p[1] + 1e-300); });
    return { ok: true, n, dBIC, bimodal: dBIC > 10 && g[1].m - g[0].m > 1, fracClustered: pc.filter(p => p > .5).length / N, modes: [g[0].m, g[1].m], sep: md };
  };

  /* ---------- sahte-ileriye dönük (zaman sıralı) sınama ----------
     Parametreler yalnız ilk %60'tan öğrenilir; sonra pencere pencere ileri gidilir. */
  M.backtest = function (ev, o) { // o:{mc,t0,t1,target,win,mmax,maxN}
    const T0 = o.t0, T1 = o.t1, cut = T0 + (T1 - T0) * .6, tr = ev.filter(e => e.t < cut), g = M.bvalue(tr.map(e => e.mag), o.mc);
    const fit = M.etasFit(tr, { mc: o.mc, t0: T0, t1: cut, b: g.b, mmax: o.mmax, maxN: o.maxN || 3000, cov: false, iter: 220 }); if (!fit.ok) return { ok: false, why: fit.why || ($en ? 'the ETAS fit did not converge' : 'ETAS uyumu yakınsamadı') };
    const d = prep(ev, fit.mc, T0), D = fit.dm + .05, x = Math.pow(10, -g.b * (o.target - fit.mc + .05)), y = Math.pow(10, -g.b * D), fr = (x - y) / (1 - y), w = o.win;
    const tg = ev.filter(e => bin(e.mag) >= bin(o.target)).map(e => (e.t - T0) / DAY).sort((a, b) => a - b);
    const mcN = tr.filter(e => bin(e.mag) >= bin(o.mc)).length, y2 = Math.pow(10, -g.b * ((o.mmax || 9) - o.mc + .05)), lamP = mcN / ((cut - T0) / DAY) * (Math.pow(10, -g.b * (o.target - o.mc + .05)) - y2) / (1 - y2), pP = 1 - Math.exp(-lamP * w);
    const roll = (a, b) => { const r = []; for (let t = a; t + w <= b; t += w) { const p = 1 - Math.exp(-M.etasExpect(fit.th, d, t, w, fit.br) * fr); r.push([p, tg.some(u => u >= t && u < t + w) ? 1 : 0, t]); } return r; };
    const Tc = (cut - T0) / DAY, trn = roll(Tc * .2, Tc), tst = roll(Tc, (T1 - T0) / DAY); if (tst.length < 10) return { ok: false, why: ($en ? 'too few test windows' : 'Test penceresi çok az') };
    const clip = p => Math.min(1 - 1e-6, Math.max(1e-6, p)), nObs = tst.reduce((s, q) => s + q[1], 0);
    const br = f => tst.reduce((s, q) => s + (f(q) - q[1]) ** 2, 0) / tst.length, ll = f => tst.reduce((s, q) => { const p = clip(f(q)); return s + Math.log(q[1] ? p : 1 - p); }, 0) / tst.length;
    // alarm eşiği eğitim döneminde Peirce skorunu en büyükleyen değer
    let thr = pP * 2, bs = -2; const cand = trn.map(q => q[0]).sort((a, b) => a - b); const conf = (r, c) => { let h = 0, m = 0, f = 0, n = 0; r.forEach(q => { const a = q[0] >= c; if (q[1]) a ? h++ : m++; else a ? f++ : n++; }); return { h, m, f, n }; };
    for (let i = 0; i < cand.length; i += Math.max(1, Math.floor(cand.length / 60))) { const c = conf(trn, cand[i]), s = c.h / Math.max(1, c.h + c.m) - c.f / Math.max(1, c.f + c.n); if (s > bs) { bs = s; thr = cand[i]; } }
    const C = conf(tst, thr), edges = [0, .02, .05, .1, .2, .35, .5, .75, 1.001], rel = [];
    for (let i = 0; i < edges.length - 1; i++) { const q = tst.filter(z => z[0] >= edges[i] && z[0] < edges[i + 1]); if (q.length) rel.push({ n: q.length, f: q.reduce((s, z) => s + z[0], 0) / q.length, o: q.reduce((s, z) => s + z[1], 0) / q.length }); }
    const bE = br(q => q[0]), bP = br(() => pP), lE = ll(q => q[0]), lP = ll(() => pP);
    // farkın belirsizliği: pencereler üzerinde blok önyükleme
    const rr = M.rng(5), df = tst.map(q => { const a = clip(q[0]), b = clip(pP); return q[1] ? Math.log(a / b) : Math.log((1 - a) / (1 - b)); }), boot = [], bl = 8; for (let k = 0; k < 600; k++) { let s = 0, c = 0; while (c < df.length) { const i = Math.floor(rr() * df.length); for (let j = 0; j < bl && c < df.length; j++, c++) s += df[(i + j) % df.length]; } boot.push(s / df.length); }
    return { ok: true, win: w, target: o.target, cut, nTrain: trn.length, nTest: tst.length, nObs, brier: bE, brierP: bP, bss: bP > 0 ? 1 - bE / bP : 0, llE: lE, llP: lP, gain: lE - lP, gainLo: M.quant(boot, .025), gainHi: M.quant(boot, .975), thr, conf: C,
      hit: C.h / Math.max(1, C.h + C.m), miss: C.m / Math.max(1, C.h + C.m), far: C.f / Math.max(1, C.f + C.h), pofd: C.f / Math.max(1, C.f + C.n), alarm: (C.h + C.f) / tst.length, rel, meanF: tst.reduce((s, q) => s + q[0], 0) / tst.length, meanO: nObs / tst.length, pP };
  };

  /* ---------- küresel aktivite değişimi: eşit alanlı hücreler, negatif binom ---------- */
  M.anomalies = function (ev, o) { // o:{now,win(gün),base(gün),mc}
    const cells = {}, sz = 4, nb = Math.floor(o.base / o.win);
    ev.forEach(e => { if (bin(e.mag) < bin(o.mc)) return; const ag = (o.now - e.t) / DAY; if (ag < 0 || ag >= o.win * (nb + 1)) return; const la = Math.floor((e.lat + 90) / sz), nl = Math.max(1, Math.round(360 / sz * Math.cos((la * sz - 90 + sz / 2) * D2R))), lo = Math.min(nl - 1, Math.floor((e.lon + 180) / 360 * nl)), k = la + '_' + lo, c = cells[k] || (cells[k] = { w: new Array(nb + 1).fill(0), ev: [], la: la * sz - 90 + sz / 2, lo: (lo + .5) * 360 / nl - 180 }); c.w[Math.floor(ag / o.win)]++; if (ag < o.win) c.ev.push(e); });
    const L = Object.values(cells); const nTest = L.length;
    L.forEach(c => {
      const b = c.w.slice(1), s = b.reduce((x, y) => x + y, 0); c.now = c.w[0]; c.mean = (s + .5) / nb; const v = b.reduce((x, y) => x + (y - s / nb) ** 2, 0) / Math.max(1, nb - 1);
      c.size = v > c.mean ? Math.max(.3, c.mean * c.mean / (v - c.mean)) : Math.max(1, c.mean * 4); // az veriyle temkinli saçılım
      c.p = M.nbTail(c.now, c.mean, c.size); c.ratio = c.now / c.mean; c.max = c.ev.reduce((x, e) => !x || e.mag > x.mag ? e : x, null);
    });
    // Benjamini-Hochberg düzeltmesi
    const S = L.slice().sort((a, b) => a.p - b.p); let q = 1; for (let i = S.length - 1; i >= 0; i--) { q = Math.min(q, S[i].p * nTest / (i + 1)); S[i].q = q; }
    return S.filter(c => c.now >= 3).map(c => ({ lat: c.max.lat, lon: c.max.lon, now: c.now, mean: c.mean, ratio: c.ratio, p: c.p, q: c.q, max: c.max }));
  };

  /* ---------- tüm bölge analizi ---------- */
  M.region = function (ev, o, prog) { // o:{t0,t1,target,horizons,mmax}
    prog = prog || (() => { }); const mags = ev.map(e => e.mag); const mc0 = Math.max(M.mc(mags), o.minMc || 0), g = M.bvalue(mags, mc0), out = { n: ev.length, mc: mc0, b: g.b, sb: g.sb, nMc: g.n, t0: o.t0, t1: o.t1, target: o.target, fmd: M.fmd(mags), warn: [] };
    if (g.n < 20) { out.ok = false; out.why = ($en ? 'Not enough complete records here to compute a probability (' : 'Bu alanda olasılık hesaplamaya yetecek kadar tam kayıt yok (') + g.n + ($en ? ' events, at least 20 needed).' : ' olay, en az 20 gerekir).'); return out; }
    out.ok = true; if (o.target < mc0) out.warn.push(($en ? 'The target magnitude is below the completeness limit' : 'Hedef büyüklük tamlık sınırının altında'));
    if (g.b < .6 || g.b > 1.5) out.warn.push(($en ? 'The b value is outside the usual 0.6–1.5 range; the catalogue may mix magnitude scales' : 'b değeri alışılmış 0,6–1,5 aralığının dışında; katalog karışık ölçekli olabilir'));
    out.poisson = M.poisson(ev, { mc: mc0, t0: o.t0, t1: o.t1, target: o.target, horizons: o.horizons, mmax: o.mmax });
    prog(($en ? 'Examining clustering' : 'Kümelenme inceleniyor')); out.cluster = M.cluster(ev, g.b, mc0);
    prog(($en ? 'Fitting the ETAS model' : 'ETAS modeli uyduruluyor')); const fit = M.etasFit(ev, { mc: mc0, t0: o.t0, t1: o.t1, b: g.b, mmax: o.mmax || 9, maxN: o.maxN }); out.etas = fit;
    if (fit.ok) { prog(($en ? 'Running ETAS simulations' : 'ETAS benzetimleri çalışıyor')); fit.probs = M.etasForecast(fit, ev, { now: o.t1, target: o.target, horizons: o.horizons, sims: 12000, sb: g.sb }); delete fit.x; delete fit.L; }
    prog(($en ? 'Testing on past data' : 'Geçmiş veriyle sınanıyor')); out.back = [7, 30].map(w => M.backtest(ev, { mc: mc0, t0: o.t0, t1: o.t1, target: Math.max(mc0, o.backTarget || o.target), win: w, mmax: o.mmax || 9 }));
    return out;
  };

  /* ---------- farklı kurumların aynı depremi: eşleme ---------- */
  M.associate = function (base, add) { // base: olay dizisi (sols[]), add: başka kaynaktan çözümler. Yeni birleşik liste döner.
    const out = base.slice(), B = 3e4, ix = new Map(); const put = e => { const k = Math.floor(e.t / B); (ix.get(k) || ix.set(k, []).get(k)).push(e); }; out.forEach(put);
    let matched = 0; const cand = [];
    add.forEach((s, i) => { const k = Math.floor(s.t / B); for (let j = k - 1; j <= k + 1; j++) (ix.get(j) || []).forEach(e => { if (e.sols.some(q => q.src === s.src)) return; const dt = Math.abs(e.t - s.t) / 1e3, dd = M.dist(e.lat, e.lon, s.lat, s.lon), dm = Math.abs(e.mag - s.mag); if (dt <= 20 && dd <= 120 && dm <= 1.2) { const sc = dt / 10 + dd / 60 + dm / .6; if (sc <= 2.8) cand.push([sc, e, i]); } }); });
    cand.sort((a, b) => a[0] - b[0]); const ue = new Set(), us = new Set();
    cand.forEach(([, e, i]) => { if (ue.has(e) || us.has(i)) return; ue.add(e); us.add(i); e.sols = e.sols.concat(add[i]); matched++; });
    add.forEach((s, i) => { if (!us.has(i)) out.push(Object.assign({}, s, { sols: [s] })); });
    return { events: out, matched, added: add.length - matched };
  };
  /* ================= TARİHSEL YİNELENME =================
     Olay: {yr: kesirli yıl (astronomik; MÖ 1 = 0), mag|null, io|null, est?} */
  /* Şiddet -> büyüklük: aynı katalogda ikisi de bilinen olayların ortalaması ve sapması */
  M.ioCal = function (ev) {
    const g = {}, o = {}; ev.forEach(e => { if (e.mag && e.io && !e.est) { const k = Math.min(11, Math.round(e.io)); (g[k] = g[k] || []).push(e.mag); } });
    Object.keys(g).forEach(k => { const a = g[k], n = a.length; if (n < 8) return; const m = a.reduce((x, y) => x + y, 0) / n; o[k] = { m, sd: Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (n - 1)), n }; }); return o;
  };
  /* Ayrı kurumların aynı tarihsel depremi: öncelik sırasıyla birleştir, özgün çözümler sols[] içinde kalır */
  M.assocHist = function (lists) {
    const out = [], ix = new Map(), put = e => { const y = Math.floor(e.yr); (ix.get(y) || ix.set(y, []).get(y)).push(e); }; let merged = 0;
    lists.forEach(L => {
      const cand = [], add = []; L.forEach((s, i) => { const y = Math.floor(s.yr), modern = s.yr >= 1900; for (let k = y - 1; k <= y + 1; k++) (ix.get(k) || []).forEach(e => {
        if (e.sols.some(q => q.src === s.src)) return; const dd = M.dist(e.lat, e.lon, s.lat, s.lon); let dt = Math.abs(e.yr - s.yr);
        if (modern) { if (dt > (s.prec === 'd' && e.prec === 'd' ? 2.5 / 365 : 40 / 365) || dd > 150) return; }
        else { const both = s.prec !== 'y' && e.prec !== 'y'; if (both ? dt > 45 / 365 : Math.floor(e.yr) !== y) return; if (dd > 200) return; if (e.mag && s.mag && !e.est && !s.est && Math.abs(e.mag - s.mag) > 1.5) return; if (!both) dt = .1; }
        cand.push([dt * 8 + dd / 150, e, i]); }); });
      cand.sort((a, b) => a[0] - b[0]); const ue = new Set(), us = new Set(); cand.forEach(([, e, i]) => { if (ue.has(e) || us.has(i)) return; ue.add(e); us.add(i); e.sols.push(L[i]); merged++; });
      L.forEach((s, i) => { if (!us.has(i)) { const e = Object.assign({}, s, { sols: [s] }); out.push(e); add.push(e); } }); add.forEach(put);
    });
    return { ev: out, merged };
  };
  /* Dizileri tek olaya indir: ana şok + yakın zamanlı eşleri. 1900 öncesi tarih belirsizliği için pencere 2 yıl, sonrası 1 yıl. */
  M.mainEvents = function (ev, target, km) {
    const a = ev.filter(e => e.mag && e.mag >= target - .049).sort((x, y) => y.mag - x.mag || (x.est ? 1 : 0) - (y.est ? 1 : 0) || x.yr - y.yr), out = [];
    a.forEach(e => { const w = e.yr < 1900 ? 2 : 1, p = out.find(q => Math.abs(q.yr - e.yr) <= w && M.dist(q.lat, q.lon, e.lat, e.lon) <= (km || 200)); if (p) p.group++; else out.push(Object.assign({}, e, { group: 1 })); });
    return out.sort((x, y) => x.yr - y.yr);
  };
  /* Kaydın düzenli hale geldiği yıl: Poisson hızında anlamlı artış noktası (en çok iki kez) */
  M.completeFrom = function (t, now) {
    let s = 0; for (let k = 0; k < 2; k++) {
      const a = t.slice(s), n = a.length, T = now - a[0]; if (n < 7 || T <= 0) break; let b = null; const ll = (c, d) => c > 0 && d > 0 ? c * Math.log(c / d) : 0;
      for (let i = 2; i <= n - 4; i++) { const t1 = a[i] - a[0], t2 = now - a[i], g = ll(i, t1) + ll(n - i, t2) - ll(n, T); if ((n - i) / t2 > 1.6 * i / t1 && (!b || g > b[0])) b = [g, i]; }
      if (!b || 2 * b[0] < 9) break; s += b[1];
    } return s;
  };
  const Phi = x => { const t = 1 / (1 + .3275911 * Math.abs(x) / Math.SQRT2), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x / 2); return x >= 0 ? .5 + .5 * y : .5 - .5 * y; };
  const REN = {
    exp: { k: 1, fit: x => [x.reduce((a, b) => a + b, 0) / x.length], lp: (p, x) => -Math.log(p[0]) - x / p[0], cdf: (p, x) => 1 - Math.exp(-x / p[0]) },
    bpt: { k: 2, fit: x => { const n = x.length, m = x.reduce((a, b) => a + b, 0) / n, il = x.reduce((a, b) => a + 1 / b - 1 / m, 0) / n; return [m, Math.min(3, Math.max(.12, Math.sqrt(Math.max(0, m * il))))]; }, lp: (p, x) => .5 * Math.log(p[0] / (2 * Math.PI * p[1] * p[1] * x * x * x)) - (x - p[0]) ** 2 / (2 * p[0] * p[1] * p[1] * x), cdf: (p, x) => { if (x <= 0) return 0; const u = Math.sqrt(x / p[0]), v = 1 / u, a = p[1], z = Phi(-(u + v) / a); return Math.min(1, Phi((u - v) / a) + (z > 0 ? Math.exp(Math.min(700, 2 / (a * a) + Math.log(z))) : 0)); } },
    logn: { k: 2, fit: x => { const l = x.map(Math.log), n = l.length, m = l.reduce((a, b) => a + b, 0) / n; return [m, Math.max(.12, Math.sqrt(l.reduce((a, b) => a + (b - m) ** 2, 0) / n))]; }, lp: (p, x) => -Math.log(x * p[1] * Math.sqrt(2 * Math.PI)) - (Math.log(x) - p[0]) ** 2 / (2 * p[1] * p[1]), cdf: (p, x) => x <= 0 ? 0 : Phi((Math.log(x) - p[0]) / p[1]) }
  }; M.renewal = REN;
  M.recurrence = function (ev, o) { // o:{now,target,km,from}
    const r = M.rng(o.seed || 3), all = M.mainEvents(ev, o.target, o.km), T = all.map(e => e.yr), auto = M.completeFrom(T, o.now); let s = auto; if (o.from !== undefined && o.from !== null) { s = T.findIndex(y => y >= o.from); if (s < 0) s = T.length; }
    const use = all.slice(s), t = T.slice(s), n = t.length, out = { all, target: o.target, nAll: all.length, n, from: n ? t[0] : null, autoFrom: T.length ? T[auto] : null, first: T.length ? T[0] : null, estShare: n ? use.filter(e => e.est).length / n : 0 };
    if (!n) return out; out.last = use[n - 1]; out.elapsed = o.now - t[n - 1]; if (n < 3) return out;
    const span = o.now - t[0], q = M.quant; out.span = span; out.rate = (n - 1) / span; const g = Array.from({ length: 4000 }, () => span / M.randGamma(r, n - .5)); out.period = 1 / out.rate; out.periodLo = q(g, .025); out.periodHi = q(g, .975);
    const x = t.slice(1).map((v, i) => Math.max(.05, v - t[i])), N = x.length, mean = x.reduce((a, b) => a + b, 0) / N, sd = N > 1 ? Math.sqrt(x.reduce((a, b) => a + (b - mean) ** 2, 0) / (N - 1)) : NaN; out.iv = x; out.mean = mean; out.sd = sd; out.med = q(x, .5); out.min = Math.min(...x); out.max = Math.max(...x); out.cv = sd / mean;
    if (N >= 4) { // CV: rastgele (Poisson) süreçte aynı sayıda aralıkla beklenen dağılıma karşı
      const c = []; for (let k = 0; k < 2000; k++) { let a = 0, b = 0; for (let i = 0; i < N; i++) { const v = -Math.log(1 - r()); a += v; b += v * v; } a /= N; c.push(Math.sqrt(Math.max(0, (b - N * a * a) / (N - 1))) / a); } out.cvLo = q(c, .025); out.cvHi = q(c, .975); out.pattern = out.cv < out.cvLo ? 'regular' : out.cv > out.cvHi ? 'cluster' : 'random';
      const F = {}; Object.keys(REN).forEach(k => { const m = REN[k], p = m.fit(x), l = x.reduce((a, v) => a + m.lp(p, v), 0) + Math.log(Math.max(1e-12, 1 - m.cdf(p, out.elapsed))); F[k] = { p, ll: l, aicc: -2 * l + 2 * m.k + (N - m.k - 1 > 0 ? 2 * m.k * (m.k + 1) / (N - m.k - 1) : 50) }; });
      const cond = (k, h) => { const m = REN[k], p = F[k].p, a = m.cdf(p, out.elapsed), b = m.cdf(p, out.elapsed + h); return a > .9999 ? NaN : (b - a) / (1 - a); };
      // zaman sıralı sınama: her aralık yalnız öncekilerden öğrenilen modelle puanlanır
      const sc = { bpt: 0, logn: 0 }; let c2 = 0; for (let i = 4; i < N; i++) { const h = x.slice(0, i), e = REN.exp.lp(REN.exp.fit(h), x[i]); ['bpt', 'logn'].forEach(k => { sc[k] += Math.max(-20, REN[k].lp(REN[k].fit(h), x[i])) - e; }); c2++; }
      out.test = { n: c2, bpt: c2 ? sc.bpt / c2 : NaN, logn: c2 ? sc.logn / c2 : NaN }; const best = F.bpt.aicc < F.logn.aicc ? 'bpt' : 'logn'; out.fits = F; out.best = best; out.useRenewal = c2 >= 5 && out.test[best] > 0 && F[best].aicc + 2 < F.exp.aicc;
      const W = t.map(v => (v - t[0]) / span), Pm = Math.max(5, mean / 3), f0 = 2, f1 = Math.min(400, span / Pm), nf = 240, pw = (w, f) => { let a = 0, b = 0; for (const v of w) { a += Math.cos(2 * Math.PI * f * v); b += Math.sin(2 * Math.PI * f * v); } return (a * a + b * b) / w.length; };
      if (f1 > f0 * 1.5 && n >= 6) { const fr = Array.from({ length: nf }, (_, i) => f0 * Math.pow(f1 / f0, i / (nf - 1))), P = fr.map(f => pw(W, f)), mx = []; for (let k = 0; k < 400; k++) { const w = Array.from({ length: n }, r); let m = 0; for (let i = 0; i < nf; i += 2) m = Math.max(m, pw(w, fr[i])); mx.push(m); } let bi = 0; P.forEach((v, i) => { if (v > P[bi]) bi = i; }); out.spec = { per: fr.map(f => span / f), pow: P, lim: q(mx, .95), best: span / fr[bi], p: (mx.filter(v => v >= P[bi]).length + 1) / 401 }; }
      out.prob = [10, 30, 50].map(h => ({ h, pois: 1 - Math.exp(-h * out.rate), lo: 1 - Math.exp(-h / out.periodHi), hi: 1 - Math.exp(-h / out.periodLo), ren: cond(best, h) }));
    } return out;
  };

  G.GEIModels = M; return M;
}
if (typeof window !== 'undefined') GEI_MODELS_FACTORY(window); else if (typeof module !== 'undefined') module.exports = GEI_MODELS_FACTORY({});
