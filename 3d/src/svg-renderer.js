/* SVG-Renderer des Leywielder-Tabletts (3d/CONTRACT.md, Abschnitte 3 bis 7). Agent A.
   Klassisches Skript. Trägt LeyRenderers.svg ein. Zeichnet nur die Scheibe samt Platte und meldet Bedienung
   als Ereignisse; entscheidet nie, ob eine Stellung gilt. Sieht keine Variable aus script.js, alles kommt
   aus der Ansicht (TabletView). Das Aussehen kommt aus dem CSS in part_head.html (Klassen wie heute).
   Herausgelöst aus renderTablet, tRingSvg, tScaleSvg, tSigil, tBindRing, tUnfold, tReconfigure,
   tTurnSide (Drehteil), tMarkOn, tDials (Eckmonde), tCenter und dem SVG-Teil von tResult. */
(function(){
'use strict';
window.LeyRenderers = window.LeyRenderers || {};

const TC = 380, NS = 'http://www.w3.org/2000/svg';
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const tPol = (r, a) => [TC + r * Math.sin(a * Math.PI / 180), TC - r * Math.cos(a * Math.PI / 180)];
function tArc(r0, r1, a0, a1){
  const [x0, y0] = tPol(r1, a0), [x1, y1] = tPol(r1, a1), [x2, y2] = tPol(r0, a1), [x3, y3] = tPol(r0, a0), big = a1 - a0 > 180 ? 1 : 0;
  return `M${x0},${y0} A${r1},${r1} 0 ${big} 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 ${big} 0 ${x3},${y3} Z`;
}
// kürzester Weg vom fortlaufenden Winkel cur zur Raste want
const near = (cur, want) => cur === undefined ? want : cur + ((((want - cur) % 360) + 540) % 360 - 180);
const T_CORNERS = [[86, 104], [674, 104], [86, 656], [674, 656]];

function ringSvg(ring, i, ang){
  const r0 = ring.r0, r1 = ring.r1, n = ring.items.length, step = 360 / n, mid = (r0 + r1) / 2;
  const w = r1 - r0, thin = ring.thin;
  let s = `<g class="tring w${i} k-${ring.key} ${ring.measure ? 'measure' : ''} ${ring.locked ? 'locked' : ''} ${ring.prop ? 'prop' : ''}" data-ring="${ring.key}" data-n="${n}" style="transform:rotate(${ang || 0}deg)">`;
  s += `<circle cx="${TC}" cy="${TC}" r="${r1}" class="tband b${i}"/><circle cx="${TC}" cy="${TC}" r="${r0}" class="tedge"/>`;
  ring.items.forEach((it, k) => {
    const a = k * step, a0 = a - step / 2, a1 = a + step / 2;
    const [gx, gy] = tPol(thin ? mid : r0 + w * .66, a), pid = `tp-${ring.key}-${k}`, lr = ring.labelOnly ? mid - 3 : r0 + w * .2;
    const [mx, my] = tPol(r1 - 4, a);
    const [lx0, ly0] = tPol(lr, a - step / 2 + 2), [lx1, ly1] = tPol(lr, a + step / 2 - 2);
    s += `<g class="tsec ${it.sealed ? 'sealed' : ''}" data-id="${esc(it.id)}" data-k="${k}">
      <path d="${tArc(r0, r1, a0, a1)}" class="tsecbg"/>
      <line x1="${tPol(r0, a0)[0]}" y1="${tPol(r0, a0)[1]}" x2="${tPol(r1, a0)[0]}" y2="${tPol(r1, a0)[1]}" class="tdiv"/>
      ${ring.labelOnly ? '' : `<text x="${gx}" y="${gy}" transform="rotate(${a} ${gx} ${gy})" class="tg g">${esc(it.glyph)}</text>`}
      <path id="${pid}" d="M${lx0},${ly0} A${lr},${lr} 0 0 1 ${lx1},${ly1}" fill="none"/>
      ${thin ? '' : `<text class="tl"><textPath href="#${pid}" startOffset="50%">${esc(it.short)}</textPath></text>`}
      ${ring.prop ? `<circle cx="${mx}" cy="${my}" r="2.8" class="tmk2"/>` : ''}
    </g>`;
  });
  return s + '</g>';
}
function scaleSvg(sc){
  const r0 = sc.r0, r1 = sc.r1; let s = `<circle cx="${TC}" cy="${TC}" r="${r1}" class="trim"/><circle cx="${TC}" cy="${TC}" r="${r0}" class="tedge"/>`;
  for (const t of sc.ticks){
    const a = t.angle, [x0, y0] = tPol(r0 + 2, a), [x1, y1] = tPol(r0 + (t.major ? 10 : 6), a);
    s += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" class="ttick${t.major ? ' maj' : ''}"/>`;
    if (t.major){ const [tx, ty] = tPol(r0 + 20, a); s += `<text x="${tx}" y="${ty}" transform="rotate(${a} ${tx} ${ty})" class="tnum">${esc(t.label)}</text>`; } }
  for (const m of sc.marks){
    const a = m.angle, [x0, y0] = tPol(r0 - 1, a), [x1, y1] = tPol(r1 - 2, a), [tx, ty] = tPol(r1 - 7, a);
    s += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" class="tmark"/><text x="${tx}" y="${ty}" transform="rotate(${a} ${tx} ${ty})" class="tmk">${esc(m.label)}</text>`; }
  // Mondsicheln im unteren, leeren Bogen
  for (const a of [170, 190]){ const [x, y] = tPol(r0 + 22, a);
    s += `<g transform="translate(${x} ${y}) rotate(${a + 180})" class="tmoon"><path d="M-7,-2 A8,8 0 0 0 7,-2 A6,6 0 0 1 -7,-2 Z"/></g>`; }
  return s;
}
function dialsSvg(){
  let h = '';
  T_CORNERS.forEach(([x, y]) => { h += `<g transform="translate(${x} ${y})" class="tmoon tidle"><path d="M-16,-5 A18,18 0 0 0 16,-5 A14,14 0 0 1 -16,-5 Z"/><circle r="2.2" cy="10"/></g>`; });
  return h;
}
function centerSvg(c, busy){
  const area = !!c.area, r0 = c.r0, r1 = c.r1, mid = (r0 + r1) / 2;
  let h = `<circle cx="${TC}" cy="${TC}" r="${r1}" class="tradb ${area ? 'live' : ''}"/>`;
  c.options.forEach((o, i) => {
    const v = o.v, a0 = i * 90 - 45 + 3, a1 = i * 90 + 45 - 3, on = area && v <= c.rad, sel = area && v === c.rad;
    const [lx0, ly0] = tPol(mid - 3, a0 + 4), [lx1, ly1] = tPol(mid - 3, a1 - 4), pid = 'trp' + v;
    h += `<g class="trad ${on ? 'on' : ''} ${sel ? 'sel' : ''}" ${area ? `data-trad="${v}" role="radio" aria-checked="${sel}" tabindex="0" aria-label="radius ${esc(o.label)}"${busy ? ' aria-disabled="true"' : ''}` : ''}>
      <path d="${tArc(r0, r1, a0, a1)}"/>
      <path id="${pid}" d="M${lx0},${ly0} A${mid - 3},${mid - 3} 0 0 1 ${lx1},${ly1}" fill="none" stroke="none"/>
      ${area ? `<text class="tradt"><textPath href="#${pid}" startOffset="50%">${esc(o.label)}</textPath></text>` : ''}</g>`;
  });
  h += `<g class="tself ${c.spare ? 'on' : ''}" data-tsp tabindex="0" role="switch" aria-checked="${!!c.spare}" aria-label="spare myself"${busy ? ' aria-disabled="true"' : ''}>
    <circle cx="${TC}" cy="${TC}" r="${c.pool}" class="tpool"/><circle cx="${TC}" cy="${TC}" r="${c.pool - 6}" class="tpool2"/>
    <g transform="translate(${TC} ${TC - 6}) scale(.68)" class="tsigil"><path d="M-32,-2 A32,32 0 0 0 32,-2 A40,40 0 0 1 -32,-2 Z"/>
      <path d="M-7,-19 A13,13 0 1 0 7,-19" fill="none" class="tsr"/><path d="M0,33 C-5,40 -5,46 0,47 C5,46 5,40 0,33 Z"/></g>
    <text x="${TC}" y="${TC + 34}" class="tselft">${esc(c.label)}</text></g>`;
  return h;
}
function discSvg(V, ang){
  const R = V.outerR, sc = V.scale, side = V.side;
  return `<svg viewBox="0 0 760 760" role="img" aria-label="The Leywielder tablet: turn the rings and the dials">
    <defs><radialGradient id="tglow"><stop offset="0" stop-color="#b9a4ff" stop-opacity=".55"/><stop offset="1" stop-color="#b9a4ff" stop-opacity="0"/></radialGradient>
      <filter id="tbl"><feGaussianBlur stdDeviation="2.2"/></filter>
      <linearGradient id="tmetal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f0ff"/><stop offset=".3" stop-color="#9c95b6"/><stop offset=".55" stop-color="#e2ddf2"/><stop offset=".8" stop-color="#6f6889"/><stop offset="1" stop-color="#cfc9e3"/></linearGradient>
      <radialGradient id="tboss" cx=".4" cy=".35"><stop offset="0" stop-color="#4a4166"/><stop offset=".7" stop-color="#241d33"/><stop offset="1" stop-color="#15111e"/></radialGradient>
      <filter id="tgrain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="3" stitchTiles="stitch" result="n"/>
        <feColorMatrix in="n" values="0 0 0 0 .3  0 0 0 0 .28  0 0 0 0 .38  0 0 0 .16 0" result="c"/><feComposite in="c" in2="SourceGraphic" operator="in"/></filter></defs>
    <rect x="3" y="3" width="754" height="754" rx="30" class="tbase"/>
    <rect x="3" y="3" width="754" height="754" rx="30" fill="#000" filter="url(#tgrain)" class="tgrain"/>
    <rect x="16" y="16" width="728" height="728" rx="20" class="tbase2"/>
    <text x="${TC}" y="46" class="tengr" id="tname"></text>
    <text x="${TC}" y="732" class="tengr tgold" id="tforcetxt"></text>
    <g id="tdials"></g>
    <circle cx="${TC}" cy="${TC}" r="298" class="tbody"/>
    <circle cx="${TC}" cy="${TC}" r="296" fill="#000" filter="url(#tgrain)" class="tgrain"/>
    ${scaleSvg(sc)}
    <g class="tbead" id="tbead"><circle cx="${TC}" cy="${TC - (sc.r0 + sc.r1) / 2 + 1}" r="9"/></g>
    ${V.rings.map((r, i) => ringSvg(r, i, ang[r.key])).reverse().join('')}
    <g id="tcenter"></g>
    <g class="tley" pointer-events="none">
      <line x1="${TC}" y1="${TC - 76}" x2="${TC}" y2="${TC - R - 2}" class="tlg" filter="url(#tbl)"/>
      <line x1="${TC}" y1="${TC - 76}" x2="${TC}" y2="${TC - R - 2}" class="tln"/>
    </g>
    <g class="tsidegem" data-tsidetoggle tabindex="0" role="switch" aria-label="what the rings set: shall be or as it is">
      <path d="M${TC},${TC - R - 12} l9,9 l-9,11 l-9,-11 Z" class="tgem"/></g>
    <path id="tsidep1" d="M${tPol(290, -17)[0]},${tPol(290, -26)[1]} A290,290 0 0 1 ${tPol(290, -2)[0]},${tPol(290, -3)[1]}" fill="none"/>
    <path id="tsidep2" d="M${tPol(290, 2)[0]},${tPol(290, 3)[1]} A290,290 0 0 1 ${tPol(290, 17)[0]},${tPol(290, 26)[1]}" fill="none"/>
    <text class="tsidew ${side === 'then' ? 'on' : ''}" data-tside="then" tabindex="0" role="radio" aria-checked="${side === 'then'}"><textPath href="#tsidep1" startOffset="50%">SHALL BE</textPath></text>
    <text class="tsidew ${side === 'now' ? 'on' : ''}" data-tside="now" tabindex="0" role="radio" aria-checked="${side === 'now'}"><textPath href="#tsidep2" startOffset="50%">AS IT IS</textPath></text></svg>`;
}
// Gestalt der Ringe: ändert sie sich, muss neu gezeichnet werden
const struct = V => V.rings.map(r => [r.key, r.n, r.r0, r.r1, r.locked, r.measure, r.prop, r.thin, r.labelOnly, r.items.map(it => it.id + '|' + it.short + '|' + it.glyph + '|' + it.sealed).join('/')].join(':')).join(';') + '#' + V.outerR;

LeyRenderers.svg = function(layerEl, opts){
  const onEvent = (opts && opts.onEvent) || (() => {});
  const root = document.createElement('div'); root.className = 'tsvg'; layerEl.appendChild(root);
  let V = null, svg = null, shape = '', dead = false;
  const ang = {};                // fortlaufender Winkel je Ring (Grad), gehört dem Renderer
  let drag = null;               // {key, g, ...} solange der Nutzer zieht
  let anim = null;               // laufende Bewegung {change, timers}
  const emit = (t, d) => { if (!dead) onEvent(t, d); };

  /* --- Bewegungen: jede endet mit genau einem anim done --- */
  function animStart(change){ anim = {change, timers:[]}; return anim; }
  function animAt(a, fn, ms){ a.timers.push(setTimeout(() => { if (!dead && anim === a) fn(); }, ms)); }
  function animEnd(a){ if (anim !== a) return; a.timers.forEach(clearTimeout); anim = null; emit('anim', {change:a.change, done:true}); }
  function animAbort(){
    // ein neues show bricht ab: die alte Bewegung meldet sich noch fertig, aber erst nach diesem show
    const a = anim; if (!a) return; a.timers.forEach(clearTimeout); anim = null;
    if (a.cleanup) a.cleanup();
    setTimeout(() => emit('anim', {change:a.change, done:true}), 0);
  }
  function doneNow(change){ setTimeout(() => emit('anim', {change, done:true}), 0); }

  const $$ = sel => svg ? [...svg.querySelectorAll(sel)] : [];
  const ringEl = key => svg && svg.querySelector(`.tring[data-ring="${key}"]`);
  const ringOf = key => V.rings.find(r => r.key === key);
  const want = r => -r.sel * 360 / r.items.length;

  /* --- Fokus über Neuzeichnen halten --- */
  function focusKey(){
    const ae = document.activeElement; if (!ae || !root.contains(ae)) return null;
    const t = ae.closest('[data-ring],[data-tsp],[data-trad],[data-tside],[data-tsidetoggle]'); if (!t) return null;
    if (t.dataset.ring) return `.tring[data-ring="${t.dataset.ring}"]`;
    if (t.hasAttribute('data-tsp')) return '[data-tsp]';
    if (t.dataset.trad) return `[data-trad="${t.dataset.trad}"]`;
    if (t.dataset.tside) return `[data-tside="${t.dataset.tside}"]`;
    return '[data-tsidetoggle]';
  }
  function refocus(sel){ if (!sel || !svg) return; const el = svg.querySelector(sel); if (el && el.getAttribute('tabindex') !== null) el.focus({preventScroll:true}); }

  /* --- Zeichnen --- */
  function build(){
    // alles neu, ohne Animation (heute renderTablet)
    const fk = focusKey();
    if (drag){ try { drag.g.releasePointerCapture(drag.pid); } catch(e) {} drag = null; }
    V.rings.forEach(r => { ang[r.key] = near(ang[r.key], want(r)); });
    root.innerHTML = discSvg(V, ang);
    svg = root.querySelector('svg'); shape = struct(V);
    $$('.tring').forEach(bindRing);
    svg.querySelector('#tdials').innerHTML = dialsSvg();
    applyValues(true);
    refocus(fk);
  }
  function applyValues(fresh){
    // Werte ohne Bewegung der Ringe: Marken, Mitte, Perle, Name, Kraftzeile, Seite, busy
    root.classList.toggle('tnow', V.side === 'now');
    root.classList.toggle('tbusy', !!V.busy);
    root.classList.toggle('treduce', !!V.reduceMotion);
    marks(); center(); result(fresh); sideWords(); busyAria();
  }
  function marks(){
    $$('.tring').forEach(g => { const r = ringOf(g.dataset.ring); if (!r) return;
      g.querySelectorAll('.tsec').forEach(s => { const k = +s.dataset.k; s.classList.toggle('on', k === r.sel); s.classList.toggle('other', r.other !== null && r.other !== undefined && k === r.other); });
      if (!r.locked){ g.setAttribute('aria-valuenow', r.sel); g.setAttribute('aria-valuetext', (r.items[r.sel] || {}).name || ''); } });
  }
  function center(){
    const c = svg.querySelector('#tcenter'), fk = focusKey();
    const inside = fk && (fk === '[data-tsp]' || fk.startsWith('[data-trad'));
    c.innerHTML = centerSvg(V.center, !!V.busy);
    if (inside) refocus(fk);
  }
  function result(fresh){
    const bead = svg.querySelector('#tbead');
    if (fresh === 'still'){ bead.style.transition = 'none'; bead.style.transform = `rotate(${V.force.angle}deg)`; void bead.getBoundingClientRect(); bead.style.transition = ''; }
    else bead.style.transform = `rotate(${V.force.angle}deg)`;
    svg.querySelector('#tname').textContent = V.plate.name;
    svg.querySelector('#tforcetxt').textContent = V.force.label;
  }
  function sideWords(){
    $$('.tsidew').forEach(t => { const on = t.dataset.tside === V.side; t.classList.toggle('on', on); t.setAttribute('aria-checked', on); });
  }
  function busyAria(){
    $$('.tring[tabindex],[data-tsp],[data-trad],[data-tside],[data-tsidetoggle]').forEach(el => {
      if (V.busy) el.setAttribute('aria-disabled', 'true'); else el.removeAttribute('aria-disabled'); });
  }
  function turn(g, a){ g.style.transform = `rotate(${a}deg)`; }
  function ringsTo(opt){
    // alle Ringe auf sel (außer dem gerade gezogenen); opt.still: ohne Übergang
    V.rings.forEach(r => {
      if (drag && drag.key === r.key) return;
      const g = ringEl(r.key); if (!g) return;
      const a = near(ang[r.key], want(r)); if (a === ang[r.key] && g.style.transform === `rotate(${a}deg)`) return;
      ang[r.key] = a;
      if (opt && opt.still){ g.style.transition = 'none'; turn(g, a); void g.getBoundingClientRect(); g.style.transition = ''; }
      else turn(g, a);
    });
  }

  /* --- Änderungen --- */
  function doSelect(){
    // Ringe rasten ein (CSS .tring .32s mit Überschwinger), Perle gleitet (CSS .tbead .7s)
    ringsTo(); applyValues(false);
    if (V.reduceMotion) return doneNow('select');
    const a = animStart('select'); animAt(a, () => animEnd(a), 700);
  }
  function doSide(){
    // alle prop-Ringe gemeinsam, 0,6 s
    const gs = [];
    V.rings.forEach(r => {
      if (drag && drag.key === r.key) return;
      const g = ringEl(r.key); if (!g) return;
      const a = near(ang[r.key], want(r)); ang[r.key] = a;
      if (r.prop && !V.reduceMotion){ g.style.transition = 'transform .6s cubic-bezier(.3,1.25,.5,1)'; gs.push(g); }
      turn(g, a);
    });
    applyValues(false);
    if (V.reduceMotion) return doneNow('side');
    const a = animStart('side');
    a.cleanup = () => gs.forEach(g => { g.style.transition = ''; });
    animAt(a, () => { a.cleanup(); animEnd(a); }, 650);
  }
  function doUnfold(){
    // heute tUnfold: alte Lage merken, neu zeichnen, dann gleiten
    const before = {}, gone = [];
    const keep = new Set(V.rings.map(r => r.key));
    $$('.tring').forEach(g => { const k = g.dataset.ring, b = g.dataset.r0 !== undefined ? [+g.dataset.r0, +g.dataset.r1] : null;
      if (b) before[k] = b; if (!keep.has(k)) gone.push(g); });
    build();
    if (V.reduceMotion) return doneNow('unfold');
    const gs = $$('.tring');
    gs.forEach(g => { const key = g.dataset.ring, r = ringOf(key), a = ang[key] || 0; g.style.transition = 'none';
      if (before[key]) g.style.transform = `rotate(${a}deg) scale(${(before[key][0] + before[key][1]) / (r.r0 + r.r1)})`;
      else { g.style.transform = `rotate(${a - 40}deg) scale(.9)`; g.style.opacity = '0'; } });
    // wegfallende Ringe verblassen an ihrem Platz
    const ref = svg.querySelector('.tring');     // unter allen Ringen, damit ihr Band die neuen nicht verdeckt
    gone.forEach(g => { g.removeAttribute('tabindex'); g.removeAttribute('role'); g.setAttribute('aria-hidden', 'true'); g.classList.add('tgone');
      g.style.pointerEvents = 'none'; g.style.transition = 'none'; g.style.opacity = '1'; svg.insertBefore(g, ref); });
    void svg.getBoundingClientRect();
    gs.forEach(g => { const a = ang[g.dataset.ring] || 0; g.style.transition = 'transform .55s cubic-bezier(.3,1.25,.5,1), opacity .4s';
      g.style.transform = `rotate(${a}deg)`; g.style.opacity = ''; });
    gone.forEach(g => { g.style.transition = 'opacity .4s'; g.style.opacity = '0'; });
    const a = animStart('unfold');
    a.cleanup = () => { gs.forEach(g => { g.style.transition = ''; g.style.opacity = ''; }); gone.forEach(g => g.remove()); };
    animAt(a, () => { a.cleanup(); animEnd(a); }, 600);
  }
  function doReconfigure(){
    // heute tReconfigure: äußere Scheiben drehen weg und sinken ein, dann kommen die neuen gegenläufig hoch
    root.classList.toggle('tbusy', !!V.busy); busyAria();
    if (V.reduceMotion){ build(); return doneNow('reconfigure'); }
    const outer = () => $$('.tring').filter(g => !['form', 'dur', 'kind'].includes(g.dataset.ring));
    outer().forEach((g, i) => {
      const a0 = ang[g.dataset.ring] || 0;
      g.style.transition = `transform ${.42 + i * .1}s cubic-bezier(.5,0,.9,.5), opacity ${.42 + i * .1}s ease-in`;
      g.style.transform = `rotate(${a0 + (i ? -160 : 200)}deg) scale(${i ? .9 : .82})`; g.style.opacity = '.12';
    });
    const a = animStart('reconfigure');
    let gs = [];
    a.cleanup = () => { gs.forEach(g => { g.style.transition = ''; g.style.opacity = ''; }); };
    animAt(a, () => {
      build();                              // mit der neuesten Ansicht
      gs = outer();
      gs.forEach((g, i) => {
        const a1 = ang[g.dataset.ring] || 0;
        g.style.transition = 'none'; g.style.transform = `rotate(${a1 + (i ? 170 : -210)}deg) scale(${i ? .9 : .82})`; g.style.opacity = '.12';
      });
      void svg.getBoundingClientRect();
      // gestaffelt wie heute (160 ms), aber so eng, dass alles nach 1,6 s steht (Vertrag Abschnitt 5)
      const stag = gs.length > 1 ? Math.min(160, 280 / (gs.length - 1)) : 160;
      gs.forEach((g, i) => {
        const a1 = ang[g.dataset.ring] || 0;
        animAt(a, () => {
          g.style.transition = 'transform .7s cubic-bezier(.25,1.35,.45,1), opacity .45s ease-out';
          g.style.transform = `rotate(${a1}deg) scale(1)`; g.style.opacity = '1';
        }, 60 + i * stag);
      });
    }, 560);
    animAt(a, () => { a.cleanup(); animEnd(a); }, 1600);
  }
  function doState(){
    // Werte setzen, Ringe sofort auf sel; eine laufende Bewegung läuft weiter (sie zielt schon auf sel)
    if (anim && anim.change === 'reconfigure'){ root.classList.toggle('tbusy', !!V.busy); busyAria(); return; }
    if (struct(V) !== shape){ animAbort(); build(); return; }
    if (!anim) ringsTo({still:true});
    applyValues(anim ? false : 'still');
  }

  function show(view, change){
    if (dead) return;
    V = view;
    if (!svg || change === 'init'){ animAbort(); build(); if (change !== 'init' && change !== 'state') doneNow(change); return; }
    if (change === 'state') return doState();
    animAbort();
    if (change === 'unfold') return doUnfold();
    if (change === 'reconfigure') return doReconfigure();
    // select und side: hat sich die Gestalt geändert, neu zeichnen (sollte nicht vorkommen)
    if (struct(V) !== shape){ build(); return doneNow(change); }
    if (change === 'side') return doSide();
    return doSelect();
  }

  /* --- Bedienung --- */
  function bindRing(g){
    const r = ringOf(g.dataset.ring);
    g.dataset.r0 = r.r0; g.dataset.r1 = r.r1;
    if (r.locked) return;
    const key = r.key, n = r.items.length, step = 360 / n;
    const angAt = e => { const b = svg.getBoundingClientRect(), x = (e.clientX - b.left) * 760 / b.width - TC, y = (e.clientY - b.top) * 760 / b.height - TC;
      return Math.atan2(x, -y) * 180 / Math.PI; };
    g.addEventListener('pointerdown', e => {
      if (V.busy) return;
      const sec0 = e.target.closest('.tsec');
      drag = {key, g, pid:e.pointerId, a0:angAt(e), r0:ang[key], moved:0, last:Math.round(-ang[key] / step), k0:sec0 ? +sec0.dataset.k : null};
      g.setPointerCapture(e.pointerId); g.classList.add('drag'); });
    g.addEventListener('pointermove', e => { if (!drag || drag.g !== g) return;
      let d = angAt(e) - drag.a0; d = ((d + 540) % 360) - 180; drag.moved = Math.max(drag.moved, Math.abs(d));
      ang[key] = drag.r0 + d; turn(g, ang[key]);
      const k = Math.round(-ang[key] / step); if (k !== drag.last){ drag.last = k; emit('detent', {key, hi:false}); } });
    const end = () => { if (!drag || drag.g !== g) return; g.classList.remove('drag');
      const dr = drag; drag = null; let k;
      if (dr.moved < 3){ if (dr.k0 === null) return; k = dr.k0; ang[key] = near(dr.r0, -k * step); }
      else { k = Math.round(-ang[key] / step); ang[key] = -k * step; }
      k = ((k % n) + n) % n; turn(g, ang[key]);
      if (V.busy){ ringsTo(); return; }
      if (dr.moved >= 3){ emit('detent', {key, hi:true}); emit('ring', {key, k, via:'drag'}); }
      else emit('ring', {key, k, via:'tap'}); };
    g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
    // Tastatur: der Ring ist fokussierbar, Pfeile drehen ihn
    g.setAttribute('tabindex', '0'); g.setAttribute('role', 'slider'); g.setAttribute('aria-label', r.label);
    g.setAttribute('aria-valuemin', 0); g.setAttribute('aria-valuemax', n - 1);
    g.addEventListener('keydown', e => {
      const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0; if (!d) return;
      e.preventDefault(); if (V.busy) return;
      const cur = ringOf(key); if (!cur) return;
      const nk = ((cur.sel + d) % n + n) % n; ang[key] -= d * step; turn(g, ang[key]);
      emit('ring', {key, k:nk, via:'key'}); });
  }
  const hit = e => e.target.closest && e.target.closest('[data-tsp],[data-trad],[data-tside],[data-tsidetoggle]');
  function act(t){
    if (V.busy) return;
    if (t.hasAttribute('data-tsp')) emit('center', {});
    else if (t.dataset.trad) emit('radius', {v:+t.dataset.trad});
    else if (t.dataset.tside) emit('side', {side:t.dataset.tside});
    else emit('side', {});
  }
  const onClick = e => { const t = hit(e); if (t) act(t); };
  const onKey = e => { if (e.key !== 'Enter' && e.key !== ' ') return; const t = hit(e); if (!t) return; e.preventDefault(); act(t); };
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);

  return {
    ready: Promise.resolve(),
    show,
    destroy(){
      dead = true;
      if (anim){ anim.timers.forEach(clearTimeout); anim = null; }
      root.removeEventListener('click', onClick); root.removeEventListener('keydown', onKey);
      drag = null; svg = null;
      while (layerEl.firstChild) layerEl.removeChild(layerEl.firstChild);
    }
  };
};
})();
