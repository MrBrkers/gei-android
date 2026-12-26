/* node tests/models.test.js <kuresel_gcmt.csv> <usgs_ornek.json> [isvicre_katalog.csv]
   Gerçek kataloglarla doğrulama + bilinen parametreli sentetik ETAS geri kazanımı (yalnız test). */
const fs = require('fs'), M = require('../web/js/models.js'), D = 864e5; let bad = 0;
const ok = (n, c, x) => { console.log((c ? 'GEÇTİ ' : 'KALDI ') + n + (x !== undefined ? '  ' + x : '')); if (!c) bad++; };
const near = (a, b, t) => Math.abs(a - b) <= t;
// 1 temel fonksiyonlar
ok('uzaklık İstanbul-Ankara', near(M.dist(41.01, 28.98, 39.93, 32.86), 350, 8), M.dist(41.01, 28.98, 39.93, 32.86).toFixed(1));
ok('lgamma(10)=ln 9!', near(M.lgamma(10), Math.log(362880), 1e-9));
ok('nbTail Poisson P(X>=3|2)', near(M.nbTail(3, 2, Infinity), .3233, 1e-3));
{ const r = M.rng(1), b = 1, m = Array.from({ length: 20000 }, () => Math.round((3.95 - Math.log10(1 - r()) / b) * 10) / 10), g = M.bvalue(m, 4); ok('b değeri geri kazanımı (gerçek 1.0)', near(g.b, 1, .03), g.b.toFixed(3) + ' ± ' + g.sb.toFixed(3)); }
{ const r = M.rjProb(7, 0, 5, 7); ok('Reasenberg-Jones M7 sonrası 7 günde M5+ beklenen', r.n > 3 && r.n < 9, 'N=' + r.n.toFixed(2)); }
// 2 sentetik ETAS
{
  const r = M.rng(42), th = { mu: .25, A: .08, a: .8, c: .01, p: 1.2 }, b = 1, dm = 4, T = 3000, B = b * Math.LN10, Z = 1 - Math.exp(-B * dm), mag = () => -Math.log(1 - r() * Z) / B; let q = [], all = [];
  for (let k = M.randPois(r, th.mu * T); k > 0; k--) q.push([r() * T, mag()]);
  while (q.length) { const [t, m] = q.pop(); all.push({ t: t * D, mag: 3 + m, lat: 0, lon: 0 }); for (let k = M.randPois(r, th.A * 10 ** (th.a * m)); k > 0; k--) { const u = t + th.c * (Math.pow(1 - r(), 1 / (1 - th.p)) - 1); if (u < T) q.push([u, mag()]); } }
  const t = Date.now(), f = M.etasFit(all, { mc: 3, t0: 0, t1: T * D, b, mmax: 7, maxN: 3000 });
  console.log('   n=' + all.length, 'süre', Date.now() - t, 'ms', JSON.stringify(f.th), 'dallanma', f.br.toFixed(2), '(gerçek', M.branching(th, b, 0, dm).toFixed(2) + ')');
  { // hızlı özyineleme, doğrudan O(N^2) toplamla karşılaştırılır
    const d = { t: Float64Array.from(all.map(e => e.t / D)).sort(), m: null }; const so = all.slice().sort((a, b) => a.t - b.t); d.m = Float64Array.from(so.map(e => e.mag - 3)); const x = [Math.log(.25), Math.log(.08), .8, Math.log(.01), Math.log(.2)], s = 100;
    let ll = 0, I = .25 * (T - s); const G = u => 1 - Math.pow(1 + u / .01, -.2); for (let j = 0; j < d.t.length; j++) { const tj = d.t[j], k = .08 * 10 ** (.8 * d.m[j]); I += k * (G(T - tj) - (tj < s ? G(s - tj) : 0)); if (tj < s) continue; let l = 0; for (let i = 0; i < j; i++) l += .08 * 10 ** (.8 * d.m[i]) * Math.pow(1 + (tj - d.t[i]) / .01, -1.2); ll += Math.log(.25 + .2 / .01 * l); }
    const fast = M.etasNLL(x, d, s, T, 1, 4); ok('hızlı ETAS olabilirliği doğrudan toplamla aynı', Math.abs(fast - (I - ll)) < .1, fast.toFixed(3) + ' / ' + (I - ll).toFixed(3)); }
  ok('ETAS mu geri kazanımı', near(f.th.mu, .25, .08)); ok('ETAS a geri kazanımı', near(f.th.a, .8, .2)); ok('ETAS p geri kazanımı', near(f.th.p, 1.2, .15)); ok('ETAS Poisson\'dan iyi (dAIC>0)', f.dAIC > 0, f.dAIC.toFixed(0));
  const fc = M.etasForecast(f, all, { now: T * D, target: 4.5, horizons: [1, 7, 30, 365], sims: 8000, sb: .03 });
  fc.forEach(z => { console.log('   ', z.h + 'g', 'analitik', z.p.toFixed(4), 'benzetim', z.sim.toFixed(4), 'aralık', z.lo.toFixed(4), z.hi.toFixed(4)); });
  ok('analitik ile benzetim tutarlı', fc.every(z => Math.abs(z.ana - z.sim) < Math.max(.03, .3 * z.sim)));
}
// 3 gerçek İsviçre kataloğu
const csv = (f) => fs.readFileSync(f, 'utf8').trim().split('\n').slice(1).map(l => l.split(','));
const region = (name, ev, target, minMc) => {
  const t0 = Math.min(...ev.map(e => e.t)), t1 = Math.max(...ev.map(e => e.t)), s = Date.now(), r = M.region(ev, { t0, t1, target, backTarget: target, horizons: [1, 7, 30, 365], minMc });
  console.log('\n' + name, 'olay', r.n, 'Mc', r.mc, 'b', r.b.toFixed(2), '±', r.sb.toFixed(2), 'Fano', r.poisson.fano.toFixed(1), 'süre', Date.now() - s, 'ms');
  console.log('   kümelenme', JSON.stringify(r.cluster)); console.log('   ETAS', r.etas.ok, r.etas.n, 'Mc', r.etas.mc, 'n=' + (r.etas.br || 0).toFixed(2), JSON.stringify(r.etas.th), 'dAIC', (r.etas.dAIC || 0).toFixed(0));
  r.poisson.probs.forEach((p, i) => console.log('   ', p.h + 'g Poisson', p.p.toFixed(4), '[' + p.lo.toFixed(4), p.hi.toFixed(4) + ']', r.etas.ok ? 'ETAS ' + r.etas.probs[i].p.toFixed(4) + ' [' + r.etas.probs[i].lo.toFixed(4) + ' ' + r.etas.probs[i].hi.toFixed(4) + '] sim ' + r.etas.probs[i].sim : ''));
  r.back.forEach(b => console.log('   sınama', b.ok ? `${b.win}g hedef M${b.target} pencere ${b.nTest} olaylı ${b.nObs} BSS ${b.bss.toFixed(3)} kazanç ${b.gain.toFixed(4)} [${b.gainLo.toFixed(4)},${b.gainHi.toFixed(4)}] isabet ${b.hit.toFixed(2)} kaçan ${b.miss.toFixed(2)} yanlış alarm ${b.far.toFixed(2)} ort.tahmin ${b.meanF.toFixed(3)} gözlenen ${b.meanO.toFixed(3)}` : b.why)); return r;
};
if (process.argv[4]) { const ch = csv(process.argv[4]).map(c => ({ lat: +c[1], lon: +c[2], t: Date.parse(c[3].replace(' ', 'T').slice(0, 23) + 'Z'), mag: +c[4] })).filter(e => e.t > Date.parse('1984-01-01'));
const R1 = region('İsviçre (SED, 1984-2021, gerçek)', ch, 3.5); ok('İsviçre b değeri makul', R1.b > .7 && R1.b < 1.3); }
const gl = csv(process.argv[2]).map(c => ({ lon: +c[0], lat: +c[1], mag: Math.round(c[2] * 10) / 10, t: Date.UTC(+c[5], +c[4] - 1, +c[3], 12), dep: +c[6] }));
const jp = gl.filter(e => M.dist(e.lat, e.lon, 38, 143) < 600);
const R2 = region('Japonya açıkları (GCMT 1976-2013, gerçek)', jp, 6.5); ok('Japonya analizi tamam', R2.ok);
// 4 USGS örneği + eşleme
const u = JSON.parse(fs.readFileSync(process.argv[3])).features.map(f => ({ id: f.id, src: 'USGS', t: f.properties.time, mag: f.properties.mag, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] })).filter(e => e.mag >= 2);
const base = u.map(e => ({ ...e, sols: [e] })), rr = M.rng(3), pert = u.filter((_, i) => i % 2).map(e => ({ ...e, src: 'EMSC', t: e.t + (rr() - .5) * 6e3, lat: e.lat + (rr() - .5) * .1, lon: e.lon + (rr() - .5) * .1, mag: e.mag + (rr() - .5) * .4 }));
const as = M.associate(base, pert); const right = as.events.filter(e => e.sols.length === 2 && Math.abs(e.sols[0].t - e.sols[1].t) < 3100 && e.sols[1].id === e.sols[0].id).length;
ok('mükerrer eşleme', right / pert.length > .97 && as.added < pert.length * .03, `${right}/${pert.length} doğru, ${as.added} yeni`); ok('özgün çözümler korunuyor', as.events.every(e => e.sols.length >= 1 && e.sols.every(s => s.src)));
console.log(bad ? '\n' + bad + ' TEST KALDI' : '\nTÜM TESTLER GEÇTİ'); process.exit(bad ? 1 : 0);
