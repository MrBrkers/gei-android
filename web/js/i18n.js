/* Language. English is the default, Turkish the second language. Every text in the code is written as
   ($en ? 'English' : 'Türkçe'), so both versions sit side by side. */
(function () {
  'use strict';
  let l = null; try { l = localStorage.getItem('gei.lang'); } catch (e) { }
  window.$en = l !== 'tr'; window.GEI_LOC = $en ? 'en-GB' : 'tr-TR';
  window.GEI_setLang = v => { try { localStorage.setItem('gei.lang', v); } catch (e) { } location.reload(); };
  document.documentElement.lang = $en ? 'en' : 'tr'; if ($en) return;
  const T = { map: 'Harita', bLang: 'Switch to English', bLayers: 'Katmanlar', bSources: 'Veri kaynakları', play: 'Oynat', drum: 'Zaman şeridi: sürükleyerek geçmişe git', sclose: 'Kapat', chips: 'Zaman aralığı', ov: 'Dünya haritası' };
  document.title = 'GEI – Küresel Deprem İzleme'; for (const k in T) { const e = document.getElementById(k); if (e) e.setAttribute('aria-label', T[k]); }
  document.getElementById('reset').textContent = 'Tümü'; document.getElementById('bLang').textContent = 'EN';
})();
