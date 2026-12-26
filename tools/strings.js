/* JS kaynaklarındaki metin parçalarını bulur (tırnaklı dizeler ve şablon parçaları). */
const fs = require('fs');
function scan(src) { const out = []; let i = 0; const n = src.length;
  function code(end) { let prev = ''; while (i < n) { const c = src[i]; if (end && c === '}') { i++; return; } if (c === '{') { i++; code(true); prev = '}'; continue; }
      if (src.startsWith('/*', i)) { i = src.indexOf('*/', i) + 2; continue; } if (src.startsWith('//', i)) { i = src.indexOf('\n', i); if (i < 0) i = n; continue; }
      if (c === "'" || c === '"') { const s = i++; while (src[i] !== c) i += src[i] === '\\' ? 2 : 1; i++; out.push({ k: 'Q', s, e: i, t: src.slice(s + 1, i - 1) }); prev = 'x'; continue; }
      if (c === '`') { tpl(); prev = 'x'; continue; }
      if (c === '/' && !/[\w)\]}x$]/.test(prev)) { i++; let cl = false; while (src[i] !== '/' || cl) { if (src[i] === '\\') i++; else if (src[i] === '[') cl = true; else if (src[i] === ']') cl = false; i++; } i++; while (/[a-z]/.test(src[i])) i++; prev = 'x'; continue; }
      if (!/\s/.test(c)) prev = c; else if (/\b(return|typeof)$/.test(src.slice(Math.max(0, i - 7), i))) prev = ''; i++; } }
  function tpl() { i++; let s = i; for (;;) { if (src[i] === '\\') { i += 2; continue; } if (src[i] === '`') { if (i > s) out.push({ k: 'T', s, e: i, t: src.slice(s, i) }); i++; return; } if (src.startsWith('${', i)) { if (i > s) out.push({ k: 'T', s, e: i, t: src.slice(s, i) }); i += 2; code(true); s = i; continue; } i++; } }
  code(false); return out.sort((a, b) => a.s - b.s); }
module.exports = scan;
if (require.main === module) for (const f of process.argv.slice(2)) { const L = scan(fs.readFileSync(f, 'utf8')); console.log('## ' + f); L.forEach((x, k) => { const v = x.t.replace(/<[^>]*>/g, m => (m.match(/(aria-label|placeholder|label)="([^"]*)/g) || []).join(' ')).replace(/&\w+;/g, ' '); if (!/[a-zçğıöşü]{2}/i.test(v)) return; const tr = /[çğıöşüÇĞİÖŞÜ’–]/.test(v), q = /^[\w.#:\/\-\[\]=,()'"%&?;*$+|!]*$/.test(v.trim()); if (!tr && q && x.k === 'Q') { if (/^[a-z0-9_.#:\/\-\[\]=,()]*$/i.test(v.trim()) && !/^[A-Z][a-z]+$/.test(v.trim())) return; } console.log(k + (x.k === 'Q' ? "'" : '`') + x.t.replace(/\n/g, '\\n')); }); }
