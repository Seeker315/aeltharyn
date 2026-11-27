// Lädt den three-Renderer, wenn er gelten soll (CONTRACT.md Abschnitt 14). Orchestrator.
// SVG läuft schon (die Steuerung startet mit leyUseRenderer('svg')); three ersetzt es erst, wenn es bereit ist.
const q = new URLSearchParams(location.search).get('r');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const gl2 = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } })();
const want = q !== 'svg' && (q === 'three' || (gl2 && !reduce));

async function start() {
  if (!want) return;
  if (!gl2) { console.warn('three: kein WebGL2, SVG bleibt'); return; }
  if (typeof window.leyUseRenderer !== 'function') { console.warn('three: Steuerung ohne leyUseRenderer, SVG bleibt'); return; }
  let timer;
  const ac = new AbortController();   // nach dem Zeitlimit darf three nicht mehr nachträglich einwechseln
  const limit = new Promise((_, rej) => { timer = setTimeout(() => { ac.abort(); rej(new Error('Zeitlimit 8 s')); }, 8000); });
  try {
    await Promise.race([import('./three-renderer.js'), limit]);
    if (!window.LeyRenderers || !window.LeyRenderers.three) throw new Error('LeyRenderers.three fehlt nach dem Laden');
    await Promise.race([window.leyUseRenderer('three', {signal: ac.signal}), limit]);
  } catch (e) {
    console.warn('three nicht geladen, SVG bleibt:', e && e.message ? e.message : e);
  } finally { clearTimeout(timer); }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
