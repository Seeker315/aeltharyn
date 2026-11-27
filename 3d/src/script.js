{
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---------- Die Zeichen und ihre Bedeutung ---------- */
const DENS = '○◔◑◕●';
const DENS_TXT = ['scattered', 'a little gathered', 'half gathered', 'nearly gathered', 'fully gathered'];
const FERM = '𝄐';                         // U+1D110, zwei UTF-16-Zeichen lang
const SINGLE = {'˄':'WARM','˅':'COOL','~':'MOVE','⌒':'HAND','◆':'STORE','⊛':'WELL','‖':'END','∖':'NOT',
  '{':'LBRACE','}':'RBRACE',',':'COMMA','⌣':'BIND','⟨':'LWAKE','⟩':'RWAKE','←':'FROM','ψ':'PSI'};
const DOTTED = {'╲':'STEP','╱':'STEP','⊔':'AREA','<':'AREA','↺':'REPEAT','✦':'SPARK'};   // Zeichen, denen Punkte (Kerben) folgen
const NAMES = {RWAKE:'“⟩”', LBRACE:'“{”', RBRACE:'“}”'};
const LEHRLING = 30, MAGISTER = 2500, VANYR_PRO_MANA = 0.3, SCHRITT_JE_KERBE = 4;

const LEGEND = [['○ ◔ ◑ ◕ ●','how gathered it is'],['˄ ˅','warm, cool (doubled = twice over)'],['~','moving; without ~ still'],
  ['✦···','free force (spark), dots = amount gathered'],['ψ','tuning mark: here it is sounded with and read, nothing is moved'],
  ['─3×1→','stage: 3 beats at strength 1 = 3 vanyr'],['─1×½→','half strength (hollow dot under the stroke)'],['─3◇×1→','stage whose length depends on the place'],['⇒','stage held until it rests'],
  ['→╲···','ledge away from me, three notches (about four paces each)'],['→╱····','ledge toward me, four notches'],['→╲','ledge without notches: a leap'],
  ['→⊔··','basin: all around, radius two notches; costs × radius² on the whole working'],['→<···','wedge: a cone forward, three notches deep'],
  ['‖','end curled up: rests, holds itself afterwards'],['(no end)','end curled down: falls unheld'],
  [FERM,'fermata over an open end: held for as long as one holds'],[FERM + '···','held, three breaths'],
  ['↺···','backswing: begins again three times'],['↺···' + FERM,'three times again, while held'],
  ['∖{ }','what must not happen'],['⌒','the practitioner'],['⌣','binding: stays without holding (about ×10)'],
  ['⟨ ⟩','waking condition; at the start: sleeps; inside the formula: waking loop'],['← ◆','draw force from a store'],['⊛','share of the Well']];

const EXAMPLES = [
  ['Water', '○˄~ ─3◇×1→ ◑˄~ ─1×3→ ◕˅~ ─3×2⇒ ●˅ ‖ ∖{◑˄, ●˅˅, ⌒}'],
  ['Ice', '●˅ ─2◇×2⇒ ●˅˅ ‖ ∖{⌒}'],
  ['Candle', '˅ ─1×1→ ˄◑ ─1×1⇒ ˄● ‖ ∖{˄˄, ⌒}'],
  ['Frost Armor', '○˄~ ─3×1→ ◑˄~ ─1×3→ ◕˅~ ─2×3→ ●˅˅~ ─3×2⇒ ●˅˅ ‖ ∖{◑˄, ⌒}'],
  ['Blade', '◔ ─4×1→ ◑ ─2×2→ ● ⌣'],
  ['Flame blade', '⟨~●⟩ ─2×1→ ~● ─2×1→ ˄● ─2×2⇒ ˄●~ ‖ ∖{⌒} ⌣'],
  ['Broom', '↺ ⟨◔⟩ ─1×1→ ● ‖ ⌣ ← ◆'],
  ['Frost Nova', '○˄~ ─1×1→ ◑˄~ ─1×3⇒⊔·· ●˅˅ ‖ ∖{◑˄, ⌒}'],
  ['Blizzard', '○˄~ ─1×1→ ◑˄~ ─1×3→ ●˅˅ ─2×2→╲···⊔·· ●˅˅~ ↺···' + FERM + ' ∖{◑˄, ⌒}'],
  ['Arcane Missiles', '✦· ─1×½→ ✦·· ─1×4→ ✦··· ─2×2→╲··· ✦···~ ↺···' + FERM + ' ∖{⌒}'],
  ['Cold strike (draft)', '○˅~ ─2×1→ ◑˅~ ─1×2→ ◕˅˅~ ─1×3→╲··· ●˅˅~ ∖{⌒}'],
  ['Fetch and throw a stone (pattern)', '● ─1×1→╱·· ● ─2×2→╲··· ●~ ∖{⌒}'],
  ['Waking loop (pattern)', '◔ ─1×1→ ● ⟨~⟩ ─2×2→ ˄●~ ‖ ∖{⌒}'],
  ['Holding silence (pattern)', '◑~ ─2×1⇒ ◑ ' + FERM],
  ['Reading (draft)', 'ψ˄˄~ ─1×1→╱···· ψ˄˄~'],
];

function err(msg, pos){ const e = new Error(msg); e.pos = pos; return e; }

/* ---------- Schritt 0: Tastatur-Abkürzungen in echte Zeichen verwandeln ---------- */
function normalize(t){
  return t.replace(/️/g, '')
    .replace(/\^\./g, FERM)
    .replace(/=>/g, '⇒').replace(/->/g, '→').replace(/\|\|/g, '‖').replace(/\\/g, '∖')
    .replace(/-(?=\s*[\d½])/g, '─')
    .replace(/(\d|½|◇)\s*[xX*]\s*(?=[\d½])/g, '$1×')
    .replace(/(1\/2|0[.,]5)(?=\s*[→⇒])/g, '½')
    .replace(/([╲╱⊔<↺✦]|𝄐)([.·\s]*)/g, (m, c, d) => c + '·'.repeat((d.match(/[.·]/g) || []).length) + (/\s$/.test(d) ? ' ' : ''));
}

/* ---------- Schritt 1: Lexer. Text rein, Liste von Tokens raus ---------- */
const NUM = '(\\d+(?:[.,]\\d+)?½?|½)';
function num(s){ s = s.replace(',', '.'); if (s === '½') return 0.5; if (s.endsWith('½')) return parseFloat(s) + 0.5; return parseFloat(s); }
function lex(src){
  const toks = [];
  const arrowRe = new RegExp(`─\\s*${NUM}\\s*(◇?)\\s*×\\s*${NUM}\\s*(→|⇒)`, 'y');
  const dots = j => { let k = j; while (src[k] === '·') k++; return k; };
  let i = 0;
  while (i < src.length){
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '─'){                       // ein Pfeil ist ein zusammengesetztes Wort
      arrowRe.lastIndex = i;
      const m = arrowRe.exec(src);
      if (!m) throw err('Incomplete arrow. It needs the form ─beats×strength→', i);
      toks.push({t:'ARROW', beats:num(m[1]), keyed:!!m[2], str:num(m[3]), held:m[4]==='⇒', text:m[0], pos:i});
      i = arrowRe.lastIndex; continue;
    }
    if (src.startsWith(FERM, i)){           // Fermate, Kerben dahinter = Atemzüge
      const j = dots(i + 2); toks.push({t:'FERM', n:j - i - 2, text:src.slice(i, j), pos:i}); i = j; continue;
    }
    if (DOTTED[ch]){
      const j = dots(i + 1), n = j - i - 1, t = DOTTED[ch], tk = {t, n, text:src.slice(i, j), pos:i};
      if (t === 'STEP') tk.dir = ch === '╲' ? 'fort' : 'her';
      if (t === 'AREA') tk.kind = ch === '⊔' ? 'round' : 'cone';
      toks.push(tk); i = j; continue;
    }
    const d = DENS.indexOf(ch);
    if (d >= 0){ toks.push({t:'DENS', v:d, text:ch, pos:i}); i++; continue; }
    if (SINGLE[ch]){ toks.push({t:SINGLE[ch], text:ch, pos:i}); i++; continue; }
    if (ch === '½') throw err('½ belongs only in an arrow, e.g. ─1×½→', i);
    throw err(`The script does not know this sign: “${String.fromCodePoint(src.codePointAt(i))}”`, i);
  }
  return toks;
}

/* ---------- Schritt 2: Parser. Tokens rein, Baum raus ---------- */
const QUAL = ['DENS','WARM','COOL','MOVE','SPARK','PSI'];
const isQ = k => k && QUAL.includes(k.t);
function parse(toks){
  let p = 0;
  const peek = () => toks[p];
  const take = t => { const k = toks[p];
    if (!k || k.t !== t) throw err(`Missing here: ${NAMES[t] || t}`, k ? k.pos : null);
    p++; return k; };

  // Ein Zustand ist eine Gruppe von Eigenschaften, ihre Reihenfolge ist egal
  function state(){
    const k0 = peek();
    if (!isQ(k0)) throw err(k0 ? `A condition should stand here, not “${k0.text}”` : 'The formula ends where a condition should stand', k0 ? k0.pos : null);
    const s = {dens:null, warm:0, cool:0, move:false, spark:null, psi:false, text:''};
    while (isQ(peek())){
      const k = toks[p++]; s.text += k.text;
      if (k.t === 'DENS'){ if (s.dens !== null) throw err('Two density signs in one condition', k.pos); s.dens = k.v; }
      else if (k.t === 'SPARK'){ if (s.spark !== null) throw err('Two sparks in one condition', k.pos); s.spark = k.n; }
      else if (k.t === 'PSI'){ if (s.psi) throw err('ψ twice in one condition', k.pos); s.psi = true; }
      else if (k.t === 'WARM') s.warm++;
      else if (k.t === 'COOL') s.cool++;
      else { if (s.move) throw err('~ twice in one condition', k.pos); s.move = true; }
      if (s.spark !== null && s.dens !== null) throw err('Spark and bowl in one condition: free force is not a thing', k.pos);
    }
    return s;
  }
  const wakeCond = () => { take('LWAKE'); const s = state(); take('RWAKE'); return s; };

  const ast = {repeat:null, wake:null, start:null, stages:[], end:false, ferm:null, forbid:[], bind:false, source:null};
  if (peek()?.t === 'REPEAT'){ const k = toks[p++]; ast.repeat = {n:k.n, held:false, prefix:true}; }
  if (peek()?.t === 'LWAKE') ast.wake = wakeCond();
  // Folgt auf die Weck-Bedingung direkt ein Pfeil, ist sie zugleich der Anfang
  ast.start = (ast.wake && peek()?.t === 'ARROW') ? ast.wake : state();
  let areas = 0;
  for (;;){
    // Weck-Bedingung mitten in der Formel: die Linie schlingt sich, danach geht es erst weiter, wenn sie eintritt
    let wake = null;
    if (peek()?.t === 'LWAKE' && toks[p + 1] && toks.slice(p).findIndex(k => k.t === 'RWAKE') >= 0){
      const save = p; wake = wakeCond();
      if (peek()?.t !== 'ARROW'){ p = save; break; }
    }
    if (peek()?.t !== 'ARROW') break;
    const a = toks[p++]; let step = null, area = null;
    if (peek()?.t === 'STEP'){ const q = toks[p++]; step = {dir:q.dir, n:q.n}; }
    if (peek()?.t === 'AREA'){ const q = toks[p++]; area = {kind:q.kind, n:q.n};
      if (++areas > 1) throw err('Only one hollow (basin or wedge) per formula', q.pos); }
    if (peek()?.t === 'STEP') throw err('One ledge per stage. The next one needs a new stage.', peek().pos);
    ast.stages.push({beats:a.beats, keyed:a.keyed, str:a.str, held:a.held, step, area, wake, to:state()});
  }
  // Der Schwanz: Ende, Fermate, Wiederholung, Verbote, Bindung, Quelle, in beliebiger Reihenfolge
  while (p < toks.length){
    const k = toks[p];
    if (k.t === 'END'){ p++; ast.end = true; }
    else if (k.t === 'REPEAT'){
      p++; if (ast.repeat) throw err('↺ twice', k.pos);
      ast.repeat = {n:k.n, held:false, prefix:false};
      if (peek()?.t === 'FERM'){ const f = toks[p++]; if (f.n) throw err('Over the backswing the notches on ↺ count the repetitions, not those on the fermata: ↺···' + FERM, f.pos); ast.repeat.held = true; }
    }
    else if (k.t === 'FERM'){ p++; if (ast.ferm) throw err('Two fermatas', k.pos); ast.ferm = {n:k.n}; }
    else if (k.t === 'NOT'){
      p++; take('LBRACE');
      do {
        const q = peek();
        if (q && (q.t === 'HAND' || q.t === 'WELL')){ p++; ast.forbid.push({kind:q.t, text:q.text}); }
        else { const s = state(); ast.forbid.push({kind:'STATE', s, text:s.text}); }
      } while (peek()?.t === 'COMMA' && ++p);
      take('RBRACE');
    }
    else if (k.t === 'BIND'){ p++; ast.bind = true; }
    else if (k.t === 'FROM'){
      p++; const q = peek();
      if (q && (q.t === 'STORE' || q.t === 'WELL')){ p++; ast.source = q.t; }
      else throw err('After ← a source must follow: ◆ or ⊛', q ? q.pos : null);
    }
    else if (k.t === 'ARROW') throw err('A condition is missing before this arrow', k.pos);
    else if (k.t === 'STEP' || k.t === 'AREA') throw err('Ledge and hollow stand right after an arrow, e.g. ─2×2→╲···⊔··', k.pos);
    else if (k.t === 'LWAKE') throw err('A waking condition inside the formula needs an arrow after it', k.pos);
    else throw err(`“${k.text}” is in the wrong place here`, k.pos);
  }
  return ast;
}

/* ---------- Schritt 3: Interpreter. Baum rein, Kosten und Urteil raus ---------- */
const same = (a, b) => a.dens === b.dens && a.warm === b.warm && a.cool === b.cool && a.move === b.move && a.spark === b.spark && a.psi === b.psi;
const matches = (s, pat) => (pat.dens === null || s.dens === pat.dens) && (pat.spark === null || s.spark === pat.spark) && s.warm === pat.warm && s.cool === pat.cool && s.move === pat.move && s.psi === pat.psi;

function describe(s){
  const parts = [];
  if (s.psi) parts.push('sounded with (read), not moved');
  if (s.spark != null) parts.push('free force' + (s.spark ? `, amount ${s.spark}` : ''));
  if (s.dens !== null && s.dens !== undefined) parts.push(DENS_TXT[s.dens]);
  const w = ['', 'warm', 'very warm'][s.warm] || (s.warm ? `warmed ${s.warm} times` : '');
  const c = ['', 'cool', 'cooled twice over'][s.cool] || (s.cool ? `cooled ${s.cool} times` : '');
  if (w) parts.push(w); if (c) parts.push(c);
  if (!(s.psi && !s.move && s.dens == null && s.spark == null && !s.warm && !s.cool)) parts.push(s.move ? 'moving' : 'still');
  return parts.join(', ');
}
const AREA_TXT = {round:'Basin, all around', cone:'Wedge, forward'};

function run(ast, opt){
  const notes = [];
  const bad = m => notes.push(['bad', m]), warn = m => notes.push(['warn', m]), ok = m => notes.push(['ok', m]);
  const feld = opt.feld || 30, rate = opt.rate ?? 0.15;
  // Lage: jede Stufe von der Lage davor; Reichweite misst immer vom Wirkenden aus
  let pos = 0, far = 0;
  const stages = ast.stages.map((st, i) => {
    const beats = st.keyed ? st.beats * opt.key : st.beats;
    let cost = beats * st.str, reach = null, fade = 1;
    if (st.step && st.step.n){
      if (st.step.dir === 'fort'){ pos += st.step.n; reach = pos; } else { reach = pos + st.step.n; }
      far = Math.max(far, reach);
      const beyond = reach * SCHRITT_JE_KERBE - feld;
      if (beyond > 0){ fade = Math.pow(2, beyond / 3); cost *= fade; }
    }
    return {...st, beatsEff:beats, base:beats * st.str, cost, reach, fade};
  });
  const sum = stages.reduce((a, s) => a + s.cost, 0);
  const areaSt = stages.find(s => s.area);
  const r = areaSt ? Math.max(1, areaSt.area.n) : 1, areaF = areaSt ? r * r : 1;
  const work = sum * areaF;
  const rep = ast.repeat, reps = rep && rep.n ? rep.n : null;
  const holdN = ast.ferm ? ast.ferm.n : 0;
  const hold = ast.ferm && holdN ? rate * holdN : 0;
  const change = work * (reps || 1) + hold;

  if (!stages.length) warn('No stage. The formula describes a condition but moves nothing.');
  stages.forEach((st, i) => { if (st.held && i < stages.length - 1 && !st.area && !st.step) warn(`Stage ${i+1} is held with ⇒ but is not the last. Holding belongs only at the end.`); });
  const chain = [ast.start, ...stages.map(s => s.to)];
  chain.forEach((s, i) => { if (s.warm && s.cool) warn(`Condition ${i+1} is warm and cool at once.`); });
  for (let i = 1; i < chain.length; i++) if (same(chain[i-1], chain[i]) && !ast.stages[i-1].step && !ast.stages[i-1].area) warn(`Stage ${i} changes nothing: the same condition before and after. A costly blank.`);
  ast.forbid.filter(f => f.kind === 'STATE').forEach(f => {
    chain.forEach((s, i) => { if (matches(s, f.s)) bad(`<b>Forbidden condition reached:</b> ${i ? `after stage ${i}` : 'already at the start'} stands ${esc(s.text)}, but the formula forbids ${esc(f.text)}.`); });
  });
  if (chain.some(s => s.spark !== null) && !ast.forbid.some(f => f.kind === 'HAND')) warn('Free force without ∖{⌒}: otherwise it moves the practitioner too, and without order.');
  if (areaSt && !areaSt.area.n) warn('Hollow without notches: reckoned as radius 1.');
  stages.forEach((st, i) => { if (st.fade > 1) warn(`Stage ${i+1} reaches ${fmt(st.reach * SCHRITT_JE_KERBE)} paces, ${fmt(st.reach * SCHRITT_JE_KERBE - feld)} beyond the field (${fmt(feld)} paces). Every three paces beyond, the sending stage doubles: ×${fmt(st.fade)}.`); });
  if (rep && !rep.n && !rep.held && !ast.source) warn('↺ without a number and without a source: the practitioner pays for every pass himself and stands beside it until he falls over.');
  if (ast.ferm && ast.end) warn(`${FERM} and ‖ together: held, or holding itself? One or the other.`);
  if (ast.ferm && ast.bind) warn(`${FERM} and ⌣ together: what is bound needs no one to hold it.`);
  if (ast.ferm && rep) warn(`Fermata at the end and ↺: for a working that repeats while held, the fermata belongs on the backswing: ↺···${FERM}.`);
  if (ast.source === 'WELL') warn('Force from ⊛, the Well. Inexhaustible on paper. In practice the house has had none since the exile.');
  if (change > LEHRLING) warn(`${fmt(change)} vanyr: more than an apprentice has to spend (about ${LEHRLING}).`);
  if (stages.some(s => s.keyed) && opt.key !== 1) ok(`Key of the place ${fmt(opt.key)}: stages marked ◇ take ${fmt(opt.key)} times as long here as written.`);
  if (areaSt) ok(`${AREA_TXT[areaSt.area.kind]}, radius ${r} ${r === 1 ? 'notch' : 'notches'} (about ${r * SCHRITT_JE_KERBE} paces): the whole working ×${areaF}.`);
  if (reps) ok(`Backswing: begins ${reps} times${rep.held ? ', while held. If attention breaks, the rest do not come' : ''}.`);
  if (rep && !reps && rep.held) ok(`Begins again while held: ${fmt(work)} vanyr per pass.`);
  if (ast.ferm) ok(holdN ? `Held over ${holdN} breaths at ${fmt(rate)} vanyr: ${fmt(hold)} vanyr. Calmer breath holds longer for the same price.`
                         : `Held for as long as one holds: ${fmt(rate)} vanyr per breath, not in the total.`);
  if (ast.bind) ok(`Binding ⌣: staying costs about ten times the getting there, ${fmt(work*10)} vanyr, paid from the residue.`);
  if (!notes.some(n => n[0] === 'bad')) ok('<b>The formula holds together.</b> No forbidden condition is touched.');

  const binding = ast.bind ? work * 10 : 0;
  const passes = rep && ast.source === 'STORE' && work > 0 ? Math.floor(opt.store / work) : null;
  return {stages, sum, areaF, r, work, reps, hold, holdN, rate, change, binding, passes, notes, far};
}

const fmt = n => (Math.round(n * 100) / 100).toLocaleString('en-GB');


/* ---------- Zweite Schrift: die Leywielder-Notation ----------
   Gleiche Tokens, anderer Ausgang. So wie ein Compiler denselben Baum
   in zwei Maschinensprachen übersetzen kann. Nachbau von leynote.py. */
/*__GLYPHS__*/
const IMG = {};
const ready = Promise.all(Object.entries(GLYPHS).map(([k, src]) => new Promise(res => {
  const im = new Image(); im.onload = () => { IMG[k] = im; res(); }; im.onerror = res; im.src = src; })));
const LH = 280, MID = 160, BLUE = 'rgb(51,64,122)';
const DOTS = {0:[], 1:[[61,35]], 2:[[51,34],[71,34]], 3:[[43,32],[61,35],[79,32]], 4:[[36,30],[53,35],[70,35],[87,30]]};
const EXTRA = {LWAKE:['B01',.5], RWAKE:['B02',.5], BIND:['B03',.55], REPEAT:['B04',.5], STORE:['B05',.5], FROM:['B06',.55], WELL:['B07',.5],
  END:['A12',.8], NOT:['A13',.8], LBRACE:['A14',.75], RBRACE:['A15',.75], HAND:['A07',1]};

function piece(w, draw){ const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = LH;
  const g = c.getContext('2d'); g.fillStyle = BLUE; draw(g); return c; }
const disc = (g, x, y, r = 6) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };

/* ---------- Zustände als Glyphen ---------- */
function leyCondition(s){
  const B = IMG.BOWL, T = IMG.TAIL, R = IMG.RISE, H = IMG.HANG;
  // Keine Schale heißt: die Dichte ist nicht genannt (egal). Die leere Schale ist ○, locker.
  const bowl = s.dens !== null;
  const mode = (bowl && s.cool) ? (window.HOOK_MODE || HOOK_MODE) : 'stem';
  const hs = mode === 'short' ? 0.5 : mode === 'side' ? 0.62 : 1, hw = H.width * hs, hh = H.height * hs;
  if (!bowl && !s.warm){
    const top = MID - 34;
    // ohne Schale und ohne Wärme: Haken und Schweif auf der Grundlinie, wo sonst der Schalenboden wäre
    const kw = H.width * .62, kh = H.height * .62, base = top + B.height;
    return piece(Math.max(s.cool * 16 + (s.move ? T.width + 10 : kw) + 10, 40), g => {
      for (let i = 0; i < s.cool; i++) g.drawImage(H, 5 + i * 16, base - kh + 6, kw, kh);
      if (s.move) g.drawImage(T, 5 + s.cool * 16 + (s.cool ? 6 : 0), base - T.height - 6);
    });
  }
  const lx = mode === 'side' ? Math.round(s.cool * 16 + 4) : 0;   // Platz links für seitliche Haken
  const w = Math.max(lx + B.width + (s.move ? T.width - 14 : 0) + 10, 60), top = MID - 34;
  return piece(w, g => {
    if (mode === 'side'){
      for (let i = 0; i < s.cool; i++) g.drawImage(H, 2 + i * 16, top + B.height - hh + 6, hw, hh);
      g.translate(lx, 0);
    }
    if (bowl){ g.drawImage(B, 5, top); DOTS[s.dens || 0].forEach(([x, y]) => disc(g, 5 + x - 4, top + y - 4)); }
    const cx = 5 + B.width / 2;
    if (mode !== 'stem'){
      if (mode === 'short') for (let i = 0; i < s.cool; i++) g.drawImage(H, cx - (s.cool - 1) * 9 + i * 18 - hw / 2, top + B.height + 2, hw, hh);
      for (let i = 0; i < s.warm; i++) g.drawImage(R, cx - (s.warm - 1) * 14 + i * 28 - R.width / 2, top - R.height + (bowl ? 14 : 40));
      if (s.move) g.drawImage(T, 5 + B.width - 16, top - 4);
      return;
    }
    for (let i = 0; i < s.warm; i++) g.drawImage(R, cx - (s.warm - 1) * 14 + i * 28 - R.width / 2, top - R.height + (bowl ? 14 : 40));
    for (let i = 0; i < s.cool; i++) g.drawImage(H, cx - (s.cool - 1) * 14 + i * 28 - H.width / 2, top + B.height + 4);
    if (s.move) g.drawImage(T, 5 + B.width - 16, top - 4);
  });
}
// Freie Kraft: der Funke statt der Schale, die Punkte schräg rechts oben zählen die Menge
function leySpark(s){
  const F = NIMG.funke, T = IMG.TAIL, R = IMG.RISE, H = IMG.HANG;
  const n = s.spark || 0, top = MID + 34 - F.height, lx = s.cool ? Math.round(s.cool * 16 + 4) : 0;
  const kw = H.width * .62, kh = H.height * .62;
  const w = lx + Math.max(F.width, n ? 57 + (n - 1) * 11 + 6 : 0, s.move ? F.width - 6 + T.width : 0) + 12;
  return piece(w, g => {
    for (let i = 0; i < s.cool; i++) g.drawImage(H, 2 + i * 16, top + F.height - kh + 2, kw, kh);
    g.translate(lx, 0);
    g.drawImage(F, 5, top);
    for (let k = 0; k < n; k++) disc(g, 5 + 57 + k * 11, top + 8 + k * 10, 4.6);
    const cx = 5 + F.width / 2;
    for (let i = 0; i < s.warm; i++) g.drawImage(R, cx - (s.warm - 1) * 14 + i * 28 - R.width / 2, top - R.height + 6);
    if (s.move) g.drawImage(T, 5 + F.width - 8, top + F.height * 0.6);
  });
}
// Stimmzeichen: hier wird mitgeschwungen; trägt der Zustand noch Eigenschaften, stehen sie klein daneben (was gesucht wird)
function leyPsi(s){
  const P = NIMG.psi, rest = {...s, psi:false};
  const has = rest.dens !== null || rest.spark !== null || rest.warm || rest.cool || rest.move;
  const sm = has ? shrink(trimC(leyState(rest)), 0.6) : null, base = MID + 34;
  return piece(P.width + (sm ? sm.width + 6 : 0) + 10, g => {
    g.drawImage(P, 5, base - P.height + 14);
    if (sm) g.drawImage(sm, 5 + P.width + 4, base - sm.height);
  });
}
function leyState(s){
  if (s.psi) return leyPsi(s);
  if (s.spark !== null && s.spark !== undefined) return leySpark(s);
  return leyCondition(s);
}
// Stufenstrich: Kerben darüber zählen Schläge, Punkte darunter die Stärke; ein halber Schlag ist eine halbe Kerbe, halbe Stärke ein hohler Punkt
function leyStage(n, t, held){
  const base = held ? IMG.HELD : IMG.STROKE, sy = MID - 26, K = IMG.TICK, RG = NIMG.ring;
  const nf = Math.floor(n + 1e-9), nh = n - nf >= 0.5 - 1e-9, tf = Math.floor(t + 1e-9), th = t - tf >= 0.5 - 1e-9;
  return piece(Math.max(base.width + 10, 40 + (nf + nh) * 28 + 10, 50 + (tf + th) * 28 + 10), g => {
    g.drawImage(base, 5, held ? sy - 18 : sy);
    for (let i = 0; i < nf; i++) g.drawImage(K, 40 + i * 28, sy - K.height - 4);
    if (nh) g.drawImage(K, 40 + nf * 28 + 4, sy - K.height * 0.55 - 4, K.width * 0.55, K.height * 0.55);
    for (let i = 0; i < tf; i++) disc(g, 50 + i * 28, sy + 76);
    if (th) g.drawImage(RG, 50 + tf * 28 - RG.width / 2, sy + 76 - RG.height / 2);
  });
}
function leySingle(k, sc){ const im = IMG[k], w = im.width * sc, h = im.height * sc;
  return piece(w + 10, g => g.drawImage(im, 5, MID - h / 2, w, h)); }

/* ---------- Hausschrift als Partitur ----------
   Oben die Zustände, unten die Stufen, dazwischen die Linie.
   Wo der Ort wechselt, setzt die Linie ab (hinab = fort, hinauf = her),
   die Kerben davor zählen den Abstand. Eine Mulde in der Linie ist die Fläche
   (Wanne rundum, Keil nach vorn), die Kerben darüber den Radius. Hängt die Linie
   eine Schlinge nach unten, wartet das Werk dort auf seine Weck-Bedingung.
   Die Enden: Anfang oben sofort, unten schläft; Ende oben ruht, unten fällt,
   Knoten gebunden, Rückschwung von vorn (Kerben = wie oft), offen mit Fermate: gehalten. */
/*__LINE__*/
const LIMG = {};
const lineReady = Promise.all(Object.entries(LINE.img).map(([k, src]) => new Promise(res => {
  const im = new Image(); im.onload = () => { LIMG[k] = im; res(); }; im.onerror = res; im.src = src; })));
/*__NEWG__*/
const NIMG = {}, NM = NEWG.meta;
const newReady = Promise.all(Object.entries(NEWG.img).map(([k, src]) => new Promise(res => {
  const im = new Image(); im.onload = () => { NIMG[k] = im; res(); }; im.onerror = res; im.src = src; })));

function cnv(w, h){ const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
function trimC(c){
  const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 8){
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return cnv(1, 1);
  const o = cnv(x1 - x0 + 1, y1 - y0 + 1); o.getContext('2d').drawImage(c, -x0, -y0); return o;
}
function flipH(im){ const c = cnv(im.width, im.height), g = c.getContext('2d'); g.translate(im.width, 0); g.scale(-1, 1); g.drawImage(im, 0, 0); return c; }
function shrink(c, sc){ const o = cnv(Math.round(c.width * sc), Math.round(c.height * sc)); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); return o; }
function row(parts, gap = 4){            // Glyphen nebeneinander, gleiche Grundlinie (MID)
  const w = parts.reduce((a, p) => a + p.width + gap, 0), c = cnv(w, LH), g = c.getContext('2d'); let x = 0;
  parts.forEach(p => { g.drawImage(p, x, 0); x += p.width + gap; }); return trimC(c); }
const condBlock = s => shrink(row([leySingle('B01', .5), leyState(s), leySingle('B02', .5)]), 0.55);
const TICK_SC = 1.27, TW = 27; let HANG_DIP = 0.5; let HOOK_MODE = 'side';
function tickC(dir, sc = TICK_SC){ const t = IMG.TICK, c = cnv(t.width * sc, t.height * sc); c.getContext('2d').drawImage(t, 0, 0, c.width, c.height); return dir === 'her' ? flipH(c) : c; }

// Wo an den Enden eines Linienteils der Strich voll steht: erste Spalte (ab tl bzw. tr vom Rand),
// in der mindestens 8 Pixel deckend und zusammenhängend sind. Liefert Spalte, Ober- und Unterkante.
function edgesOf(im, tl, tr){
  const W = im.width, H = im.height, c = cnv(W, H), gg = c.getContext('2d'); gg.drawImage(im, 0, 0);
  const d = gg.getImageData(0, 0, W, H).data;
  const band = x => { let t = -1, b = -1, n = 0;
    for (let y = 0; y < H; y++) if (d[(y * W + x) * 4 + 3] > 110){ if (t < 0) t = y; b = y; n++; }
    return n >= 8 && b - t + 1 <= n + 2 ? {x, t, b:b + 1} : null; };
  const scan = (x, step) => { for (let k = 0; k < 40; k++){ const xx = x + k * step; if (xx < 0 || xx >= W) break; const r = band(xx); if (r) return r; } return null; };
  return {L:scan(tl, 1), R:scan(W - 1 - tr, -1)};
}

function partiturCanvas(ast){
  const chain = [ast.start, ...ast.stages.map(s => s.to)];
  const states = chain.map(s => trimC(leyState(s)));
  const stageG = ast.stages.map(s => {
    const p = leyStage(s.beats, s.str, s.held);
    if (!s.keyed) return trimC(p);
    const k = leySingle('A08', .5), c = cnv(p.width + k.width, LH), g = c.getContext('2d');
    g.drawImage(p, 0, 0); g.drawImage(k, p.width - 10, 20); return trimC(c);
  });
  const startDown = !!ast.wake, startCond = ast.wake && ast.wake !== ast.start ? condBlock(ast.wake) : null;
  const end = ast.repeat ? 'back' : ast.bind ? 'knot' : ast.ferm ? 'ferm' : ast.end ? 'up' : 'down';
  const DROP = NM.absatz.yR - NM.absatz.yL, tk = tickC('fort');

  // Unter die Linie, in die Zeile der Stufen: die Kraftquelle vorn, die Verbote hinten. Beide kleiner als die Stufen.
  const small = parts => parts.length ? shrink(row(parts), 0.62) : null;
  const fparts = [];
  if (ast.forbid.length){
    fparts.push(leySingle('A13', .8), leySingle('A14', .75));
    ast.forbid.forEach((f, i) => { if (i) fparts.push(piece(26, gg => disc(gg, 13, MID + 30)));
      fparts.push(f.kind === 'STATE' ? leyState(f.s) : leySingle(f.kind === 'HAND' ? 'A07' : 'B07', f.kind === 'HAND' ? 1 : .5)); });
    fparts.push(leySingle('A15', .75));
  }
  const fb = small(fparts);
  const sb = ast.source ? small([leySingle(ast.source === 'STORE' ? 'B05' : 'B07', .5), leySingle('B06', .55)]) : null;

  // --- 1. Anordnung entlang der Linie ---
  const zw = i => Math.max(states[i].width, 95);
  const feats = [], over = [], xs = [], lv = [], stX = [];
  const sbX = startDown ? 135 : 22;
  let lvl = 0, x = (startDown ? 104 : 84) + (sb ? Math.max(0, sb.width + sbX - 62) : 0), rowR = -1e9;
  if (startCond){ over.push({c:startCond, x, lvl:0}); x += startCond.width + 16; }
  for (let i = 0; i < chain.length; i++){
    if (i > 0){
      const s = ast.stages[i - 1], sg = stageG[i - 1];
      if (s.wake){                                   // Weck-Schleife, die Bedingung steht darüber
        const cb = condBlock(s.wake), w = Math.max(NM.schleife.w, cb.width) + 20;
        feats.push({type:'loop', x:x + (w - NM.schleife.w) / 2, w:NM.schleife.w, lvl});
        over.push({c:cb, x:x + (w - cb.width) / 2, lvl}); x += w; rowR = Math.max(rowR, x);
      }
      const plainNext = !s.step && !s.area, ov = plainNext ? 34 : 6;
      const L = Math.max(rowR + 36, xs[i - 1] + zw(i - 1) * 0.2);
      const gapEnd = Math.max(x + 26, L + sg.width - ov);
      stX.push({x:L, lvl}); rowR = L + sg.width; x = gapEnd;
      if (s.step){
        if (s.step.n){ over.push({ticks:s.step.n, dir:s.step.dir, x:x + 2, lvl}); x += s.step.n * TW + 12; }
        feats.push({type:'absatz', x, w:NM.absatz.w, lvl, dir:s.step.dir}); x += NM.absatz.w;
        lvl += s.step.dir === 'fort' ? 1 : -1; rowR = Math.max(rowR, x - 40);
      }
      if (s.area){
        const im = s.area.kind === 'round' ? 'wanne' : 'keil', w = NM[im].w;
        feats.push({type:'dip', x:x + 4, w, lvl, im});
        if (s.area.n) over.push({ticks:s.area.n, dir:'fort', x:x + 4 + w * (im === 'keil' ? 0.5 : 0.5) - s.area.n * TW / 2, lvl});
        x += w + 8; rowR = Math.max(rowR, x);
      }
      x += 10;
    }
    xs.push(x); lv.push(lvl); x += zw(i);
  }
  // --- Schwanz: Platz für Verbote, Fermate, Rückschwung ---
  const lastR = Math.max(rowR, ...chain.map((s, i) => s.cool && lv[i] === lvl ? xs[i] + states[i].width - 10 : 0));
  const fbX = fb ? Math.round(Math.max(lastR + 48, x - 20)) : 0;
  const holdBow = end === 'ferm' || (end === 'back' && ast.repeat.held);
  const fn = end === 'ferm' ? ast.ferm.n : 0;
  const bowW = Math.max(NM.bogen.w, fn ? fn * 20 + 60 : 0);
  let lineEnd;
  if (end === 'ferm') lineEnd = Math.max(x + bowW + 110, fb ? fbX + fb.width + 40 : 0);
  else if (end === 'back' || end === 'knot'){
    const ew = LINE.meta[end].w;
    lineEnd = Math.max(x + (holdBow ? bowW + 36 + ew : ew * 0.8), fb ? fbX + fb.width + ew * 0.6 : 0);
  } else lineEnd = Math.max(x + 84, fb ? fbX + fb.width + 70 : 0);

  // --- 2. Höhen ---
  const lvls = [0, ...lv, ...feats.map(f => f.lvl)], minL = Math.min(...lvls), maxL = Math.max(...lvls, lvl);
  const TOP = 320, Y = l => TOP + (l - minL) * DROP;
  const H = TOP + (maxL - minL) * DROP + 360, W = lineEnd + 300;
  const out = cnv(W, H), g = out.getContext('2d');
  const put = (im, px, py, jy) => g.drawImage(im, Math.round(px), Math.round(py - jy));
  const SM = NM.straight;
  const straight = (x0, x1, l) => { if (x1 - x0 > 0.5) g.drawImage(NIMG.straight, 0, 0, SM.w, SM.h, Math.round(x0), Math.round(Y(l) - SM.y), Math.ceil(x1 - x0) + 1, SM.h); };

  // --- 3. Die Linie ---
  // Jedes Teil wird an seinen Enden um ein Stück gekürzt (dort sitzen stumpfe Schnittkanten), und die
  // gerade Linie dazwischen wird als Fläche genau von Kante zu Kante gezogen: kein Absatz in der Strichstärke.
  g.fillStyle = BLUE;
  const join = (a, b) => { if (!a || !b || b.x - a.x < 0.5) return;
    g.beginPath(); g.moveTo(a.x - 1, a.t); g.lineTo(b.x + 1, b.t); g.lineTo(b.x + 1, b.b); g.lineTo(a.x - 1, a.b); g.closePath(); g.fill(); };
  const draw = (im, px, py, jy, tl = 14, tr = 14) => {
    const e = edgesOf(im, tl, tr), X = Math.round(px), Yt = Math.round(py - jy);
    const x0 = e.L ? e.L.x : 0, x1 = e.R ? e.R.x + 1 : im.width;
    g.drawImage(im, x0, 0, x1 - x0, im.height, X + x0, Yt, x1 - x0, im.height);
    const abs = q => q && {x:X + q.x, t:Yt + q.t, b:Yt + q.b};
    return {L:abs(e.L), R:abs(e.R)};
  };
  let prev;
  if (startDown) prev = draw(flipH(NIMG.curlR), 0, Y(0), NM.curlR.yL, 0, 14).R;
  else prev = draw(NIMG.curlL, 0, Y(0), NM.curlL.yR, 0, 14).R;
  feats.forEach(f => {
    let e;
    if (f.type === 'absatz') e = f.dir === 'fort' ? draw(NIMG.absatz, f.x, Y(f.lvl), NM.absatz.yL) : draw(flipH(NIMG.absatz), f.x, Y(f.lvl), NM.absatz.yR);
    else if (f.type === 'dip') e = draw(NIMG[f.im], f.x, Y(f.lvl), NM[f.im].yL);
    else e = draw(NIMG.schleife, f.x, Y(f.lvl), NM.schleife.yL);
    join(prev, e.L); prev = e.R;
  });
  const ye = Y(lvl);
  if (end === 'ferm'){
    const ox = lineEnd - NM.openEnd.w; join(prev, draw(NIMG.openEnd, ox, ye, NM.openEnd.yL, 14, 0).L);
    const bx = Math.max(xs[xs.length - 1] + zw(xs.length - 1) + 10, ox + 40 - bowW / 2);
    drawBow(bx, ye, fn);
  } else if (end === 'back' || end === 'knot'){
    const ep = LIMG[end], em = LINE.meta[end], ex = lineEnd - em.w;
    join(prev, draw(ep, ex, ye, em.yL, 14, 0).L);
    if (end === 'back'){
      if (holdBow) drawBow(ex - bowW - 6, ye, 0);
      const n = ast.repeat.n, rk = tickC('fort', 0.9);
      for (let k = 0; k < n; k++) g.drawImage(rk, Math.round(ex + em.w * 0.40 + k * 24), Math.round(ye - em.yL - rk.height - 8));
    }
  } else if (end === 'up'){
    const im = flipH(NIMG.curlL), ex = lineEnd - im.width; join(prev, draw(im, ex, ye, NM.curlL.yR, 14, 0).L);
  } else {
    const ex = lineEnd - NM.curlR.w; join(prev, draw(NIMG.curlR, ex, ye, NM.curlR.yL, 14, 0).L);
  }
  function drawBow(bx, y, n){
    const im = n ? NIMG.bogen : NIMG.fermate, bh = NM.bogen.h, by = y - 6 - NM.bogen.gap * 0.7 - bh;
    g.drawImage(im, Math.round(bx), Math.round(by), Math.round(bowW), bh);
    if (n){ const t = tickC('fort', 0.55), x0 = bx + bowW / 2 - (n * 18) / 2 + 2;
      for (let k = 0; k < n; k++) g.drawImage(t, Math.round(x0 + k * 18), Math.round(y - 9 - t.height)); }
  }

  // --- 4. Darüber und darunter ---
  over.forEach(o => {
    if (o.ticks){ const t = o.dir === 'her' ? flipH(tk) : tk;
      for (let k = 0; k < o.ticks; k++) g.drawImage(t, Math.round(o.x + k * TW), Math.round(Y(o.lvl) - t.height - 11)); }
    else g.drawImage(o.c, Math.round(o.x), Math.round(Y(o.lvl) - 9 - o.c.height));
  });
  const hang = s => (s.cool && (window.HOOK_MODE || HOOK_MODE) === 'stem' && s.dens !== null) ? Math.round((IMG.HANG.height + 4) * (window.HANG_DIP ?? HANG_DIP)) : 0;
  states.forEach((z, i) => g.drawImage(z, Math.round(xs[i]), Math.round(Y(lv[i]) - 7 - z.height + hang(chain[i]))));
  stageG.forEach((p, i) => g.drawImage(p, Math.round(stX[i].x), Math.round(Y(stX[i].lvl) + 13)));
  if (fb) g.drawImage(fb, fbX, ye + 24);
  if (sb) g.drawImage(sb, sbX, Y(0) + 24);
  return trimC(out);
}

async function leyDraw(toks, sel = '#ley'){
  await ready; await lineReady; await newReady;
  const box = $(sel); let ast;
  if (!IMG.BOWL || !LIMG.back || !NIMG.straight){ box.innerHTML = '<p>The glyphs could not be loaded.</p>'; return; }
  try { ast = parse(toks); } catch(e) { box.innerHTML = ''; return; }
  const c = partiturCanvas(ast);
  box.innerHTML = `<img alt="The formula in Leywielder notation, set as a score" src="${c.toDataURL('image/png')}">`;
}

/* ---------- Anzeige ---------- */
const OPT = () => ({key:parseFloat($('#key').value) || 1, store:+$('#src').value, feld:parseFloat($('#feld').value) || 30, rate:parseFloat($('#rate').value) || 0});
function factsHtml(r, big = true){
  const rows = [];
  rows.push(`<div><span>about</span><b>${fmt(Math.round(r.change / VANYR_PRO_MANA))} mana</b></div>`);
  if (r.areaF > 1 || r.reps || r.hold) rows.push(`<div><span>stages together</span><b>${fmt(r.sum)} vanyr</b></div>`);
  if (r.areaF > 1) rows.push(`<div><span>area, radius ${r.r}</span><b>×${r.areaF} = ${fmt(r.work)}</b></div>`);
  if (r.reps) rows.push(`<div><span>repetitions</span><b>×${r.reps}</b></div>`);
  if (r.hold) rows.push(`<div><span>holding, ${r.holdN} breaths</span><b>+ ${fmt(r.hold)} vanyr</b></div>`);
  if (r.binding) rows.push(`<div><span>binding (from the residue)</span><b>${fmt(r.binding)} vanyr</b></div>`);
  if (r.passes !== null) rows.push(`<div><span>passes from the stone</span><b>${fmt(r.passes)}</b></div>`);
  if (r.far) rows.push(`<div><span>farthest reach</span><b>${fmt(r.far * SCHRITT_JE_KERBE)} paces</b></div>`);
  if (big) rows.push(`<div><span>stages</span><b>${r.stages.length}</b></div>`);
  return `<div class="facts">${rows.join('')}</div>`;
}
function show(){
  const raw = $('#f').value;
  const src = normalize(raw);
  try { localStorage.setItem('leyrechner', raw); } catch(e) {}
  let toks, ast, res;
  try {
    toks = lex(src);
    if (!toks.length){ $('#result').innerHTML = '<p class="lede">No formula yet.</p>'; ['#score','#notes','#toks','#ast','#ley'].forEach(s => $(s).innerHTML = ''); return; }
    ast = parse(toks);
    res = run(ast, OPT());
  } catch(e){
    const pos = e.pos;
    const cp = pos == null ? '' : String.fromCodePoint(src.codePointAt(pos)), after = pos == null ? '' : src.slice(pos + cp.length);
    const marked = pos == null ? esc(src) + ' <mark>?</mark>' : esc(src.slice(0, pos)) + '<mark>' + esc(cp) + '</mark>' + esc(after);
    $('#result').innerHTML = '<p class="lede" style="margin:0">The formula cannot be read.</p>';
    $('#score').innerHTML = '';
    $('#notes').innerHTML = `<li class="bad"><b>${esc(e.message)}</b><div class="err g">${marked}</div></li>`;
    $('#toks').innerHTML = toks ? toks.map(tokHtml).join('') : '';
    $('#ast').textContent = '';
    $('#ley').innerHTML = '';
    return;
  }

  const r = res;
  leyDraw(toks);
  $('#result').innerHTML = `
    <label>Force of ${r.reps || r.areaF > 1 || r.hold ? 'the whole working' : 'the change'}</label>
    <div class="big">${fmt(r.change)}<small>vanyr</small></div>
    ${factsHtml(r)}
    <div class="meter">Share of what an apprentice can spend (about ${LEHRLING})
      <div class="bar"><i style="width:${Math.min(100, r.change / LEHRLING * 100)}%"></i></div>
      of a magister (about ${fmt(MAGISTER)})
      <div class="bar"><i style="width:${Math.min(100, r.change / MAGISTER * 100)}%"></i></div></div>`;

  const max = Math.max(1, ...r.stages.map(s => s.cost));
  const node = (s, cls = '') => `<div class="node ${cls}"><div class="g">${esc(s.text)}</div><p>${esc(describe(s))}</p></div>`;
  let html = '<div class="score">';
  if (ast.repeat?.prefix) html += `<div class="arr"><div class="g">↺</div><div class="n">repeat</div></div>`;
  if (ast.wake && ast.wake !== ast.start) html += node(ast.wake, 'wake') + `<div class="arr"><div class="n">then</div></div>`;
  html += node(ast.start, ast.wake === ast.start ? 'wake' : '');
  r.stages.forEach(st => {
    if (st.wake) html += `<div class="arr"><div class="n">waits until</div></div>` + node(st.wake, 'wake') + `<div class="arr"><div class="n">then</div></div>`;
    const extra = [];
    if (st.step) extra.push(`${st.step.dir === 'fort' ? '╲ away' : '╱ toward'}${st.step.n ? ', ' + st.step.n + (st.step.n === 1 ? ' notch' : ' notches') : ', leap'}`);
    if (st.fade > 1) extra.push(`beyond the field ×${fmt(st.fade)}`);
    if (st.area) extra.push(`${st.area.kind === 'round' ? '⊔ basin' : '&lt; wedge'}, radius ${Math.max(1, st.area.n)}`);
    html += `<div class="arr"><div class="g">${st.held ? '⇒' : '→'}</div>
      <div class="n">${fmt(st.beatsEff)} × ${fmt(st.str)}</div><div class="c">${fmt(st.cost)} vanyr</div>
      <div class="cb"><i style="width:${st.cost / max * 100}%"></i></div>${extra.map(t => `<div class="n" style="margin-top:4px">${t}</div>`).join('')}</div>` + node(st.to);
  });
  html += '</div><div class="tail">';
  if (ast.wake) html += `<span class="tag">wakes at <span class="g">⟨${esc(ast.wake.text)}⟩</span>: ${esc(describe(ast.wake))}</span>`;
  if (ast.end) html += `<span class="tag"><span class="g">‖</span> holds itself afterwards</span>`;
  if (ast.ferm) html += `<span class="tag"><span class="g">${FERM}${'·'.repeat(ast.ferm.n)}</span> held${ast.ferm.n ? `, ${ast.ferm.n} breaths` : ', for as long as one holds'}</span>`;
  if (ast.repeat) html += `<span class="tag"><span class="g">↺${'·'.repeat(ast.repeat.n)}${ast.repeat.held ? FERM : ''}</span> begins again ${ast.repeat.n ? ast.repeat.n + ' times' : 'and again'}${ast.repeat.held ? ', while held' : ''}</span>`;
  ast.forbid.forEach(f => html += `<span class="tag">not <span class="g">${esc(f.text)}</span>${f.kind === 'HAND' ? ': not the practitioner' : f.kind === 'STATE' ? ': ' + esc(describe(f.s)) : ''}</span>`);
  if (ast.bind) html += `<span class="tag"><span class="g">⌣</span> bound</span>`;
  if (ast.source) html += `<span class="tag"><span class="g">← ${ast.source === 'STORE' ? '◆' : '⊛'}</span> force from ${ast.source === 'STORE' ? 'the store' : 'the Well'}</span>`;
  $('#score').innerHTML = html + '</div>';

  $('#notes').innerHTML = r.notes.map(([l, m]) => `<li class="${l}">${m}</li>`).join('');
  $('#toks').innerHTML = toks.map(tokHtml).join('');
  $('#ast').textContent = JSON.stringify(ast, (k, v) => k === 'text' && typeof v === 'string' && v.length > 6 ? undefined : v, 2);
}
const tokHtml = t => `<span class="tok"><b>${t.t}</b><span class="g">${esc(t.text)}</span></span>`;

/* ---------- Bedienung ---------- */
const KEYS = ['○','◔','◑','◕','●','✦','ψ','˄','˅','~','─','×','½','→','⇒','╲','╱','⊔','<','·','‖',FERM,'↺','∖','{','}','⌒','⌣','⟨','⟩','←','◆','⊛','◇'];
$('#keys').innerHTML = KEYS.map(k => `<button type="button" class="g" data-k="${esc(k)}" aria-label="insert ${esc(k)}">${esc(k)}</button>`).join('');
$('#keys').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const ta = $('#f'), s = ta.selectionStart, en = ta.selectionEnd;
  ta.value = ta.value.slice(0, s) + b.dataset.k + ta.value.slice(en);
  ta.selectionStart = ta.selectionEnd = s + b.dataset.k.length; ta.focus(); show();
});
$('#ex').innerHTML = EXAMPLES.map(([n], i) => `<button type="button" data-i="${i}">${esc(n)}</button>`).join('');
$('#ex').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  $('#f').value = EXAMPLES[b.dataset.i][1];
  document.querySelectorAll('#ex button').forEach(x => x.classList.toggle('on', x === b)); show();
});
$('#legend').innerHTML = LEGEND.map(([g, t]) => `<div><span class="g">${esc(g)}</span>${esc(t)}</div>`).join('');
$('#f').addEventListener('input', () => { document.querySelectorAll('#ex button').forEach(x => x.classList.remove('on')); show(); });
$('#key').addEventListener('input', show);
$('#feld').addEventListener('input', show);
$('#rate').addEventListener('input', show);
$('#src').addEventListener('change', show);


/* =====================================================================
   BAUKASTEN: Zauber aus Ebenen und Aktionen zusammensetzen.
   Das Ergebnis ist ein Text in plain hand. Den liest dann derselbe
   Lexer, Parser und Interpreter wie im Rechner. Der Baukasten ist also
   nur ein zweiter Weg, Formeln zu schreiben.
   ===================================================================== */
const TEMP_LBL = {'-2':'˅˅', '-1':'˅', '0':'·', '1':'˄', '2':'˄˄'};
// Sammeln und Zerstreuen ändern bei einem Ding die Dichte, bei freier Kraft die Menge
const ACTIONS = [
  ['gather', 'Gather',            s => { if (s.kind === 'spark') s.amt = Math.min(4, (s.amt || 0) + 1); else s.dens = Math.min(4, (s.dens ?? 0) + 1); }],
  ['scatter','Scatter',         s => { if (s.kind === 'spark') s.amt = Math.max(0, (s.amt || 0) - 1); else s.dens = Math.max(0, (s.dens ?? 4) - 1); }],
  ['warm',   'Warm',             s => { s.temp = Math.min(2, s.temp + 1); }],
  ['cool',   'Cool',             s => { s.temp = Math.max(-2, s.temp - 1); }],
  ['move',   'Set moving', s => { s.move = true; }],
  ['still',  'Bring to rest',   s => { s.move = false; }],
  ['same',   'Only send (ledge)', s => {}],
];
const PRESET_INFO = [
  ['Of Water Drawn from the Air', 'the air above his palm'],
  ['Of Water Made Ice', 'the water'],
  ['Of the Candle Kindled', 'the candle'],
  ['Of Frost Laid as Armour', 'the air about him'],
  ['Of the Edge Made Keen', 'the blade'],
  ['Of the Blade That Burns When It Strikes', 'the blade'],
  ['Of the Broom That Sweeps Alone', 'the broom'],
  ['Of Frost Cast Down About Him', 'the ground about him'],
  ['Of Ice Let Fall from the Air', 'the air above them'],
  ['Of Force Loosed in Bolts', 'the air before him'],
  ['Of Cold Let Fall', 'the air before him'],
  ['Of the Stone Fetched and Thrown', 'the stone'],
  ['', ''],
  ['', ''],
  ['', ''],
];
const clone = o => JSON.parse(JSON.stringify(o));
const NEW_S = () => ({kind:'ding', dens:0, amt:0, temp:0, move:true});
const NEW_B = () => ({title:'', object:'', start:NEW_S(), stages:[], hand:true, forbid:[],
  end:true, ferm:null, bind:false, repeat:false, repN:0, repHeld:false, wake:null, wakeStart:false, source:null, keyFirst:false, alt:{}});

// Vom Baum des Parsers zurück in den Baukasten (für Vorlagen und "aus dem Rechner holen")
const cv = s => ({kind:s.psi ? 'psi' : s.spark !== null ? 'spark' : 'ding', dens:s.dens, amt:s.spark || 0,
  temp:Math.max(-2, Math.min(2, s.warm - s.cool)), move:s.move});
function astToB(ast, info){
  return {title:info?.[0] || '', object:info?.[1] || B.object || '', start:cv(ast.start),
    stages:ast.stages.map(st => ({to:cv(st.to), beats:st.beats, str:st.str, held:st.held, step:st.step || null, area:st.area || null, wake:st.wake ? cv(st.wake) : null})),
    hand:ast.forbid.some(f => f.kind === 'HAND'), forbid:ast.forbid.filter(f => f.kind === 'STATE').map(f => cv(f.s)),
    end:ast.end, ferm:ast.ferm ? {n:ast.ferm.n} : null, bind:ast.bind,
    repeat:!!ast.repeat, repN:ast.repeat?.n || 0, repHeld:!!ast.repeat?.held,
    wake:ast.wake ? cv(ast.wake) : null, wakeStart:!!ast.wake && ast.start === ast.wake, source:ast.source, keyFirst:!!ast.stages[0]?.keyed, alt:{}};
}
// ältere gespeicherte Baukästen (vor dem Umbau) auffüllen
function fixB(b){
  const fs = s => s && Object.assign(NEW_S(), {kind:'ding', amt:0}, s);
  b.start = fs(b.start); b.wake = b.wake ? fs(b.wake) : null; b.forbid = (b.forbid || []).map(fs);
  b.stages = (b.stages || []).map(st => Object.assign({step:null, area:null, wake:null}, st, {to:fs(st.to), wake:st.wake ? fs(st.wake) : null}));
  if (b.repN == null) b.repN = 0; if (b.repHeld == null) b.repHeld = false; if (b.ferm === undefined) b.ferm = null;
  return b;
}

// Ein Zustand als Zeichenkette in plain hand
const stStr = s => (s.kind === 'psi' ? 'ψ' : '') + (s.kind === 'spark' ? '✦' + '·'.repeat(s.amt || 0) : (s.dens === null || s.dens === undefined ? '' : DENS[s.dens]))
  + (s.temp > 0 ? '˄'.repeat(s.temp) : '˅'.repeat(-s.temp)) + (s.move ? '~' : '');
const halfStr = n => n === 0.5 ? '½' : (n % 1 ? Math.floor(n) + '½' : String(n));

// Der Baukasten als Formel: das ist der "Code-Generator"
function formulaOf(B){
  let f = '';
  if (B.wake) f += `⟨${stStr(B.wake)}⟩ `;
  if (!(B.wake && B.wakeStart)) f += stStr(B.start);
  B.stages.forEach((st, i) => {
    if (st.wake) f += ` ⟨${stStr(st.wake)}⟩`;
    f += ` ─${halfStr(st.beats)}${i === 0 && B.keyFirst ? '◇' : ''}×${halfStr(st.str)}${st.held ? '⇒' : '→'}`;
    if (st.step) f += (st.step.dir === 'fort' ? '╲' : '╱') + '·'.repeat(st.step.n);
    if (st.area) f += (st.area.kind === 'round' ? '⊔' : '<') + '·'.repeat(st.area.n);
    f += ' ' + stStr(st.to);
  });
  if (B.end) f += ' ‖';
  if (B.ferm) f += ' ' + FERM + '·'.repeat(B.ferm.n);
  if (B.repeat) f += ' ↺' + '·'.repeat(B.repN) + (B.repHeld ? FERM : '');
  const no = [...B.forbid.map(stStr).filter(Boolean), ...(B.hand ? ['⌒'] : [])];
  if (no.length) f += ` ∖{${no.join(', ')}}`;
  if (B.bind) f += ' ⌣';
  if (B.source) f += B.source === 'WELL' ? ' ← ⊛' : ' ← ◆';
  return f.trim();
}

let B = NEW_B();
try { const s = JSON.parse(localStorage.getItem('leybau')); if (s && s.start) B = fixB(Object.assign(NEW_B(), s)); } catch(e) {}
const saveB = () => { try { localStorage.setItem('leybau', JSON.stringify(B)); } catch(e) {} };

function stateAt(path){
  const [k, i] = path.split('.');
  if (k === 'start') return B.start;
  if (k === 'wake') return B.wake;
  if (k === 'stage') return B.stages[+i].to;
  if (k === 'swake') return B.stages[+i].wake;
  if (k === 'forbid') return B.forbid[+i];
}
function stEd(path, s){
  const DW = ['scattered','a little','half','nearly','fully'], TW = {'-2':'cold ×2','-1':'cool','0':'neutral','1':'warm','2':'hot'};
  const d = [['–', '']].concat([...DENS].map((c, i) => [c, String(i)]));
  const kinds = [['ding', '◡', 'a thing'], ['spark', '✦', 'free force'], ['psi', 'ψ', 'read']];
  const amount = s.kind === 'spark'
    ? `<div class="seg" role="group" aria-label="Amount">${[0,1,2,3,4].map(v => `<button type="button" data-f="amt" data-v="${v}" class="${(s.amt || 0) === v ? 'on' : ''}">✦${'·'.repeat(v)}<small>${v ? 'amount ' + v : 'uncounted'}</small></button>`).join('')}</div>`
    : `<div class="seg" role="group" aria-label="Density">${d.map(([c, v]) => `<button type="button" data-f="dens" data-v="${v}" class="${String(s.dens ?? '') === v ? 'on' : ''}" aria-label="density ${c}">${c}<small>${v === '' ? 'any' : DW[+v]}</small></button>`).join('')}</div>`;
  return `<div class="sted" data-path="${path}">
    <span class="hint" style="width:100%;margin:0">Kind · ${s.kind === 'spark' ? 'Amount' : 'Density: how gathered'} · Warmth · Motion</span>
    <div class="seg" role="group" aria-label="Kind">${kinds.map(([k, g, t]) => `<button type="button" data-f="kind" data-v="${k}" class="${(s.kind || 'ding') === k ? 'on' : ''}">${g}<small>${t}</small></button>`).join('')}</div>
    ${amount}
    <div class="seg" role="group" aria-label="Warmth">${[-2,-1,0,1,2].map(v => `<button type="button" data-f="temp" data-v="${v}" class="${s.temp === v ? 'on' : ''}">${TEMP_LBL[v]}<small>${TW[v]}</small></button>`).join('')}</div>
    <div class="seg" role="group" aria-label="Motion"><button type="button" class="t ${!s.move ? 'on' : ''}" data-f="move" data-v="0">still</button><button type="button" class="t ${s.move ? 'on' : ''}" data-f="move" data-v="1">~ moving</button></div>
  </div><p class="hint" style="margin:6px 0 0">${esc(describe(toAstState(s)))}</p>`;
}
const toAstState = s => ({dens:s.kind === 'spark' ? null : (s.dens ?? null), spark:s.kind === 'spark' ? (s.amt || 0) : null, psi:s.kind === 'psi',
  warm:Math.max(0, s.temp), cool:Math.max(0, -s.temp), move:s.move});
const chk = (key, label, on) => `<label class="chk"><input type="checkbox" data-chk="${key}" ${on ? 'checked' : ''}> ${label}</label>`;
const numIn = (key, label, v, min, max, step = 1) => `<label>${label} <input type="number" min="${min}" max="${max}" step="${step}" data-num="${key}" value="${v}"></label>`;

function renderForm(){
  const prevOf = i => i === 0 ? (B.wake && B.wakeStart ? B.wake : B.start) : B.stages[i - 1].to;
  const endMode = B.ferm ? 'ferm' : B.end ? 'rest' : 'fall';
  $('#bauform').innerHTML = `
  <div class="lvl" style="border-top:0;padding-top:0">
    <h3>Template <span>optional</span></h3>
    <div class="ex">${EXAMPLES.map(([n], i) => `<button type="button" data-act="preset" data-i="${i}">${esc(n)}</button>`).join('')}
      <button type="button" data-act="fromcalc">Take from the calculator</button><button type="button" data-act="clear">Start empty</button></div>
  </div>
  <div class="lvl">
    <h3>1. Heading <span>what the spell is</span></h3>
    <p>Formulas never name things, only qualities. Which thing is meant, the heading says. For a leap it also says where to.</p>
    <div class="row2">
      <div><label for="b-title">Heading</label><input id="b-title" data-in="title" value="${esc(B.title)}" placeholder="Of Water Drawn from the Air"></div>
      <div><label for="b-obj">Upon what (for the emotes)</label><input id="b-obj" data-in="object" value="${esc(B.object)}" placeholder="the cup"></div>
    </div>
  </div>
  <div class="lvl">
    <h3>2. Beginning <span>the condition the thing is in</span></h3>
    ${B.wake && B.wakeStart ? '<p>The beginning is the waking condition (under 5).</p>' : stEd('start', B.start)}
  </div>
  <div class="lvl">
    <h3>3. Stages <span>what the spell does</span></h3>
    <p>Each action adds a stage that starts from the last condition. Beats and strength are a suggestion; in the books they are “found by trial”. Half values work (½).</p>
    ${B.stages.map((st, i) => `<div class="stage">
      <header><b>Stage ${i + 1}: <span class="g">${esc(stStr(prevOf(i)) || '?')} → ${esc(stStr(st.to) || '?')}</span></b>
        <span><button type="button" class="mini" data-act="up" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Move stage up">↑</button>
        <button type="button" class="mini" data-act="del" data-i="${i}">Remove</button></span></header>
      ${chk('swakeOn.' + i, '⟨ ⟩ wait before this stage until a condition is met (waking loop)', !!st.wake)}
      ${st.wake ? `<div class="stage" style="background:var(--bg)">${stEd('swake.' + i, st.wake)}</div>` : ''}
      ${stEd('stage.' + i, st.to)}
      <div class="nums">${numIn('beats.' + i, 'Beats', st.beats, 0.5, 12, 0.5)}${numIn('str.' + i, 'Strength', st.str, 0.5, 12, 0.5)}
        <b style="color:var(--gold)">${fmt(st.beats * st.str)} vanyr</b>
        ${chk('held.' + i, '⇒ hold until it rests', st.held)}
        ${i === 0 ? chk('keyFirst', '◇ length depends on the place', B.keyFirst) : ''}</div>
      <div class="nums"><label>Ledge <select data-step="dir.${i}" aria-label="Ledge of this stage">
          <option value="" ${st.step ? '' : 'selected'}>none, the place stays</option>
          <option value="fort" ${st.step?.dir === 'fort' ? 'selected' : ''}>╲ away (from the practitioner)</option>
          <option value="her" ${st.step?.dir === 'her' ? 'selected' : ''}>╱ toward (the practitioner)</option></select></label>
        ${st.step ? `${numIn('stepn.' + i, 'Notches', st.step.n, 0, 12)}
        <span class="hint" style="margin:0">${st.step.n ? `about ${st.step.n * SCHRITT_JE_KERBE} paces, counted from the place before` : '0 notches: a leap, with no way between'}</span>` : ''}</div>
      <div class="nums"><label>Area <select data-area="kind.${i}" aria-label="Area of this stage">
          <option value="" ${st.area ? '' : 'selected'}>none</option>
          <option value="round" ${st.area?.kind === 'round' ? 'selected' : ''}>⊔ basin, all around</option>
          <option value="cone" ${st.area?.kind === 'cone' ? 'selected' : ''}>&lt; wedge, forward</option></select></label>
        ${st.area ? `${numIn('arean.' + i, 'Radius in notches', st.area.n, 1, 9)}
        <span class="hint" style="margin:0">The whole working ×${Math.max(1, st.area.n) ** 2}. Only one area per formula.</span>` : ''}</div>
    </div>`).join('') || '<p class="hint">No stage yet.</p>'}
    <div class="acts">${ACTIONS.map(([k, n]) => `<button type="button" data-act="add" data-k="${k}">+ ${n}</button>`).join('')}</div>
    <p class="hint">Gather and scatter change the density (conjuration), or the amount for free force. Warming, cooling, setting moving and bringing to rest change the other qualities (transmutation). Ledge and area belong to the stage. Cost of a stage: beats × strength.</p>
  </div>
  <div class="lvl">
    <h3>4. Safeguards <span>what must not happen</span></h3>
    ${chk('hand', '⌒ do not strike the practitioner', B.hand)}
    ${B.forbid.map((s, i) => `<div class="stage"><header><b>Forbidden: <span class="g">${esc(stStr(s) || '?')}</span></b>
      <button type="button" class="mini" data-act="delforbid" data-i="${i}">Remove</button></header>${stEd('forbid.' + i, s)}</div>`).join('')}
    <button type="button" data-act="addforbid">+ Forbidden condition</button>
  </div>
  <div class="lvl">
    <h3>5. Duration <span>what happens afterwards</span></h3>
    <label>End of the line</label>
    <div class="seg" role="group" aria-label="End">
      <button type="button" class="t ${endMode === 'rest' ? 'on' : ''}" data-act="endmode" data-v="rest">‖ rests<small>holds itself</small></button>
      <button type="button" class="t ${endMode === 'fall' ? 'on' : ''}" data-act="endmode" data-v="fall">falls<small>unheld</small></button>
      <button type="button" class="t ${endMode === 'ferm' ? 'on' : ''}" data-act="endmode" data-v="ferm">${FERM} held<small>costs per breath</small></button></div>
    ${B.ferm ? `<div class="nums">${numIn('fermn', 'Breaths (0 = as long as one holds)', B.ferm.n, 0, 12)}</div>` : ''}
    ${chk('bind', '⌣ bind (enchantment, about ten times the force, from the residue)', B.bind)}
    ${chk('wakeOn', '⟨ ⟩ sleeps until a condition is met', !!B.wake)}
    ${B.wake ? `<div class="stage">${stEd('wake', B.wake)}${chk('wakeStart', 'The condition is also the beginning', B.wakeStart)}</div>` : ''}
    ${chk('repeat', '↺ begins again (backswing)', B.repeat)}
    ${B.repeat ? `<div class="nums">${numIn('repn', 'How often (0 = no number)', B.repN, 0, 12)}${chk('repHeld', FERM + ' while held', B.repHeld)}</div>` : ''}
    ${chk('source', '← ◆ takes its force from a store', B.source === 'STORE')}
  </div>`;
}

let lastRun = null;
function renderOut(){
  const f = formulaOf(B);
  let html = `<label>Formula</label>`;
  if (B.title) html += `<p style="margin:0;font-style:italic">${esc(B.title)}</p>`;
  html += `<div class="fbig g">${esc(f) || '…'}</div>${explainHtml(f)}`;
  try {
    const toks = lex(f), ast = parse(toks), r = run(ast, OPT());
    lastRun = {ast, r};
    html += `<div class="big" style="font-size:64px">${fmt(r.change)}<small>vanyr</small></div>
      ${factsHtml(r, false)}
      <div class="leybox" id="bauley" style="margin-top:14px"></div>
      <ul class="notes" style="margin-top:14px">${r.notes.filter(n => n[0] !== 'ok' || /holds together/.test(n[1])).map(([l, m]) => `<li class="${l}">${m}</li>`).join('')}</ul>
      <div class="ex"><button type="button" data-act="tocalc">Open in the calculator</button><button type="button" data-act="copy" data-text="${esc(f)}">Copy formula</button></div>`;
    $('#bauout').innerHTML = html;
    leyDraw(toks, '#bauley');
  } catch(e){
    lastRun = null;
    $('#bauout').innerHTML = html + `<ul class="notes"><li class="warn"><b>Not readable yet:</b> ${esc(e.message)}. Most often a condition has no quality at all.</li></ul>`;
  }
  renderWeave('#weave');
  saveB();
}

/* ---------- Wie man ihn webt: Ablauf und Emotes ---------- */
const E = {
  read: ['lifts one hand a little, palm outward, as if feeling for a draught. He finds it.',
         'rests two long fingertips against [object] and listens, head inclined.',
         'regards [object] for a long moment, as one reads a page in a hand one knows well.'],
  grasp: ['closes his eyes, and the air about him goes very still, as a room does when everyone in it has stopped breathing at once.',
          'draws the field close about [object], a hand\'s breadth and not a finger more.',
          'murmurs the opening of the formula, unhurried, as if reading it from a page no one else can see.',
          'There is a tone, too low to be heard, that is felt first in the teeth.'],
  gather: ['draws his hand slowly inward, as one winds thread, and [object] grows denser for it.',
           'closes his fingers by degrees. Whatever is loose about [object] begins to draw together.'],
  scatter: ['opens his hand, and [object] thins and loosens, as breath does on a cold morning.'],
  cool: ['turns his palm downward. The warmth goes out of [object] as though poured off.',
         'A breath of cold passes over the table, and [object] dulls as if with frost.'],
  warm: ['turns his palm upward, and a faint warmth rises from [object], as from a stone that has lain in the sun.'],
  start: ['moves two fingers in a small circle, and [object] begins to stir.'],
  still: ['lets his hand fall still, and [object] comes to rest with it.'],
  none: ['holds the note a moment longer. Nothing visible changes, which is, perhaps, the point.'],
  strong: ['The nearest candle leans hard toward him, then rights itself.'],
  long: ['keeps the measure without hurry, as one counts out a dance he has known for some centuries.'],
  hold: ['does not move. After a moment, neither does [object].',
         'holds his hand where it is until [object] lies entirely still, and a breath longer, to be sure.'],
  bind: ['remains bent over [object], quite motionless, for longer than anyone watching finds comfortable.',
         'The signs cut into [object] brighten one by one as the dust upon it thins and is gone.',
         'When at last he straightens, the marks upon [object] flare once and go dark. He seems satisfied.'],
  repeat: ['sets the stone in its place and steps back. [Object] begins again of its own accord, and shows no sign of tiring.'],
  wake: ['The working settles into [object] and goes quiet, folded, waiting for its occasion.'],
  release: ['lowers his hand. The air about him takes a little longer to settle than it should.',
            'folds his hands back into his sleeves, as though nothing at all had happened.',
            'There is a faint sharpness of ozone in the air, which makes those nearest glance up.',
            '"That is all. I did say there would be very little to see."'],
};
function fill(t){
  const o = (B.object || 'it').trim();
  return t.replace(/\[Object\]/g, o.charAt(0).toUpperCase() + o.slice(1)).replace(/\[object\]/g, o);
}
let PICKED = [];
let NAME = "Ael'tharyn", PRON = 'he';
try { PRON = localStorage.getItem('leypron') || 'he'; } catch(e) {}
const she = t => PRON !== 'she' ? t : t.replace(/\bhimself\b/g, 'herself').replace(/\bhis\b/g, 'her').replace(/\bhim\b/g, 'her').replace(/\bHe\b/g, 'She').replace(/\bhe\b/g, 'she');
try { NAME = localStorage.getItem('leyname') ?? NAME; } catch(e) {}
// Alle gewählten Emotes zu einem Absatz: das erste mit Namen, die weiteren mit "He"
function combine(name){
  let first = true;
  return PICKED.map(t => {
    if (/^[a-z]/.test(t)){ const who = first ? (name.trim() || 'He') : 'He'; first = false; return she(who + ' ' + t); }
    return t;
  }).join(' ');
}
function emote(slot, pool){
  const i = (B.alt[slot] || 0) % pool.length, t = she(fill(pool[i]));
  PICKED.push(t);
  return `<div class="emote"><q>${esc(t)}</q><button type="button" data-act="copy" data-text="${esc(t)}">Copy</button>${pool.length > 1 ? `<button type="button" data-act="alt" data-slot="${slot}">Another</button>` : ''}</div>`;
}
function stagePool(from, to, st){
  const p = [];
  const dd = (to.dens ?? 0) - (from.dens ?? 0) + (to.amt || 0) - (from.amt || 0), dt = to.temp - from.temp;
  // das Auffälligste zuerst: Wärme, dann Bewegung, dann Dichte
  if (dt < 0) p.push(...E.cool); if (dt > 0) p.push(...E.warm);
  if (!from.move && to.move) p.push(...E.start); if (from.move && !to.move) p.push(...E.still);
  if (dd > 0) p.push(...E.gather); if (dd < 0) p.push(...E.scatter);
  if (!p.length) p.push(...E.none);
  if (st.str >= 3) p.push(...E.strong);
  if (st.beats >= 3) p.push(...E.long);
  return p;
}
const STR_TXT = n => n <= 1 ? 'softly' : n === 2 ? 'firmly' : 'with force';
function renderWeave(sel = '#weave'){
  if (!lastRun){ $(sel).innerHTML = '<p class="hint">Only once the formula can be read is there a sequence.</p>'; return; }
  const {r} = lastRun, o = B.object || 'the thing';
  const start = B.wake && B.wakeStart ? B.wake : B.start;
  const phase = (name, sub, items, emotes) => `<div class="phase"><h3>${name}<small>${sub}</small></h3><div>
    ${items.length ? `<ul>${items.map(t => `<li>${t}</li>`).join('')}</ul>` : ''}${emotes}</div></div>`;
  PICKED = [];
  let h = '';
  h += phase('Read', 'find the condition', [
      `Read the condition before anything is moved. Expected: <b>${esc(describe(toAstState(start)))}</b>. If it is otherwise, the formula does not fit.`,
      ...(B.bind ? ['If an old binding already lies upon it, it must be loosed first.'] : [])],
    emote('read', E.read));
  h += phase('Grasp', 'lay the field, speak the formula', [
      `The field only as wide as needed. The formula is spoken calmly; the voice carries the force.`,
      `Force of the change: <b>${fmt(r.change)} vanyr</b>${B.bind ? `, and residue for <b>${fmt(r.binding)} vanyr</b> of binding, staff to the residue` : ''}.`,
      ...(B.hand ? ['The practitioner must not be within the field.'] : [])],
    emote('grasp', E.grasp));
  const prev = i => i === 0 ? start : B.stages[i - 1].to;
  const where = (st, i) => [st.step ? `Ledge ${st.step.dir === 'fort' ? 'away' : 'toward'}${st.step.n ? `, ${st.step.n} notches (about ${st.step.n * SCHRITT_JE_KERBE} paces)` : ', a leap'}${r.stages[i].fade > 1 ? `, beyond the field ×${fmt(r.stages[i].fade)}` : ''}.` : '',
    st.area ? `${st.area.kind === 'round' ? 'Basin all around' : 'Wedge forward'}, radius ${Math.max(1, st.area.n)} notches: the whole working ×${Math.max(1, st.area.n) ** 2}.` : ''].filter(Boolean).join(' ');
  h += phase('Send', 'the stages, after the score',
    B.stages.map((st, i) => `${st.wake ? `Here the working waits until <b>${esc(describe(toAstState(st.wake)))}</b> comes about; only then does it go on. ` : ''}Stage ${i + 1}: ${fmt(r.stages[i].beatsEff)} beats, ${STR_TXT(st.str)} (strength ${fmt(st.str)}, ${fmt(r.stages[i].cost)} vanyr). ${esc(describe(toAstState(prev(i))))} → <b>${esc(describe(toAstState(st.to)))}</b>. ${where(st, i)}`),
    B.stages.map((st, i) => emote('stage' + i, stagePool(prev(i), st.to, st))).join(''));
  const held = B.stages.some(s => s.held);
  if (held || B.bind || B.wake || B.repeat || B.ferm){
    const items = [];
    if (held) items.push('The held stage is held until it rests.');
    if (B.end && !B.bind) items.push('Afterwards it holds itself.');
    if (B.ferm) items.push(B.ferm.n ? `Held over ${B.ferm.n} breaths, ${fmt(r.rate)} vanyr per breath. Who breathes more calmly holds longer for the same price.` : `Held for as long as attention carries it: ${fmt(r.rate)} vanyr per breath. If it breaks, it ends.`);
    if (B.bind) items.push('Binding: long, as long as a meal or longer. Keep the effect still, draw the residue in through the staff. If attention breaks, the residue is lost.');
    if (B.wake) items.push(`The effect sleeps and wakes at: <b>${esc(describe(toAstState(B.wake)))}</b>.`);
    if (B.repeat) items.push(B.repN ? `Begins again ${B.repN} times${B.repHeld ? ', while held. If attention breaks, the rest do not come' : ''}; each pass costs ${fmt(r.work)} vanyr.`
      : B.source ? `Repeats from the store${r.passes !== null ? `, ${fmt(r.passes)} passes` : ''}.` : B.repHeld ? `Begins again and again while held; ${fmt(r.work)} vanyr per pass.` : 'Repeats, but each pass runs on its own force.');
    let em = held || B.ferm || B.repHeld ? emote('hold', E.hold) : '';
    if (B.bind) em += emote('bind', E.bind);
    if (B.repeat && !B.repHeld) em += emote('repeat', E.repeat); else if (B.wake) em += emote('wake', E.wake);
    h += phase('Hold', B.bind ? 'and bind' : B.ferm || B.repHeld ? 'while he holds' : 'until it rests', items, em);
  } else if (!B.end){
    h += phase('Hold', 'not at all', ['Nothing is held: once sent, it falls as it falls.'], '');
  }
  h += phase('Release', 'let go', [B.bind ? 'If the binding holds, the signs flare once. Otherwise within the hour it is as it was.' : 'Let go, without pushing after it.'],
    emote('release', E.release));
  const all = combine(NAME);
  h += `<div class="phase whole"><h3>All together<small>one emote for TRP, Discord or a chat addon</small></h3><div>
    <div class="nmrow"><div><label>Name</label><input class="nm" value="${esc(NAME)}" placeholder="Character name" aria-label="Character name"></div>
    <div><label>Character is</label><div class="seg"><button type="button" class="t ${PRON !== 'she' ? 'on' : ''}" data-pron="he">he / his</button><button type="button" class="t ${PRON === 'she' ? 'on' : ''}" data-pron="she">she / her</button></div></div></div>
    <div class="emote"><q class="comb">${esc(all)}</q><button type="button" class="combcopy" data-act="copy" data-text="${esc(all)}">Copy</button></div>
    <p class="hint cnt">${all.length} characters${all.length > 255 ? '. Too long for one chat line without an addon; for /e use the single lines above.' : '.'}</p></div></div>`;
  $(sel).innerHTML = h;
}

/* ---------- Bedienung des Baukastens ---------- */
const nextBeats = (a, b) => Math.max(1, Math.abs((b.dens ?? 0) - (a.dens ?? 0)) + Math.abs((b.amt || 0) - (a.amt || 0)) + Math.abs(b.temp - a.temp) + (a.move !== b.move ? 1 : 0));
function rerender(){ renderForm(); renderOut(); }

$('#view-baukasten').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const sted = b.closest('.sted');
  if (sted && b.dataset.f){
    const s = stateAt(sted.dataset.path), v = b.dataset.v;
    if (b.dataset.f === 'dens') s.dens = v === '' ? null : +v;
    if (b.dataset.f === 'amt') s.amt = +v;
    if (b.dataset.f === 'kind'){ s.kind = v; if (v === 'spark') s.dens = null; if (v === 'psi' && s.dens === 0) s.dens = null; }
    if (b.dataset.f === 'temp') s.temp = +v;
    if (b.dataset.f === 'move') s.move = v === '1';
    return rerender();
  }
  const a = b.dataset.act, i = +b.dataset.i;
  if (a === 'add'){
    const prev = B.stages.length ? B.stages[B.stages.length - 1].to : (B.wake && B.wakeStart ? B.wake : B.start);
    const to = clone(prev); ACTIONS.find(x => x[0] === b.dataset.k)[2](to);
    B.stages.push({to, beats:nextBeats(prev, to), str:1, held:b.dataset.k === 'still', step:b.dataset.k === 'same' ? {dir:'fort', n:3} : null, area:null, wake:null});
  }
  else if (a === 'del') B.stages.splice(i, 1);
  else if (a === 'up') B.stages.splice(i - 1, 0, B.stages.splice(i, 1)[0]);
  else if (a === 'addforbid') B.forbid.push({kind:'ding', dens:null, amt:0, temp:0, move:false});
  else if (a === 'delforbid') B.forbid.splice(i, 1);
  else if (a === 'endmode'){ const v = b.dataset.v; B.end = v === 'rest'; B.ferm = v === 'ferm' ? (B.ferm || {n:0}) : null; }
  else if (a === 'preset') B = astToB(parse(lex(normalize(EXAMPLES[i][1]))), PRESET_INFO[i]);
  else if (a === 'fromcalc'){ try { B = astToB(parse(lex(normalize($('#f').value)))); } catch(err){ return; } }
  else if (a === 'clear') B = NEW_B();
  else if (a === 'alt'){ B.alt[b.dataset.slot] = (B.alt[b.dataset.slot] || 0) + 1; renderWeave('#weave'); saveB(); return; }
  else if (a === 'copy'){
    const t = b.dataset.text, old = b.textContent;
    navigator.clipboard.writeText(t).then(() => { b.textContent = 'Copied'; setTimeout(() => b.textContent = old, 1200); })
      .catch(() => { b.textContent = 'Please select it'; });
    return;
  }
  else if (a === 'tocalc'){ $('#f').value = formulaOf(B); location.hash = 'rechner'; show(); return; }
  else return;
  rerender();
});
$('#view-baukasten').addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.in){ B[t.dataset.in] = t.value; renderOut(); return; }
  if (!t.dataset.num) return;
  const [k, i] = t.dataset.num.split('.'), st = B.stages[+i];
  const half = v => Math.max(0.5, Math.round((+v || 0) * 2) / 2), whole = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(+v || 0)));
  if (k === 'beats' || k === 'str'){ st[k] = half(t.value);
    const lbl = t.closest('.nums').querySelector('b'); if (lbl) lbl.textContent = fmt(st.beats * st.str) + ' vanyr'; }
  else if (k === 'stepn' && st.step) st.step.n = whole(t.value, 0, 12);
  else if (k === 'arean' && st.area) st.area.n = whole(t.value, 1, 9);
  else if (k === 'fermn' && B.ferm) B.ferm.n = whole(t.value, 0, 12);
  else if (k === 'repn') B.repN = whole(t.value, 0, 12);
  renderOut();
});
$('#view-baukasten').addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.step){ const i = +t.dataset.step.split('.')[1];
    B.stages[i].step = t.value ? {dir:t.value, n:B.stages[i].step?.n ?? 3} : null; rerender(); return; }
  if (t.dataset.area){ const i = +t.dataset.area.split('.')[1];
    // nur eine Fläche pro Formel: die anderen Stufen verlieren ihre
    if (t.value) B.stages.forEach((st, j) => { if (j !== i) st.area = null; });
    B.stages[i].area = t.value ? {kind:t.value, n:B.stages[i].area?.n ?? 2} : null; rerender(); return; }
  if (t.dataset.num){ rerender(); return; }
  if (!t.dataset.chk) return;
  const [k, i] = t.dataset.chk.split('.');
  if (k === 'held') B.stages[+i].held = t.checked;
  else if (k === 'swakeOn') B.stages[+i].wake = t.checked ? clone(i > 0 ? B.stages[+i - 1].to : B.start) : null;
  else if (k === 'wakeOn') B.wake = t.checked ? clone(B.start) : null;
  else if (k === 'source') B.source = t.checked ? 'STORE' : null;
  else B[k] = t.checked;
  rerender();
});

/* ---------- Ansichten umschalten ---------- */
function route(){
  const h = location.hash.slice(1), drawer = ['baukasten', 'rechner', 'assistent'].includes(h) ? h : null;
  if ($('#tdrawers') && !$('#tdrawers').children.length)
    ['baukasten', 'rechner', 'assistent'].forEach(d => $('#tdrawers').appendChild($('#view-' + d)));
  document.querySelectorAll('body > .view, body > main.view').forEach(x => x.hidden = x.id !== 'view-tablett');
  $('#view-tablett').hidden = false;
  const fr = $('#tfront'), bk = $('#tback'), wasBack = !bk.hidden, toBack = !!drawer;
  if (toBack && !wasBack){ try { $('#f').value = zFormulaNow(); } catch(e) {} }
  const apply = () => {
    fr.hidden = toBack; bk.hidden = !toBack;
    ['baukasten', 'rechner', 'assistent'].forEach(d => $('#view-' + d).hidden = d !== drawer);
    document.querySelectorAll('[data-tdrawer]').forEach(b => { b.classList.toggle('on', b.dataset.tdrawer === drawer); b.setAttribute('aria-pressed', b.dataset.tdrawer === drawer); });
    if (drawer === 'baukasten'){ renderForm(); renderOut(); }
    if (drawer === 'assistent') renderWiz();
    if (drawer === 'rechner') show();
    if (!toBack) renderTablet();
    requestAnimationFrame(() => (toBack ? bk : fr).classList.remove('tflip'));
  };
  if (wasBack !== toBack && !matchMedia('(prefers-reduced-motion: reduce)').matches){
    (wasBack ? bk : fr).classList.add('tflip'); (toBack ? bk : fr).classList.add('tflip');
    setTimeout(apply, 280); window.scrollTo({top:0, behavior:'smooth'});
  } else apply();
}
window.addEventListener('hashchange', route);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-pron]'); if (!b) return;
  PRON = b.dataset.pron; try { localStorage.setItem('leypron', PRON); } catch(err) {}
  const sel = ['#tweave', '#zweave', '#wizweave', '#weave'].find(q => $(q) && !$(q).closest('.view').hidden); if (sel) renderWeave(sel);
});
document.addEventListener('input', e => {
  if (!e.target.classList.contains('nm')) return;
  NAME = e.target.value; try { localStorage.setItem('leyname', NAME); } catch(err) {}
  const box = e.target.closest('.phase'), all = combine(NAME);
  box.querySelector('.comb').textContent = all; box.querySelector('.combcopy').dataset.text = all;
  box.querySelector('.cnt').textContent = all.length + ' characters' + (all.length > 255 ? '. Too long for one chat line without an addon; for /e use the single lines above.' : '.');
});

/* =====================================================================
   LESEHILFE: jedes Zeichen einer Formel mit seiner Bedeutung darunter
   ===================================================================== */
function explainHtml(f){
  let toks; try { toks = lex(normalize(f)); } catch(e) { return ''; }
  const out = [];
  const chip = (g, m, cls = '') => out.push(`<div class="xp ${cls}"><div class="g">${esc(g)}</div><span>${m}</span></div>`);
  const readState = i => { const s = {dens:null, warm:0, cool:0, move:false, spark:null, psi:false}; let g = '';
    while (isQ(toks[i])){ const q = toks[i++]; g += q.text; if (q.t === 'DENS') s.dens = q.v; else if (q.t === 'SPARK') s.spark = q.n; else if (q.t === 'PSI') s.psi = true;
      else if (q.t === 'WARM') s.warm++; else if (q.t === 'COOL') s.cool++; else s.move = true; }
    return [s, g, i]; };
  const kv = parseFloat($('#key').value) || 1;
  let i = 0, inNot = false, seen = false;
  while (i < toks.length){
    const k = toks[i];
    if (isQ(k)){ const [s, g, j] = readState(i); i = j; seen = true;
      chip(g, (inNot ? 'forbidden: ' : '') + esc(describe(s)), inNot ? 'no' : ''); continue; }
    if (k.t === 'LWAKE'){ const [s, g, j] = readState(i + 1); i = j + (toks[j]?.t === 'RWAKE' ? 1 : 0);
      chip(`⟨${g}⟩`, (seen ? 'waking loop: waits here until: ' : 'sleeps, wakes at: ') + esc(describe(s)), 'wk'); continue; }
    if (k.t === 'ARROW'){
      const bt = k.keyed ? k.beats * kv : k.beats, c = bt * k.str;
      chip(k.text.replace(/\s+/g, ''), `Stage: ${fmt(bt)} beats × strength ${fmt(k.str)} = ${fmt(c)} vanyr${k.keyed ? `<br>◇ length depends on the place${kv !== 1 ? ` (here ×${fmt(kv)})` : ''}` : ''}${k.held ? '<br>⇒ held until it rests' : ''}`, 'ar');
    }
    else if (k.t === 'STEP') chip(k.text, k.n ? `Ledge ${k.dir === 'fort' ? 'away from me' : 'toward me'}, ${k.n} ${k.n === 1 ? 'notch' : 'notches'} (about ${k.n * SCHRITT_JE_KERBE} paces)<br>after it, it happens ${k.dir === 'fort' ? 'over there' : 'with me'}` : 'leap to a held place, no measured way', 'ar');
    else if (k.t === 'AREA'){ const r = Math.max(1, k.n); chip(k.text, `${k.kind === 'round' ? 'Basin: all around' : 'Wedge: forward'}, radius ${r} ${r === 1 ? 'notch' : 'notches'}<br>the whole working ×${r * r}`, 'ar'); }
    else if (k.t === 'REPEAT'){ const held = toks[i + 1]?.t === 'FERM';
      chip(k.text + (held ? FERM : ''), (k.n ? `begins again ${k.n} times` : 'begins again and again') + (held ? ', while held' : '')); if (held) i++; }
    else if (k.t === 'FERM') chip(k.text, k.n ? `held, ${k.n} breaths` : 'held, for as long as one holds');
    else if (k.t === 'NOT'){ inNot = true; }
    else if (k.t === 'RBRACE'){ inNot = false; }
    else if (k.t === 'HAND') chip('⌒', inNot ? 'forbidden: the practitioner must not be struck' : 'the practitioner', inNot ? 'no' : '');
    else if (k.t === 'END') chip('‖', 'end: holds itself afterwards');
    else if (k.t === 'BIND') chip('⌣', 'bound: stays so without anyone holding');
    else if (k.t === 'FROM') chip('←', 'takes its force from');
    else if (k.t === 'STORE') chip('◆', 'a store of force (stone)');
    else if (k.t === 'WELL') chip('⊛', inNot ? 'forbidden: the Well' : 'the Well');
    i++;
  }
  return `<div class="xps">${out.join('')}</div>`;
}

/* =====================================================================
   ASSISTENT: durchklicken statt bauen
   ===================================================================== */
const INTENTS = [
  {id:'attack',   name:'Attack',    txt:'Something is to be struck or harmed.'},
  {id:'protect',  name:'Protect',     txt:'Something is to be kept off or caught.'},
  {id:'provide',  name:'Provide', txt:'Something one needs is to be there: water, cold, a flame.'},
  {id:'improve',  name:'Improve',   txt:'An object is to become lastingly different.'},
  {id:'perceive', name:'Perceive and deceive', txt:'Something is to be read or veiled.'},
];
const SCHOOLS = {
  conj:  {name:'Conjuration',   how:'Moves a thing only along its density, that is, how gathered it is. Mending a broken stone belongs here too: the pieces are gathered.', signs:'ja'},
  trans: {name:'Transmutation', how:'Carries a thing along all its other qualities: warmth, motion, shape, place.', signs:'ja'},
  evoc:  {name:'Evocation',     how:'Gathers and carries, then lets the unheld condition fall where it is aimed. The target burns by the nature of heat. Its image is the bow.', signs:'ja'},
  ench:  {name:'Enchantment',  how:'Knots the tension into a hollow: the thing stays in its new condition without anyone holding it. Staying costs about ten times the getting there, paid from the residue.', signs:'ja'},
  abj:   {name:'Abjuration',    how:'Draws the tension tight so that no way opens. The only school that makes the Weave fast.', signs:'nein'},
  ill:   {name:'Illusion',      how:'Lays a veil between thing and sense. The thing stays as it is.', signs:'nein'},
  div:   {name:'Divination',    how:'Reads the Weave. It sounds with it without carrying, and moves nothing.', signs:'teils', signTxt:'the tuning mark ψ stands, the formulas from On Divination not yet.'},
};
const SCHOOLS_BY_INTENT = {attack:['evoc','ench'], protect:['conj','trans','abj'], provide:['conj','trans'], improve:['ench'], perceive:['div','ill']};
const EFFECTS = [
  {id:'water', intents:['provide'], schools:['conj','trans'], name:'Water from the air', what:'Gathers the damp of the air into water in the hand. What breath does by chance on a cold cup, on purpose and in a moment.',
   f:'○˄~ ─3◇×1→ ◑˄~ ─1×3→ ◕˅~ ─3×2⇒ ●˅ ‖ ∖{◑˄, ●˅˅, ⌒}', info:['Of Water Drawn from the Air','the air above his palm'], src:'General Theory, ch. 7'},
  {id:'ice', intents:['provide'], schools:['trans'], name:'Water to ice', what:'Cools water that is there until it sets. Dearer in a warm room than in winter.',
   f:'●˅ ─2◇×2⇒ ●˅˅ ‖ ∖{⌒}', info:['Of Water Made Ice','the water'], src:'First Workings, lesson 2'},
  {id:'candle', intents:['provide'], schools:['trans'], name:'Kindle a candle', what:'Warms the wick until it burns. Making it too hot is forbidden.',
   f:'˅ ─1×1→ ˄◑ ─1×1⇒ ˄● ‖ ∖{˄˄, ⌒}', info:['Of the Candle Kindled','the candle'], src:'First Workings, lesson 2'},
  {id:'frost', intents:['protect'], schools:['conj','trans'], name:'Frost Armor', what:'Gathers damp from the air and sets it as frost a finger’s breadth above the robe. No true shield, but gathered, ordered frost. Whoever files it under abjuration may be smiled at.',
   f:'○˄~ ─3×1→ ◑˄~ ─1×3→ ◕˅~ ─2×3→ ●˅˅~ ─3×2⇒ ●˅˅ ‖ ∖{◑˄, ⌒}', info:['Of Frost Laid as Armour','the air about him'], src:'First Workings, lesson 2'},
  {id:'blade', intents:['improve'], schools:['ench'], name:'Sharpen a blade', what:'Gathers the steel of the edge and binds it there. Unbound, it would be dull again within the hour.',
   f:'◔ ─4×1→ ◑ ─2×2→ ● ⌣', info:['Of the Edge Made Keen','the blade'], src:'General Theory, ch. 9'},
  {id:'flame', intents:['attack','improve'], schools:['ench'], name:'Flame blade', what:'A sleeping enchantment: it wakes at the blow and turns part of its force into heat. So it never runs dry.',
   f:'⟨~●⟩ ─2×1→ ~● ─2×1→ ˄● ─2×2⇒ ˄●~ ‖ ∖{⌒} ⌣', info:['Of the Blade That Burns When It Strikes','the blade'], src:'General Theory, ch. 9'},
  {id:'broom', intents:['improve'], schools:['ench'], name:'The broom that sweeps alone', what:'A working enchantment: it wakes itself again and again while dust lies, and takes its force from a small stone. A morning’s work.',
   f:'↺ ⟨◔⟩ ─1×1→ ● ‖ ⌣ ← ◆', info:['Of the Broom That Sweeps Alone','the broom'], src:'General Theory, ch. 9'},
  {id:'nova', intents:['attack','protect'], schools:['evoc','trans'], name:'Frost Nova', what:'Cools the air at the practitioner twice over and lays it as a basin all around, two notches wide. Whoever stands in it freezes fast. Not the practitioner: the formula forbids it.',
   f:'○˄~ ─1×1→ ◑˄~ ─1×3⇒⊔·· ●˅˅ ‖ ∖{◑˄, ⌒}', info:['Of Frost Cast Down About Him','the ground about him'], src:'decision on shape, 24 Nov'},
  {id:'blizzard', intents:['attack'], schools:['evoc'], name:'Blizzard', what:'The core of a frostbolt, sent three notches away and spread as a basin, three times again while held. The waves fall in the rhythm of breath.',
   f:'○˄~ ─1×1→ ◑˄~ ─1×3→ ●˅˅ ─2×2→╲···⊔·· ●˅˅~ ↺···' + FERM + ' ∖{◑˄, ⌒}', info:['Of Ice Let Fall from the Air','the air above them'], src:'decision on time, 24 Nov'},
  {id:'missiles', intents:['attack'], schools:['evoc'], name:'Arcane Missiles', what:'Free force, gathered, condensed and sent away unheld, three times again while held. If attention breaks, the rest do not come.',
   f:'✦· ─1×½→ ✦·· ─1×4→ ✦··· ─2×2→╲··· ✦···~ ↺···' + FERM + ' ∖{⌒}', info:['Of Force Loosed in Bolts','the air before him'], src:'decision on free force, 24 Nov'},
  {id:'coldfall', intents:['attack'], schools:['evoc'], name:'Cold strike (draft)', what:'Gathers cold air, cools it twice over and lets it fall unheld upon the target. The line steps down before the last condition: it falls three notches away from me. No ‖: the effect does not hold. A small exercise, not a frostbolt.',
   f:'○˅~ ─2×1→ ◑˅~ ─1×2→ ◕˅˅~ ─1×3→╲··· ●˅˅~ ∖{⌒}', info:['Of Cold Let Fall','the air before him'], src:'draft, not from the books', draft:true,
   note:'A placeholder, not a confirmed formula. The confirmed frostbolt is in “Build a spell”.'},
];
const KEYS_TXT = [[0.5, 'The place helps', 'e.g. ice in winter'], [1, 'Ordinary', 'as written'], [2, 'The place works against it', 'e.g. ice in a warm room'], [5, 'Strongly against', 'e.g. ice beside the forge']];

let W = {step:1, intent:null, school:null, effect:null, object:''};
const costOf = f => { try { return run(parse(lex(f)), {...OPT(), key:1, store:120}); } catch(e) { return null; } };

function renderWiz(){
  const steps = ['Intent', 'School', 'Effect', 'Result'];
  let h = `<ol class="stepper">${steps.map((s, i) => `<li class="${W.step === i + 1 ? 'on' : W.step > i + 1 ? 'done' : ''}">
    ${W.step > i + 1 ? `<button type="button" data-wiz="goto" data-i="${i + 1}">${i + 1}. ${s}</button>` : `<span>${i + 1}. ${s}</span>`}</li>`).join('')}</ol>`;

  if (W.step === 1){
    h += `<h2>What should the spell do?</h2><div class="cards">${INTENTS.map(t => {
      const n = EFFECTS.filter(e => e.intents.includes(t.id)).length;
      return `<button type="button" class="card" data-wiz="intent" data-id="${t.id}"><b>${t.name}</b><span>${t.txt}</span><small>${n ? n + (n === 1 ? ' effect' : ' effects') : 'no formulas yet'}</small></button>`; }).join('')}</div>`;
  }
  if (W.step === 2){
    const it = INTENTS.find(x => x.id === W.intent);
    h += `<h2>Through which school?</h2><p class="lede" style="margin:0 0 16px">A school is its own way of dealing with the Weave. For <b>${it.name}</b> these come into question:</p>
      <div class="cards">${SCHOOLS_BY_INTENT[W.intent].map(id => { const s = SCHOOLS[id];
        const n = EFFECTS.filter(e => e.intents.includes(W.intent) && e.schools.includes(id)).length;
        return `<button type="button" class="card" data-wiz="school" data-id="${id}"><b>${s.name}</b><span>${s.how}</span>
          <small class="${s.signs === 'nein' ? 'miss' : ''}">${s.signs === 'nein' ? 'The script has no signs for this school yet' : s.signs === 'teils' ? 'Signs: ' + s.signTxt : 'signs exist'}${n ? ' · ' + n + (n === 1 ? ' effect' : ' effects') : ''}</small></button>`; }).join('')}</div>`;
  }
  if (W.step === 3){
    const s = SCHOOLS[W.school], list = EFFECTS.filter(e => e.intents.includes(W.intent) && e.schools.includes(W.school));
    h += `<h2>Which effect?</h2><p class="lede" style="margin:0 0 16px"><b>${s.name}:</b> ${s.how}</p>`;
    if (!list.length) h += `<div class="empty"><b>No formula here yet.</b> ${s.signs === 'nein'
      ? `The school of the Weave writes density, warmth, motion, place, area, free force and reading. Signs for ${s.name} are missing.`
      : 'No effect has been worked out for this combination yet.'}</div>`;
    else h += `<div class="cards">${list.map(e => { const r = costOf(e.f);
      return `<button type="button" class="card" data-wiz="effect" data-id="${e.id}"><b>${e.name}</b><span>${e.what}</span>
        <small class="${e.draft ? 'miss' : ''}">${r ? fmt(r.change) + ' vanyr' + (r.binding ? ' + ' + fmt(r.binding) + ' binding' : '') : ''} · ${e.src}</small></button>`; }).join('')}</div>`;
  }
  if (W.step === 4){
    const e = EFFECTS.find(x => x.id === W.effect);
    const keyed = /◇/.test(e.f), key = parseFloat($('#key').value) || 1;
    h += `<h2>${esc(e.name)}</h2><p class="lede" style="margin:0 0 6px">${e.what}</p>
      ${e.note ? `<div class="empty" style="margin:10px 0">${e.note}</div>` : ''}
      <div class="tune">
        <div><label for="w-obj">Worked upon what? (goes into the emotes)</label><input id="w-obj" data-wizin="object" value="${esc(W.object)}"></div>
        ${keyed ? `<div><label>Where is it worked? <span class="hint">A stage marked ◇ takes longer or shorter depending on the place.</span></label>
          <div class="seg">${KEYS_TXT.map(([v, n, ex]) => `<button type="button" class="t ${key === v ? 'on' : ''}" data-wiz="key" data-v="${v}" title="${esc(ex)}">${n}<small>${ex}</small></button>`).join('')}</div></div>` : ''}
      </div>
      <div class="res">
        <div><label>Formula</label><p style="margin:0;font-style:italic">${esc(B.title)}</p><div class="fbig g">${esc(formulaOf(B))}</div>
          <label>What each sign means</label>${explainHtml(formulaOf(B))}
          <label style="margin-top:16px">In the house script</label><div class="leybox" id="wizley" style="margin-top:6px"></div></div>
        <aside id="wizout"></aside>
      </div>
      <div class="ex" style="margin-top:16px"><button type="button" data-wiz="tobau">Keep building in Fine-tune</button><button type="button" data-wiz="restart">Start a new spell</button></div>
      <h2 style="margin-top:40px">How to weave it</h2>
      <p class="lede" style="margin:0 0 16px">Five steps after chapter 4. The emotes start in lower case because WoW puts the name in front.</p>
      <div id="wizweave"></div>`;
  }
  $('#wiz').innerHTML = h;
  if (W.step === 4) wizResult();
}
function wizResult(){
  const f = formulaOf(B);
  try {
    const toks = lex(f), ast = parse(toks), r = run(ast, OPT());
    lastRun = {ast, r};
    $('#wizout').innerHTML = `<label>Force of ${r.reps || r.areaF > 1 || r.hold ? 'the whole working' : 'the change'}</label><div class="big" style="font-size:64px">${fmt(r.change)}<small>vanyr</small></div>
      ${factsHtml(r, false)}
      <div class="facts" style="margin-top:0"><div><span>An apprentice (about ${LEHRLING}) manages it</span><b>${r.change >= LEHRLING ? 'not at all' : r.change ? fmt(Math.floor(LEHRLING / r.change)) + ' times' : '–'}</b></div></div>
      <ul class="notes" style="margin-top:14px">${r.notes.filter(n => n[0] !== 'ok' || /holds together/.test(n[1])).map(([l, m]) => `<li class="${l}">${m}</li>`).join('')}</ul>`;
    leyDraw(toks, '#wizley');
  } catch(e){ lastRun = null; $('#wizout').innerHTML = `<p class="hint">${esc(e.message)}</p>`; }
  renderWeave('#wizweave');
}
function copyBtn(b){
  const t = b.dataset.text, old = b.textContent;
  navigator.clipboard.writeText(t).then(() => { b.textContent = 'Copied'; setTimeout(() => b.textContent = old, 1200); })
    .catch(() => { b.textContent = 'Please select it'; });
}
$('#view-assistent').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.act === 'copy') return copyBtn(b);
  if (b.dataset.act === 'alt'){ B.alt[b.dataset.slot] = (B.alt[b.dataset.slot] || 0) + 1; renderWeave('#wizweave'); saveB(); return; }
  const a = b.dataset.wiz; if (!a) return;
  if (a === 'goto') W.step = +b.dataset.i;
  if (a === 'intent'){ W.intent = b.dataset.id; W.step = 2; }
  if (a === 'school'){ W.school = b.dataset.id; W.step = 3; }
  if (a === 'effect'){ const ef = EFFECTS.find(x => x.id === b.dataset.id); W.effect = ef.id; W.object = ef.info[1];
    B = astToB(parse(lex(normalize(ef.f))), ef.info); $('#key').value = 1; saveB(); W.step = 4; }
  if (a === 'key'){ $('#key').value = b.dataset.v; }
  if (a === 'tobau'){ renderForm(); location.hash = 'baukasten'; return; }
  if (a === 'restart') W = {step:1, intent:null, school:null, effect:null, object:''};
  renderWiz();
  if (a !== 'key') $('#wiz').scrollIntoView({block:'start', behavior:'smooth'});
});
$('#view-assistent').addEventListener('input', e => {
  if (e.target.dataset.wizin === 'object'){ W.object = B.object = e.target.value; saveB(); renderWeave('#wizweave'); }
});

/* =====================================================================
   ZAUBER BAUEN: in Spielsprache wählen, die Formel entsteht von selbst.
   Jede Wahl ist ein fester Baustein der Schrift:
   Was   = der Kern (Stufen bis zum gesammelten Zustand, aus dem Grundstock)
   Wohin = Sendestufe ─2×2→ mit Absatz, und/oder Mulde (Wanne, Keil)
   Wie lange = Linienende (fällt, ‖ ruht, 𝄐 gehalten, ↺ wiederholt, ⌣ gebunden)
   ===================================================================== */
const Z_ELEM = [
  {id:'frost', name:'Frost', g:'˅˅', txt:'Gather the damp of the air and cool it twice over.', start:'○˄~', core:[['1×1','◑˄~'],['1×3','●˅˅']], forbid:['◑˄'], obj:'the air before him'},
  {id:'fire', name:'Fire', g:'˄', txt:'Gather what is already warm until it burns.', start:'˄◔', core:[['2×1','˄◑'],['1×3','˄●']], forbid:[], obj:'the air before him'},
  {id:'arcane', name:'Arcane', g:'✦', txt:'Gather and condense free force, with no carrier.', start:'✦·', core:[['1×½','✦··'],['1×4','✦···']], forbid:[], obj:'the air before him'},
  {id:'water', name:'Water', g:'●', txt:'Gather the damp of the air into water. Depends on the place.', start:'○˄~', core:[['3◇×1','◑˄~'],['1×3','◕˅~'],['3×2','●˅']], forbid:['◑˄','●˅˅'], obj:'the air above his palm'},
];
const Z_FORM = [
  {id:'here', name:'Here, with me', txt:'It comes about in the hand or on the thing before me. No sending.'},
  {id:'bolt', name:'Bolt at a target', txt:'Sent away, one target. The sending stage costs 4 vanyr.', dist:true},
  {id:'nova', name:'Area around me', txt:'A basin all around. The whole working × radius².', rad:true},
  {id:'cone', name:'Cone before me', txt:'A wedge forward. The whole working × radius².', rad:true},
  {id:'zone', name:'Area at the target', txt:'First sent away, then spread as a basin.', dist:true, rad:true},
];
const Z_DUR = [
  {id:'once', name:'Once, then it falls', txt:'Unheld. What happens after is nature’s doing.'},
  {id:'stay', name:'Stays put', txt:'Holds itself until it passes (ice thaws).'},
  {id:'hold', name:'Held', txt:'Stands as long as I hold it. Costs per breath.', breaths:true},
  {id:'repeat', name:'Repeats while I hold', txt:'Begins again several times. Each wave costs the whole working.', reps:true},
  {id:'bind', name:'Bound', txt:'Stays without me. About ten times dearer, from the residue.'},
];
// bekannte Zauber: wer genau das baut, bekommt den Namen dazu
const Z_KNOWN = [
  ['○˄~ ─1×1→ ◑˄~ ─1×3→ ●˅˅ ─2×2→╲·· ●˅˅~ ∖{◑˄, ⌒}', 'Frostbolt', 'rank 1, 25 mana'],
  ['˄◔ ─2×1→ ˄◑ ─1×3→ ˄● ─2×2→╲··· ˄●~ ∖{⌒}', 'Fireball', 'rank 1, 30 mana'],
  ['○˄~ ─1×1→ ◑˄~ ─1×3⇒⊔·· ●˅˅ ‖ ∖{◑˄, ⌒}', 'Frost Nova', 'rank 1, 55 mana'],
  ['○˄~ ─1×1→ ◑˄~ ─1×3→ ●˅˅ ─2×2→╲···⊔·· ●˅˅~ ↺···' + FERM + ' ∖{◑˄, ⌒}', 'Blizzard', 'rank 1, 320 mana'],
  ['✦· ─1×½→ ✦·· ─1×4→ ✦··· ─2×2→╲··· ✦···~ ↺···' + FERM + ' ∖{⌒}', 'Arcane Missiles', 'rank 1, 85 mana'],
  ['○˄~ ─3◇×1→ ◑˄~ ─1×3→ ◕˅~ ─3×2⇒ ●˅ ‖ ∖{◑˄, ●˅˅, ⌒}', 'Conjure Water', 'General Theory, ch. 7'],
];
let Z = {elem:'frost', form:'bolt', dur:'once', dist:2, rad:2, reps:3, breaths:0, spare:true};
try { const s = JSON.parse(localStorage.getItem('leyzauber')); if (s && s.elem) Z = Object.assign(Z, s); } catch(e) {}

function zFormula(z){
  const E = Z_ELEM.find(e => e.id === z.elem), F = Z_FORM.find(f => f.id === z.form);
  const sent = z.form === 'bolt' || z.form === 'zone', area = z.form === 'nova' ? '⊔' : z.form === 'cone' ? '<' : z.form === 'zone' ? '⊔' : '';
  const keepsStill = z.dur === 'stay' || z.dur === 'hold' || z.dur === 'bind';
  const last = E.core[E.core.length - 1][1];
  // das Ende: Gesendetes fliegt (~), Liegendes ruht
  const fin = s => keepsStill ? s.replace('~', '') : (s.includes('~') ? s : s + '~');
  let f = E.start;
  E.core.forEach(([c, to], i) => {
    const isLast = i === E.core.length - 1;
    let arrow = ` ─${c}${!sent && isLast && keepsStill ? '⇒' : '→'}`;
    if (!sent && isLast && area) arrow += area + '·'.repeat(z.rad);
    f += arrow + ' ' + (!sent && isLast ? fin(to) : to);
  });
  if (sent) f += ` ─2×2${keepsStill ? '⇒' : '→'}╲${'·'.repeat(z.dist)}${area ? area + '·'.repeat(z.rad) : ''} ${fin(last)}`;
  if (z.dur === 'stay' || z.dur === 'bind') f += ' ‖';
  if (z.dur === 'hold') f += ' ' + FERM + '·'.repeat(z.breaths);
  if (z.dur === 'repeat') f += ' ↺' + '·'.repeat(z.reps) + FERM;
  const no = [...E.forbid, ...(z.spare ? ['⌒'] : [])];
  if (no.length) f += ` ∖{${no.join(', ')}}`;
  if (z.dur === 'bind') f += ' ⌣';
  return f;
}


// Klartext: was der Zauber tut, für den Spieltisch
const Z_DOES = {
  frost:  {make:'draw damp out of the air and cool it until it turns to ice', hit:'Whoever is struck freezes: ice and cold harm and slow', lie:'The ground ices over; whoever stands in it freezes fast until it thaws', lieHere:'The ice stays until it thaws'},
  fire:   {make:'gather warmth until it burns', hit:'Whoever is struck burns', lie:'It burns on where it lies until nothing is left to burn', lieHere:'A flame stands there and burns until nothing is left to burn'},
  arcane: {make:'gather free force and condense it', hit:'The force strikes without order into whatever it meets: pure arcane harm', lie:'Gathered force stands still in the air and harms no one, as long as it does not fall', lieHere:'Gathered force stands still in your hand and does nothing, as long as it does not fall'},
  water:  {make:'gather the damp of the air into water', hit:'Water strikes, wet but hardly dangerous', lie:'The ground grows wet', lieHere:'Clear water lies there, fit to drink'},
};
const Z_LIKE = {'arcane.nova':'Arcane Explosion', 'frost.cone':'Cone of Cold', 'fire.zone':'Flamestrike', 'frost.zone':'Blizzard', 'arcane.bolt':'Arcane Missiles', 'frost.bolt':'Frostbolt', 'fire.bolt':'Fireball', 'frost.nova':'Frost Nova', 'water.here':'Conjure Water'};
function zText(z, r){
  const D = Z_DOES[z.elem], st = n => `${n * SCHRITT_JE_KERBE} paces`;
  const where = {here:'in your hand or on the thing before you', bolt:`at a target up to ${st(z.dist)} away`, nova:`all around you for ${st(z.rad)}`,
    cone:`in a cone ${st(z.rad)} deep before you`, zone:`on an area of ${st(z.rad)} radius, up to ${st(z.dist)} away`}[z.form];
  const area = z.form === 'nova' || z.form === 'cone' || z.form === 'zone';
  const falls = z.dur === 'once' || z.dur === 'repeat';
  let t = z.form === 'bolt' ? `You ${D.make}, and hurl it ${where}. ` : `You ${D.make}, and let it ${falls ? 'come down' : 'come about'} ${where}. `;
  t += falls ? `${D.hit}${area ? ', that is, everything standing in the area' : z.form === 'bolt' ? '; only the one target is struck' : ''}. ` : `${area ? D.lie : D.lieHere}. `;
  if (z.dur === 'repeat') t += `This repeats ${z.reps} times in a row while you keep your attention on it; if it breaks, the remaining waves do not come. `;
  if (z.dur === 'hold') t += z.breaths ? `It stands for ${z.breaths} breaths while you hold it. ` : 'It stands as long as you hold it; if attention breaks, it is over. ';
  if (z.dur === 'stay') t += 'You need hold nothing. ';
  if (z.dur === 'bind') t += 'It stays for good without anyone holding it; binding takes long and costs about ten times as much. ';
  t += z.spare ? 'It does not strike you.' : 'Careful: you are not shielded and may be struck yourself.';
  return t;
}
function zFacts(z, r){
  const st = n => `${n * SCHRITT_JE_KERBE} paces`;
  const rows = [
    ['Target', {here:'none, with you', bolt:'one target', nova:'everything around you', cone:'everything before you', zone:'everything in the area'}[z.form]],
    ['Range', z.form === 'bolt' || z.form === 'zone' ? st(z.dist) : 'at the practitioner'],
    ['Area', z.form === 'nova' || z.form === 'cone' || z.form === 'zone' ? `${z.form === 'cone' ? 'cone' : 'all around'}, ${st(z.rad)}` : 'none'],
    ['Duration', {once:'at once, one time', stay:'stays until it passes', hold:z.breaths ? `held ${z.breaths} breaths` : 'as long as held', repeat:`${z.reps} waves, held`, bind:'bound for good'}[z.dur]],
    ['Interruptible', z.dur === 'hold' || z.dur === 'repeat' ? 'yes, if attention breaks it ends' : 'no, once worked it works'],
  ];
  return `<div class="facts zsteck">${rows.map(([a, b]) => `<div><span>${a}</span><b>${esc(b)}</b></div>`).join('')}</div>`;
}

function zCard(kind, item, on){
  return `<button type="button" class="card zc ${on ? 'on' : ''}" data-z="${kind}" data-id="${item.id}" aria-pressed="${on}">
    <b>${item.g ? `<span class="g">${esc(item.g)}</span> ` : ''}${esc(item.name)}</b><span>${esc(item.txt)}</span></button>`;
}
function zNums(key, label, vals, cur, fmtv){
  return `<div class="zn"><label>${label}</label><div class="seg" role="group" aria-label="${esc(label)}">${vals.map(v =>
    `<button type="button" class="t ${cur === v ? 'on' : ''}" data-zn="${key}" data-v="${v}">${fmtv(v)}</button>`).join('')}</div></div>`;
}
/* ---------- Was willst du? Die Arten von Zaubern ---------- */
const Z_MODES = [
  {id:'loose', name:'Call up and let loose', txt:'Make frost, fire, force or water and let it work: bolts, areas, waves.'},
  {id:'change', name:'Change a thing', txt:'Make something that is already there warmer, colder, firmer, looser, moving or still.'},
  {id:'move', name:'Move', txt:'Fetch, throw, slow a fall, leap.', soon:'coming next'},
  {id:'trigger', name:'Enchant with a trigger', txt:'Something sleeps upon a thing and wakes at a condition.', soon:'coming next'},
  {id:'read', name:'Read', txt:'Sense and read what lies in the Weave.', soon:'waiting for On Divination'},
  {id:'ward', name:'Ward, deceive, mind', txt:'Mana Shield, Counterspell, Polymorph, Invisibility.', soon:'The script has no signs for these yet'},
];

/* ---------- Ein Ding verändern ----------
   Anfangs- und Zielzustand ergeben die Stufen: erst die Dichte (sammeln oder zerstreuen),
   dann die Wärme (mit ◇, weil der Ort hilft oder dagegen arbeitet), dann die Bewegung.
   Für die Kosten gibt es noch keine Regel (Schritt 2 im Grundstock): je Grad Änderung
   ein Schlag bei Stärke 2, Bewegung 1×1. Wo eine geprüfte Formel existiert, gilt diese. */
const C_THINGS = [
  {id:'water', name:'Water in a cup', acc:'the water in the cup', obj:'the water in the cup', start:{dens:4, temp:-1, move:false}, effects:[
    {id:'freeze', name:'Freeze it', to:{dens:4, temp:-2, move:false}, does:'The water turns to ice.'},
    {id:'warm', name:'Warm it', to:{dens:4, temp:1, move:false}, does:'The water grows warm, good for tea or cold hands.'},
    {id:'vapour', name:'Let it evaporate', to:{dens:0, temp:1, move:true}, does:'The water rises into the air as warm vapour.'}]},
  {id:'candle', name:'Candle', acc:'the candle', obj:'the candle', start:{dens:null, temp:-1, move:false}, effects:[
    {id:'light', name:'Light it', to:{dens:4, temp:1, move:false}, does:'The wick catches and burns quietly.'}]},
  {id:'blade', name:'Blade', acc:'the blade', obj:'the blade', start:{dens:1, temp:0, move:false}, effects:[
    {id:'sharpen', name:'Sharpen it', to:{dens:4, temp:0, move:false}, does:'The steel of the edge gathers; the blade grows keen.'},
    {id:'glow', name:'Make it glow', to:{dens:1, temp:2, move:false}, does:'The steel grows red-hot, for the forge or as a threat.'}]},
  {id:'stone', name:'Cracked stone', acc:'the cracked stone', obj:'the cracked stone', start:{dens:2, temp:0, move:false}, effects:[
    {id:'mend', name:'Mend it', to:{dens:4, temp:0, move:false}, does:'The pieces gather; the crack closes.'},
    {id:'crumble', name:'Crumble it', to:{dens:0, temp:0, move:false}, does:'The stone falls apart into grit and dust.'}]},
  {id:'air', name:'Air in a room', acc:'the air in the room', obj:'the air of the room', start:{dens:0, temp:1, move:true}, effects:[
    {id:'cool', name:'Cool it', to:{dens:0, temp:-1, move:true}, does:'The air turns cool and fresh.'},
    {id:'calm', name:'Calm it', to:{dens:0, temp:1, move:false}, does:'Draught and wind die down; the air stands still.'},
    {id:'warm', name:'Warm it', to:{dens:0, temp:2, move:true}, does:'The air grows warm as beside a stove.'}]},
];
const C_DUR = [
  {id:'stay', name:'Stays so', txt:'Holds itself until nature takes it back (ice thaws, water cools).'},
  {id:'hold', name:'Only while I hold', txt:'Then it goes back. Costs per breath.', breaths:true},
  {id:'bind', name:'Bound for good', txt:'Stays so forever. About ten times dearer, from the residue.'},
];
// geprüfte Formeln aus den Büchern: Ding.Wirkung, mit der Dauer, für die sie geschrieben sind.
// Wählt man eine andere Dauer, bleiben Stufen und Verbote, nur das Ende ändert sich.
const C_KNOWN = {
  'water.freeze':{full:'●˅ ─2◇×2⇒ ●˅˅ ‖ ∖{⌒}', core:'●˅ ─2◇×2→ ●˅˅', forbid:[], dur:'stay', name:'Water to ice', src:'First Workings, lesson 2'},
  'candle.light':{full:'˅ ─1×1→ ◑˄ ─1×1⇒ ●˄ ‖ ∖{˄˄, ⌒}', core:'˅ ─1×1→ ◑˄ ─1×1→ ●˄', forbid:['˄˄'], dur:'stay', name:'Kindle a candle', src:'First Workings, lesson 2'},
  'blade.sharpen':{full:'◔ ─4×1→ ◑ ─2×2→ ● ⌣', core:'◔ ─4×1→ ◑ ─2×2→ ●', forbid:[], dur:'bind', name:'Sharpen a blade', src:'General Theory, ch. 9'},
};
const C_END = (z, f) => f + (z.cdur === 'stay' || z.cdur === 'bind' ? ' ‖' : '') + (z.cdur === 'hold' ? ' ' + FERM + '·'.repeat(z.breaths) : '');
const sState = s => ({kind:'ding', dens:s.dens, amt:0, temp:s.temp, move:s.move});
function cFormula(z){
  const T = C_THINGS.find(t => t.id === z.thing), E = T.effects.find(e => e.id === z.eff) || T.effects[0];
  const kn = C_KNOWN[`${T.id}.${E.id}`];
  if (kn){
    if (kn.dur === z.cdur && z.spare) return {f:kn.full, known:kn, exact:true, T, E};
    const i = kn.core.lastIndexOf('→');
    let f = C_END(z, kn.core.slice(0, i) + '⇒' + kn.core.slice(i + 1));
    const no = [...kn.forbid, ...(z.spare ? ['⌒'] : [])];
    if (no.length) f += ` ∖{${no.join(', ')}}`;
    if (z.cdur === 'bind') f += ' ⌣';
    return {f, known:kn, exact:false, T, E};
  }
  const a = T.start, b = E.to, steps = [];
  let cur = {...a};
  const dd = (b.dens ?? 0) - (cur.dens ?? 0);
  if (b.dens !== null && b.dens !== cur.dens){ cur = {...cur, dens:b.dens}; steps.push({beats:Math.abs(dd) || 1, str:2, key:false, to:{...cur}}); }
  if (b.temp !== cur.temp){ const dt = Math.abs(b.temp - cur.temp); cur = {...cur, temp:b.temp}; steps.push({beats:dt, str:2, key:true, to:{...cur}}); }
  if (b.move !== cur.move){ cur = {...cur, move:b.move}; steps.push({beats:1, str:1, key:false, to:{...cur}}); }
  let f = stStr(sState(a)) || '·';
  steps.forEach((s, i) => { const last = i === steps.length - 1;
    f += ` ─${s.beats}${s.key ? '◇' : ''}×${s.str}${last ? '⇒' : '→'} ${stStr(sState(s.to))}`; });
  f = C_END(z, f);
  // nicht zu weit treiben: der nächste Grad in Richtung der Wärme-Änderung ist verboten
  const no = [];
  if (b.temp !== a.temp){ const nt = b.temp + Math.sign(b.temp - a.temp); if (nt >= -2 && nt <= 2) no.push(stStr(sState({dens:null, temp:nt, move:b.move}))); }
  if (z.spare) no.push('⌒');
  if (no.length) f += ` ∖{${no.join(', ')}}`;
  if (z.cdur === 'bind') f += ' ⌣';
  return {f, known:null, T, E};
}
function cText(z, T, E){
  const dur = {stay:'Afterwards it holds itself until nature takes it back.', hold:z.breaths ? `It stays so for ${z.breaths} breaths while you hold it; then it goes back.` : 'It stays so as long as you hold it; if attention breaks, it goes back.', bind:'It stays so for good without anyone holding it. Binding takes as long as a meal or longer.'}[z.cdur];
  return `You take ${T.acc} in hand. ${E.does} ${dur} ${z.spare ? 'It does not touch you.' : 'Careful: you are not exempt.'}`;
}
function cFacts(z, T, E, f){
  const S = s => describe(toAstState(sState(s)));
  const rows = [['Thing', T.name], ['Before', S(T.start)], ['After', S(E.to)],
    ['Duration', {stay:'stays until nature takes it back', hold:z.breaths ? `held ${z.breaths} breaths` : 'as long as held', bind:'bound for good'}[z.cdur]],
    ['Depends on the place', /◇/.test(f) ? 'yes, warmth and cold' : 'no']];
  return `<div class="facts zsteck">${rows.map(([a, b]) => `<div><span>${a}</span><b>${esc(b)}</b></div>`).join('')}</div>`;
}

function renderZauber(){
  if (!Z.mode) Z.mode = 'loose';
  if (!Z.thing) Object.assign(Z, {thing:'water', eff:'freeze', cdur:'stay'});
  const modes = `<div class="zstep"><h3>What do you want?</h3><div class="cards zmodes">${Z_MODES.map(m => m.soon
    ? `<div class="card zc zoff" aria-disabled="true"><b>${esc(m.name)}</b><span>${esc(m.txt)}</span><small class="miss">${esc(m.soon)}</small></div>`
    : `<button type="button" class="card zc ${Z.mode === m.id ? 'on' : ''}" data-z="mode" data-id="${m.id}" aria-pressed="${Z.mode === m.id}"><b>${esc(m.name)}</b><span>${esc(m.txt)}</span></button>`).join('')}</div></div>`;
  let body = '';
  if (Z.mode === 'loose'){
    const F = Z_FORM.find(f => f.id === Z.form), D = Z_DUR.find(d => d.id === Z.dur);
    const opts = [];
    if (F.dist) opts.push(zNums('dist', 'How far?', [1,2,3,4,5,6,8,10], Z.dist, v => `${v * SCHRITT_JE_KERBE} paces`));
    if (F.rad) opts.push(zNums('rad', 'How large? (radius)', [1,2,3,4], Z.rad, v => `${v * SCHRITT_JE_KERBE} paces`));
    if (D.reps) opts.push(zNums('reps', 'How many waves?', [2,3,4,5,6,8], Z.reps, v => `${v}×`));
    if (D.breaths) opts.push(zNums('breaths', 'How long?', [0,3,5,10], Z.breaths, v => v ? `${v} breaths` : 'as long as I like'));
    body = `
    <div class="zstep"><h3>1. What?</h3><div class="cards">${Z_ELEM.map(e => zCard('elem', e, Z.elem === e.id)).join('')}</div></div>
    <div class="zstep"><h3>2. Where?</h3><div class="cards">${Z_FORM.map(f => zCard('form', f, Z.form === f.id)).join('')}</div></div>
    <div class="zstep"><h3>3. How long?</h3><div class="cards">${Z_DUR.map(d => zCard('dur', d, Z.dur === d.id)).join('')}</div></div>
    <div class="zstep"><h3>4. Details</h3>${opts.join('')}
      ${chk('zspare', '⌒ spare myself', Z.spare)}</div>`;
  } else {
    const T = C_THINGS.find(t => t.id === Z.thing);
    if (!T.effects.some(e => e.id === Z.eff)) Z.eff = T.effects[0].id;
    const r = cFormula(Z), keyed = /◇/.test(r.f), key = parseFloat($('#key').value) || 1;
    const effCards = T.effects.map(e => zCard('eff', {...e, txt:e.does}, Z.eff === e.id)).join('');
    body = `
    <div class="zstep"><h3>1. Which thing?</h3><div class="cards">${C_THINGS.map(t => zCard('thing', {...t, txt:describe(toAstState(sState(t.start)))}, Z.thing === t.id)).join('')}</div>
      <p class="hint">Another thing? In Fine-tune any starting condition can be set.</p></div>
    <div class="zstep"><h3>2. What should happen?</h3><div class="cards">${effCards}</div></div>
    <div class="zstep"><h3>3. How long?</h3><div class="cards">${C_DUR.map(d => zCard('cdur', d, Z.cdur === d.id)).join('')}</div></div>
    <div class="zstep"><h3>4. Details</h3>
      ${Z.cdur === 'hold' ? zNums('breaths', 'How long?', [0,3,5,10], Z.breaths, v => v ? `${v} breaths` : 'as long as I like') : ''}
      ${keyed ? `<div class="zn"><label>Where is it worked?</label><div class="seg">${KEYS_TXT.map(([v, n, ex]) => `<button type="button" class="t ${key === v ? 'on' : ''}" data-zkey="${v}" title="${esc(ex)}">${n}<small>${ex}</small></button>`).join('')}</div></div>` : ''}
      ${chk('zspare', '⌒ spare myself', Z.spare)}</div>`;
  }
  $('#zform').innerHTML = modes + body;
  zResult();
  try { localStorage.setItem('leyzauber', JSON.stringify(Z)); } catch(e) {}
}
function zFormulaNow(){ return gFormula(Z).f; }
function zResult(){
  let f, head, does, facts, obj, title;
  if (Z.mode === 'change'){
    const c = cFormula(Z); f = c.f; obj = c.T.obj; title = c.known ? c.known.name : '';
    head = c.known ? `<p class="zknown">${c.exact ? 'This is' : 'A variant of'} <b>${esc(c.known.name)}</b> <span>${esc(c.known.src)}${c.exact ? ', confirmed formula' : ', with another duration; stages from the confirmed formula'}</span></p>`
      : `<p class="zknown"><b>Your own spell</b><span>derived from beginning and end; the costs are estimated, the cost rule is still open</span></p>`;
  } else {
    f = zFormula(Z); const E = Z_ELEM.find(e => e.id === Z.elem), known = Z_KNOWN.find(k => k[0] === f); obj = E.obj; title = known ? known[1] : '';
    head = known ? `<p class="zknown">This is <b>${esc(known[1])}</b> <span>${esc(known[2])}</span></p>`
      : `<p class="zknown"><b>Your own spell</b><span>${Z_LIKE[Z.elem + '.' + Z.form] ? `related to ${esc(Z_LIKE[Z.elem + '.' + Z.form])}, but measured differently` : 'derived from the building blocks, not confirmed'}</span></p>`;
  }
  try {
    const toks = lex(normalize(f)), ast = parse(toks), r = run(ast, OPT());
    B = fixB(astToB(ast, [title, obj])); saveB();
    lastRun = {ast, r};
    if (Z.mode === 'change'){ const c = cFormula(Z); does = cText(Z, c.T, c.E); facts = cFacts(Z, c.T, c.E, f); }
    else { does = zText(Z, r); facts = zFacts(Z, r); }
    const bad = r.notes.filter(n => n[0] !== 'ok');
    $('#zout').innerHTML = `${head}
      <p class="zdoes">${esc(does)}</p>
      ${facts}
      <label style="margin-top:18px">Force</label><div class="big" style="font-size:64px">${fmt(r.change)}<small>vanyr</small></div>
      ${factsHtml(r, false)}
      <div class="leybox" id="zley" style="margin-top:14px"></div>
      ${bad.length ? `<ul class="notes" style="margin-top:14px">${bad.map(([l, m]) => `<li class="${l}">${m}</li>`).join('')}</ul>` : ''}
      <details class="zf"><summary>Show the formula</summary><div class="fbig g">${esc(f)}</div>${explainHtml(f)}</details>
      <div class="ex"><button type="button" data-zact="tobau">Keep building in Fine-tune</button><button type="button" data-zact="tocalc">Open in the calculator</button><button type="button" data-act="copy" data-text="${esc(f)}">Copy formula</button></div>`;
    leyDraw(toks, '#zley');
  } catch(e){ lastRun = null; $('#zout').innerHTML = `<p class="hint">${esc(e.message)}</p>`; }
  renderWeave('#zweave');
}
$('#view-zauber').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.act === 'copy') return copyBtn(b);
  if (b.dataset.act === 'alt'){ B.alt[b.dataset.slot] = (B.alt[b.dataset.slot] || 0) + 1; renderWeave('#zweave'); saveB(); return; }
  if (b.dataset.z){ Z[b.dataset.z] = b.dataset.id; if (b.dataset.z === 'mode' || b.dataset.z === 'thing') $('#key').value = 1; return renderZauber(); }
  if (b.dataset.zn){ Z[b.dataset.zn] = +b.dataset.v; return renderZauber(); }
  if (b.dataset.zkey){ $('#key').value = b.dataset.zkey; return renderZauber(); }
  if (b.dataset.zact === 'tobau'){ location.hash = 'baukasten'; return; }
  if (b.dataset.zact === 'tocalc'){ $('#f').value = zFormulaNow(); location.hash = 'rechner'; show(); return; }
});
$('#view-zauber').addEventListener('change', e => {
  if (e.target.dataset.chk === 'zspare'){ Z.spare = e.target.checked; renderZauber(); }
});

/* ---------- Tablett nach der Grammatik: ein Zustand wird zu einem anderen ----------
   Keine Dinge, keine Elemente auf der Scheibe. Drei Eigenschaftsringe (Dichte, Wärme, Bewegung)
   zeigen unter der Ley-Linie, wie es werden soll; mit dem Hebel "As it is" stellt man, wie es jetzt ist.
   Die Formel ergibt sich aus dem Unterschied. Bekannte Wege nehmen die geprüften Stufen,
   alle anderen werden geschätzt (Kostenregel fehlt noch). Elementnamen leben nur im Codex. */
const W_DENS = [{v:null, g:'–', name:'any'}, ...[0,1,2,3,4].map(i => ({v:i, g:DENS[i], name:DENS_TXT[i]}))];
const W_TEMP = [-2,-1,0,1,2].map(v => ({v, g:v ? (v > 0 ? '˄'.repeat(v) : '˅'.repeat(-v)) : '·', name:['cold twice over','cool','neither','warm','hot'][v + 2]}));
const W_MOVE = [{v:false, g:'—', name:'still'}, {v:true, g:'~', name:'moving'}];
const W_AMT = [1,2,3,4].map(v => ({v, g:'✦' + '·'.repeat(v), name:['a spark','a little force','gathered force','much force'][v - 1]}));
const W_FORM_NAME = {here:'Here, before me'};
// Wege, die das Haus geprüft hat: Anfang und Ziel als Eigenschaften, Stufen wörtlich
const W_PATHS = [
  {id:'frost', kind:'thing', now:{dens:0, temp:1, move:true}, then:{dens:4, temp:-2}, start:'○˄~', core:[['1×1','◑˄~'],['1×3','●˅˅']], forbid:['◑˄']},
  {id:'fire', kind:'thing', now:{dens:1, temp:1, move:false}, then:{dens:4, temp:1}, start:'˄◔', core:[['2×1','˄◑'],['1×3','˄●']], forbid:[]},
  {id:'water', kind:'thing', now:{dens:0, temp:1, move:true}, then:{dens:4, temp:-1}, start:'○˄~', core:[['3◇×1','◑˄~'],['1×3','◕˅~'],['3×2','●˅']], forbid:['◑˄','●˅˅']},
  {id:'arcane', kind:'spark', now:{amt:1}, then:{amt:3}, start:'✦·', core:[['1×½','✦··'],['1×4','✦···']], forbid:[]},
  {id:'ice', kind:'thing', now:{dens:4, temp:-1, move:false}, then:{dens:4, temp:-2}, start:'●˅', core:[['2◇×2','●˅˅']], forbid:[]},
  {id:'kindle', kind:'thing', now:{dens:null, temp:-1, move:false}, then:{dens:4, temp:1}, start:'˅', core:[['1×1','◑˄'],['1×1','●˄']], forbid:['˄˄']},
  {id:'keen', kind:'thing', now:{dens:1, temp:0, move:false}, then:{dens:4, temp:0}, start:'◔', core:[['4×1','◑'],['2×2','●']], forbid:[]},
];
const wEq = (a, b) => Object.keys(b).every(k => a[k] === b[k]);
function wPath(z){
  const p = W_PATHS.find(p => p.kind === z.kind && wEq(z.now, p.now) && wEq(z.then, p.then));
  if (p) return {...p, known:true};
  if (z.kind === 'spark'){
    const a = z.now.amt, b = z.then.amt, core = [];
    if (b !== a) core.push([`${Math.abs(b - a)}×2`, '✦' + '·'.repeat(b)]);
    return {start:'✦' + '·'.repeat(a), core, forbid:[], known:false};
  }
  // geschätzt: Dichte, dann Wärme (vom Ort abhängig), dann Bewegung; je Grad 1 Schlag bei Stärke 2
  const S = s => stStr(sState(s)) || '·';
  let cur = {...z.now}; const core = [], forbid = [];
  if (z.then.dens !== null && z.then.dens !== cur.dens){ const d = Math.abs(z.then.dens - (cur.dens ?? 0)) || 1; cur = {...cur, dens:z.then.dens}; core.push([`${d}×2`, S(cur)]); }
  if (z.then.temp !== cur.temp){ const d = Math.abs(z.then.temp - cur.temp); cur = {...cur, temp:z.then.temp}; core.push([`${d}◇×2`, S(cur)]);
    const nt = z.then.temp + Math.sign(z.then.temp - z.now.temp); if (nt >= -2 && nt <= 2) forbid.push(stStr(sState({dens:null, temp:nt, move:false}))); }
  const falls = z.form === 'bolt' || z.form === 'zone' || z.dur === 'once' || z.dur === 'repeat';   // was fällt, endet ohnehin bewegt
  if (!falls && z.then.move !== cur.move){ cur = {...cur, move:z.then.move}; core.push(['1×1', S(cur)]); }
  return {start:S(z.now), core, forbid, known:false};
}
function gFormula(z){
  const P = wPath(z);
  if (!P.core.length) return {f:P.start, P, empty:true};
  const sent = z.form === 'bolt' || z.form === 'zone', area = z.form === 'nova' ? '⊔' : z.form === 'cone' ? '<' : z.form === 'zone' ? '⊔' : '';
  const keepsStill = z.dur === 'stay' || z.dur === 'hold' || z.dur === 'bind';
  const last = P.core[P.core.length - 1][1];
  // das Ende: was fällt, ist bewegt (~); was bleibt, behält die Bewegung, die der Ring sagt
  const fin = s => keepsStill ? (z.kind === 'thing' && z.then.move ? (s.includes('~') ? s : s + '~') : s.replace('~', '')) : (s.includes('~') ? s : s + '~');
  let f = P.start;
  P.core.forEach(([c, to], i) => {
    const isLast = i === P.core.length - 1;
    let arrow = ` ─${c}${!sent && isLast && keepsStill ? '⇒' : '→'}`;
    if (!sent && isLast && area) arrow += area + '·'.repeat(z.rad);
    f += arrow + ' ' + (!sent && isLast ? fin(to) : to);
  });
  if (sent) f += ` ─2×2${keepsStill ? '⇒' : '→'}╲${'·'.repeat(z.dist)}${area ? area + '·'.repeat(z.rad) : ''} ${fin(last)}`;
  if (z.dur === 'stay' || z.dur === 'bind') f += ' ‖';
  if (z.dur === 'hold') f += ' ' + FERM + '·'.repeat(z.breaths);
  if (z.dur === 'repeat') f += ' ↺' + '·'.repeat(z.reps) + FERM;
  const no = [...P.forbid, ...(z.spare ? ['⌒'] : [])];
  if (no.length) f += ` ∖{${no.join(', ')}}`;
  if (z.dur === 'bind') f += ' ⌣';
  return {f, P};
}
// Wie das Werk heißt, wenn es dem Haus bekannt ist (Stellung im Codex)
function wKnown(z){
  const hit = T_CODEX.find(([n, c]) => c.kind === z.kind && wEq(z.now, c.now) && wEq(z.then, c.then)
    && ['form', 'dur', 'dist', 'rad', 'reps'].every(k => c[k] === undefined || c[k] === z[k]));
  if (!hit) return null;
  const src = (Z_KNOWN.find(k => k[1] === hit[0]) || [])[2] || (Object.values(C_KNOWN).find(k => k.name === hit[0]) || {}).src || '';
  return {name:hit[0], src};
}
// Wozu ähnelt es? Für Namen und Klartext
function wFamily(z){
  if (z.kind === 'spark') return 'arcane';
  const P = W_PATHS.find(p => p.kind === 'thing' && wEq(z.now, p.now) && wEq(z.then, p.then)); if (P && Z_DOES[P.id]) return P.id;
  const dt = z.then.temp - z.now.temp, dd = (z.then.dens ?? 0) - (z.now.dens ?? 0);
  if (z.now.dens === 0 && z.now.move && dd > 0) return z.then.temp < 0 ? (z.then.temp <= -2 ? 'frost' : 'water') : 'gather';
  if (dt > 0 && z.then.temp > 0) return 'fire';
  if (dt < 0) return 'frost';
  if (dd > 0) return 'gather';
  if (dd < 0) return 'loosen';
  if (z.then.move && !z.now.move) return 'stir';
  if (!z.then.move && z.now.move) return 'calm';
  return 'gather';
}
function wDescribe(s, kind){ return kind === 'spark' ? (W_AMT.find(a => a.v === s.amt) || {}).name : describe(toAstState(sState(s))); }
function gText(z, r){
  const fam = wFamily(z), fromAir = z.kind === 'spark' || (z.now.dens === 0 && z.now.move);
  if (Z_DOES[fam] && wPath(z).known) return zText({...z, elem:fam}, r);
  const st = n => `${n * SCHRITT_JE_KERBE} paces`;
  const where = {here:'before you', bolt:`at a target up to ${st(z.dist)} away`, nova:`all around you for ${st(z.rad)}`,
    cone:`in a cone ${st(z.rad)} deep before you`, zone:`on an area of ${st(z.rad)} radius, up to ${st(z.dist)} away`}[z.form];
  const falls = z.form === 'bolt' || z.form === 'zone' || z.dur === 'once' || z.dur === 'repeat';
  const thenD = z.kind === 'thing' && falls ? {...z.then, move:true} : z.then;
  let t = `You take what is ${wDescribe(z.now, z.kind)} and bring it to ${wDescribe(thenD, z.kind)}, ${z.form === 'bolt' ? 'and send it ' : ''}${where}. `;
  t += {once:'Then you let go and nature does the rest. ', stay:'Afterwards it holds itself until nature takes it back. ',
    hold:z.breaths ? `It stays so for ${z.breaths} breaths while you hold it, then goes back. ` : 'It stays so as long as you hold it. ',
    repeat:`This begins again ${z.reps} times while you hold your attention on it. `, bind:'It is bound and stays so for good without anyone holding it; binding costs about ten times as much. '}[z.dur];
  t += z.spare ? 'It does not touch you.' : 'Careful: you are not exempt.';
  return t;
}

/* ---------- DAS TABLETT ----------
   Ein hochgeborenes Relikt nach Art eines Luopan: drehbare Ringe aus Stein,
   eine glimmende Ley-Linie als Ablesekante. Was unter der Linie steht, gilt.
   Innen Was, dann Wohin, dann Wie lange; außen eine feste Skala, auf der eine
   Perle die Kraft zeigt (logarithmisch, 1 bis 3000 vanyr). Die Hebel unten sind
   die Zahlen. Rechnung und Formel kommen aus denselben Funktionen wie Zauber bauen. */
const TC = 380, TB = {pool:52, rad:[56,74], sc:[266,298]};
const T_RING_W = {kind:16, dens:32, amt:32, temp:30, move:16, form:30, dur:28, dist:22, reps:22, breaths:22, key:22};
const T_FORM_G = {here:'·', bolt:'╲', nova:'⊔', cone:'<', zone:'╲⊔'};
const T_DUR_G = {once:'~', stay:'‖', hold:FERM, repeat:'↺', bind:'⌣'};
const T_FACES = [
  {id:'loose', name:'Let loose'}, {id:'change', name:'Change'},
  {id:'move', name:'Move', sealed:true}, {id:'trigger', name:'Trigger', sealed:true}];
const T = {ang:{}, sound:true, nseed:0, codex:false};
const T_CODEX = [
  ['Frostbolt', {kind:'thing', now:{dens:0, temp:1, move:true}, then:{dens:4, temp:-2, move:false}, form:'bolt', dur:'once', dist:2}],
  ['Fireball', {kind:'thing', now:{dens:1, temp:1, move:false}, then:{dens:4, temp:1, move:false}, form:'bolt', dur:'once', dist:3}],
  ['Frost Nova', {kind:'thing', now:{dens:0, temp:1, move:true}, then:{dens:4, temp:-2, move:false}, form:'nova', dur:'stay', rad:2}],
  ['Blizzard', {kind:'thing', now:{dens:0, temp:1, move:true}, then:{dens:4, temp:-2, move:false}, form:'zone', dur:'repeat', dist:3, rad:2, reps:3}],
  ['Arcane Missiles', {kind:'spark', now:{amt:1}, then:{amt:3}, form:'bolt', dur:'repeat', dist:3, reps:3}],
  ['Conjure Water', {kind:'thing', now:{dens:0, temp:1, move:true}, then:{dens:4, temp:-1, move:false}, form:'here', dur:'stay'}],
  ['Water to ice', {kind:'thing', now:{dens:4, temp:-1, move:false}, then:{dens:4, temp:-2, move:false}, form:'here', dur:'stay'}],
  ['Kindle a candle', {kind:'thing', now:{dens:null, temp:-1, move:false}, then:{dens:4, temp:1, move:false}, form:'here', dur:'stay'}],
  ['Sharpen a blade', {kind:'thing', now:{dens:1, temp:0, move:false}, then:{dens:4, temp:0, move:false}, form:'here', dur:'bind'}]];
try { T.sound = localStorage.getItem('leytsound') !== '0'; } catch(e) {}

function tMeasures(){
  // Maße, die nur ausklappen, wenn sie für die Stellung gelten
  const F = Z_FORM.find(f => f.id === Z.form) || {}, D = Z_DUR.find(d => d.id === Z.dur) || {}, out = [];
  const lab = arr => arr.map(([v, name]) => ({id:String(v), g:'', name}));
  if (F.dist) out.push({key:'dist', label:'Reach', labelOnly:true, measure:true, items:lab([1,2,3,4,5,6,8,10].map(v => [v, `${v * SCHRITT_JE_KERBE} paces`]))});
  if (D.reps) out.push({key:'reps', label:'Waves', labelOnly:true, measure:true, items:lab([2,3,4,5,6,8].map(v => [v, `${v} waves`]))});
  if (D.breaths) out.push({key:'breaths', label:'Breaths', labelOnly:true, measure:true, items:lab([[0, 'held at will'], [3, '3 breaths'], [5, '5 breaths'], [10, '10 breaths']])});
  if (/◇/.test(gFormula(Z).f)) out.push({key:'key', label:'The place', labelOnly:true, measure:true, items:lab([[0.5, 'the place helps'], [1, 'an ordinary place'], [2, 'the place is against it'], [5, 'strongly against']])});
  return out;
}
function tLayout(rings){
  // Ringbreiten nach Gewicht; wird es eng, rücken alle zusammen
  const A = TB.sc[0] - 2 - 76, gap = 2, need = rings.reduce((a, r) => a + T_RING_W[r.key], 0) + gap * (rings.length - 1), k = Math.min(1, (A - gap * (rings.length - 1)) / (need - gap * (rings.length - 1)));
  let r = 76; rings.forEach(g => { const w = T_RING_W[g.key] * k; g.r = [r, r + w]; r += w + gap; });
  T.outerR = r - gap; return rings;
}
function tRingsAll(){ return tLayout([...tRings(), ...tMeasures()]); }
function tRings(){
  // Von innen: Dichte (bei freier Kraft: Menge), Wärme, Bewegung, Wohin, Wie lange.
  const S = Z[T.side], spark = Z.kind === 'spark';
  const it = (arr) => arr.map(o => ({id:String(o.v), g:o.g, name:o.name}));
  const forms = Z_FORM.map(f => ({id:f.id, g:T_FORM_G[f.id], name:W_FORM_NAME[f.id] || f.name}));
  const durs = Z_DUR.map(d => ({id:d.id, g:T_DUR_G[d.id], name:d.name}));
  const kindR = {key:'kind', label:'What is worked', labelOnly:true, items:[{id:'thing', g:'', name:'a thing'}, {id:'spark', g:'', name:'free force'}, {id:'psi', g:'', name:'read · sealed', cls:'sealed'}]};
  if (spark) return [kindR,
    {key:'amt', label:'How much force', prop:true, items:it(W_AMT)},
    {key:'temp', label:'Warmth', locked:true, items:[{id:'x', g:'', name:'free force has no warmth'}]},
    {key:'move', label:'Motion', locked:true, thin:true, items:[{id:'x', g:'', name:''}]},
    {key:'form', label:'Where', items:forms}, {key:'dur', label:'How long', items:durs}];
  return [kindR,
    {key:'dens', label:'How gathered', prop:true, items:it(W_DENS)},
    {key:'temp', label:'How warm', prop:true, items:it(W_TEMP)},
    {key:'move', label:'Moving or still', prop:true, thin:true, items:it(W_MOVE)},
    {key:'form', label:'Where', items:forms}, {key:'dur', label:'How long', items:durs}];
}
const W_PROPS = ['dens', 'temp', 'move', 'amt'];
const tGet = (key, side = T.side) => key === 'kind' ? Z.kind : key === 'key' ? String(parseFloat($('#key').value) || 1) : ['dist', 'reps', 'breaths'].includes(key) ? String(Z[key]) : W_PROPS.includes(key) ? (Z.kind === 'spark' && key !== 'amt' ? 'x' : String(Z[side][key])) : Z[key];
function tSet(key, id){
  if (key === 'kind'){ if (id === 'psi' || id === Z.kind) return false; Z.kind = id; Z.now = null; wInit(); return true; }
  if (key === 'key'){ $('#key').value = id; return false; }
  if (['dist', 'reps', 'breaths'].includes(key)){ Z[key] = Number(id); return false; }
  if (!W_PROPS.includes(key)){ Z[key] = id; return false; }
  if (id === 'x') return false;
  Z[T.side][key] = id === 'null' ? null : id === 'true' ? true : id === 'false' ? false : Number(id);
  return false;
}
function wInit(){
  if (!Z.kind) Z.kind = 'thing';
  if (!Z.now || !Z.then || (Z.kind === 'thing' && Z.now.dens === undefined) || (Z.kind === 'spark' && !Z.now.amt)){
    Object.assign(Z, Z.kind === 'spark' ? {now:{amt:1}, then:{amt:3}} : {now:{dens:0, temp:1, move:true}, then:{dens:4, temp:-2, move:false}});
  }
  if (Z.kind === 'thing' && Z.then.move === undefined) Z.then.move = false;
  if (!T.side) T.side = 'then';
}
// Hebel "As it is / Shall be": die Eigenschaftsringe drehen gemeinsam auf die andere Seite
function tTurnSide(side){
  if (T.busy || T.side === side) return;
  T.side = side; tTick(true);
  const rings = tRingsAll();
  $('#tdisc').querySelectorAll('.tring.prop').forEach(g => {
    const r = rings.find(x => x.key === g.dataset.ring); if (!r) return;
    const k = Math.max(0, r.items.findIndex(x => x.id === tGet(r.key))), want = -k * 360 / r.items.length, cur = T.ang[r.key] || 0;
    T.ang[r.key] = cur + ((((want - cur) % 360) + 540) % 360 - 180);
    g.style.transition = 'transform .6s cubic-bezier(.3,1.25,.5,1)'; g.style.transform = `rotate(${T.ang[r.key]}deg)`;
    setTimeout(() => { g.style.transition = ''; }, 650);
  });
  const rat = setInterval(() => tTick(false), 80); setTimeout(() => clearInterval(rat), 480);
  $('#tdisc').classList.toggle('tnow', side === 'now');
  $('#tdisc').querySelectorAll('.tsidew').forEach(t => { const on = t.dataset.tside === side; t.classList.toggle('on', on); t.setAttribute('aria-checked', on); });
  tMarkOn(); tDials(); tResult(); tHead();
  if ([...$('#tdisc').querySelectorAll('.tring.measure')].map(g => g.dataset.ring).join() !== tMeasureKeys()) setTimeout(tUnfold, 650);
}
function tHead(){
  $('#tfaces').innerHTML = `<span class="tart">${T.side === 'now' ? 'Setting what is' : 'Setting what shall be'}<small>${T.side === 'now' ? 'Turn the rings to the condition as it stands now' : 'Turn the rings to the condition it shall reach'}</small></span>`
    + `<button type="button" class="tface tsnd" data-tcodex aria-pressed="${T.codex}">Remembered workings</button>`
    + `<button type="button" class="tface" data-tturn="back">Turn it over</button>`
    + `<button type="button" class="tface" data-tsound aria-pressed="${T.sound}">${T.sound ? 'The stone chimes' : 'The stone is silent'}</button>`;
}
const tPol = (r, a) => [TC + r * Math.sin(a * Math.PI / 180), TC - r * Math.cos(a * Math.PI / 180)];
function tArc(r0, r1, a0, a1){
  const [x0, y0] = tPol(r1, a0), [x1, y1] = tPol(r1, a1), [x2, y2] = tPol(r0, a1), [x3, y3] = tPol(r0, a0), big = a1 - a0 > 180 ? 1 : 0;
  return `M${x0},${y0} A${r1},${r1} 0 ${big} 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 ${big} 0 ${x3},${y3} Z`;
}
function tRingSvg(ring, i){
  const [r0, r1] = ring.r, n = ring.items.length, step = 360 / n, mid = (r0 + r1) / 2;
  const w = r1 - r0, thin = ring.thin;
  let s = `<g class="tring w${i} k-${ring.key} ${ring.measure ? 'measure' : ''} ${ring.locked ? 'locked' : ''} ${ring.prop ? 'prop' : ''}" data-ring="${ring.key}" data-n="${n}" style="transform:rotate(${T.ang[ring.key] || 0}deg)">`;
  s += `<circle cx="${TC}" cy="${TC}" r="${r1}" class="tband b${i}"/><circle cx="${TC}" cy="${TC}" r="${r0}" class="tedge"/>`;
  ring.items.forEach((it, k) => {
    const a = k * step, a0 = a - step / 2, a1 = a + step / 2;
    const [gx, gy] = tPol(thin ? mid : r0 + w * .66, a), pid = `tp-${ring.key}-${k}`, lr = ring.labelOnly ? mid - 3 : r0 + w * .2;
    const [mx, my] = tPol(r1 - 4, a);
    const [lx0, ly0] = tPol(lr, a - step / 2 + 2), [lx1, ly1] = tPol(lr, a + step / 2 - 2);
    s += `<g class="tsec ${it.cls || ''}" data-id="${it.id}" data-k="${k}">
      <path d="${tArc(r0, r1, a0, a1)}" class="tsecbg"/>
      <line x1="${tPol(r0, a0)[0]}" y1="${tPol(r0, a0)[1]}" x2="${tPol(r1, a0)[0]}" y2="${tPol(r1, a0)[1]}" class="tdiv"/>
      ${ring.labelOnly ? '' : `<text x="${gx}" y="${gy}" transform="rotate(${a} ${gx} ${gy})" class="tg g">${esc(it.g)}</text>`}
      <path id="${pid}" d="M${lx0},${ly0} A${lr},${lr} 0 0 1 ${lx1},${ly1}" fill="none"/>
      ${thin ? '' : `<text class="tl"><textPath href="#${pid}" startOffset="50%">${esc(it.name.length > 22 ? it.name.slice(0, 21) + '…' : it.name)}</textPath></text>`}
      ${ring.prop ? `<circle cx="${mx}" cy="${my}" r="2.8" class="tmk2"/>` : ''}
    </g>`;
  });
  return s + '</g>';
}
const T_SCALE = 3000, tScaleA = v => -150 + 300 * Math.log10(Math.max(1, Math.min(T_SCALE, v))) / Math.log10(T_SCALE);
function tScaleSvg(){
  const [r0, r1] = TB.sc; let s = `<circle cx="${TC}" cy="${TC}" r="${r1}" class="trim"/><circle cx="${TC}" cy="${TC}" r="${r0}" class="tedge"/>`;
  for (let d = 1; d <= 3000; d *= 10) for (const m of [1,2,3,4,5,6,7,8,9]){ const v = d * m; if (v > T_SCALE) break;
    const a = tScaleA(v), major = m === 1 || m === 3, [x0, y0] = tPol(r0 + 2, a), [x1, y1] = tPol(r0 + (major ? 10 : 6), a);
    s += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" class="ttick${major ? ' maj' : ''}"/>`;
    if (major){ const [tx, ty] = tPol(r0 + 20, a); s += `<text x="${tx}" y="${ty}" transform="rotate(${a} ${tx} ${ty})" class="tnum">${fmt(v)}</text>`; } }
  for (const [v, t] of [[LEHRLING, 'apprentice'], [MAGISTER, 'magister']]){
    const a = tScaleA(v), [x0, y0] = tPol(r0 - 1, a), [x1, y1] = tPol(r1 - 2, a), [tx, ty] = tPol(r1 - 7, a);
    s += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" class="tmark"/><text x="${tx}" y="${ty}" transform="rotate(${a} ${tx} ${ty})" class="tmk">${t}</text>`; }
  // Mondsicheln im unteren, leeren Bogen
  for (const a of [170, 190]){ const [x, y] = tPol(r0 + 22, a);
    s += `<g transform="translate(${x} ${y}) rotate(${a + 180})" class="tmoon"><path d="M-7,-2 A8,8 0 0 0 7,-2 A6,6 0 0 1 -7,-2 Z"/></g>`; }
  return s;
}
function tSigil(){
  // Hausemblem: Sichel als Schale, darin ein offener Ring, darunter ein Tropfen
  return `<g class="tsigil" transform="translate(${TC} ${TC - 4})">
    <path d="M-32,-2 A32,32 0 0 0 32,-2 A40,40 0 0 1 -32,-2 Z"/>
    <path d="M-7,-19 A13,13 0 1 0 7,-19" fill="none" class="tsr"/>
    <path d="M0,33 C-5,40 -5,46 0,47 C5,46 5,40 0,33 Z"/></g>`;
}
function renderTablet(){
  wInit();
  const rings = tRingsAll();
  rings.forEach(r => { const k = r.items.findIndex(it => it.id === tGet(r.key)); const want = -Math.max(0, k) * 360 / r.items.length;
    const cur = T.ang[r.key]; T.ang[r.key] = cur === undefined ? want : cur + ((((want - cur) % 360) + 540) % 360 - 180); });
  tHead(); $('#tdisc').classList.toggle('tnow', T.side === 'now');
  $('#tcodex').hidden = !T.codex;
  $('#tcodex').innerHTML = `<small>Workings the house remembers. Touch one and the rings turn to it.</small>` + T_CODEX.map(([n], i) => `<button type="button" data-tpre="${i}">${esc(n)}</button>`).join('');
  $('#tdisc').innerHTML = `<svg viewBox="0 0 760 760" role="img" aria-label="The Leywielder tablet: turn the rings and the dials">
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
    ${tScaleSvg()}
    <g class="tbead" id="tbead"><circle cx="${TC}" cy="${TC - (TB.sc[0] + TB.sc[1]) / 2 + 1}" r="9"/></g>
    ${rings.map(tRingSvg).reverse().join('')}
    <g id="tcenter"></g>
    <g class="tley" pointer-events="none">
      <line x1="${TC}" y1="${TC - 76}" x2="${TC}" y2="${TC - T.outerR - 2}" class="tlg" filter="url(#tbl)"/>
      <line x1="${TC}" y1="${TC - 76}" x2="${TC}" y2="${TC - T.outerR - 2}" class="tln"/>
    </g>
    <g class="tsidegem" data-tsidetoggle tabindex="0" role="switch" aria-label="what the rings set: shall be or as it is">
      <path d="M${TC},${TC - T.outerR - 12} l9,9 l-9,11 l-9,-11 Z" class="tgem"/></g>
    <path id="tsidep1" d="M${tPol(290, -17)[0]},${tPol(290, -26)[1]} A290,290 0 0 1 ${tPol(290, -2)[0]},${tPol(290, -3)[1]}" fill="none"/>
    <path id="tsidep2" d="M${tPol(290, 2)[0]},${tPol(290, 3)[1]} A290,290 0 0 1 ${tPol(290, 17)[0]},${tPol(290, 26)[1]}" fill="none"/>
    <text class="tsidew ${T.side === 'then' ? 'on' : ''}" data-tside="then" tabindex="0" role="radio" aria-checked="${T.side === 'then'}"><textPath href="#tsidep1" startOffset="50%">SHALL BE</textPath></text>
    <text class="tsidew ${T.side === 'now' ? 'on' : ''}" data-tside="now" tabindex="0" role="radio" aria-checked="${T.side === 'now'}"><textPath href="#tsidep2" startOffset="50%">AS IT IS</textPath></text></svg>`;
  T.lay = Object.fromEntries(rings.map(r => [r.key, r.r]));
  $('#tdisc').querySelectorAll('.tring').forEach(tBindRing);
  tMarkOn(); tDials(); tResult();
  try { localStorage.setItem('leyzauber', JSON.stringify(Z)); } catch(e) {}
}
/* Umrüsten beim Wechsel der Art: äußere Scheiben drehen weg und sinken ein, dann kommen die neuen gegenläufig hoch */
function tSetKind(k){
  if (T.busy || k === Z.kind || k === 'psi') return;
  Z.kind = k; Z.now = null; wInit(); tTick(true); tReconfigure();
}
function tReconfigure(){
  if (T.busy) return;
  const disc = $('#tdisc'), reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce){ renderTablet(); return; }
  T.busy = true; disc.classList.add('tbusy');
  let rat = setInterval(() => tTick(false), 70);
  const outer = () => [...disc.querySelectorAll('.tring')].filter(g => !['form', 'dur', 'kind'].includes(g.dataset.ring));
  outer().forEach((g, i) => {
    const a = T.ang[g.dataset.ring] || 0;
    g.style.transition = `transform ${.42 + i * .1}s cubic-bezier(.5,0,.9,.5), opacity ${.42 + i * .1}s ease-in`;
    g.style.transform = `rotate(${a + (i ? -160 : 200)}deg) scale(${i ? .9 : .82})`; g.style.opacity = '.12';
  });
  setTimeout(() => {
    renderTablet(); disc.classList.add('tbusy');
    const gs = outer();
    gs.forEach((g, i) => {
      const a = T.ang[g.dataset.ring] || 0;
      g.style.transition = 'none'; g.style.transform = `rotate(${a + (i ? 170 : -210)}deg) scale(${i ? .9 : .82})`; g.style.opacity = '.12';
    });
    void disc.offsetWidth;
    gs.forEach((g, i) => {
      const a = T.ang[g.dataset.ring] || 0;
      setTimeout(() => {
        g.style.transition = 'transform .7s cubic-bezier(.25,1.35,.45,1), opacity .45s ease-out';
        g.style.transform = `rotate(${a}deg) scale(1)`; g.style.opacity = '1';
      }, 60 + i * 160);
    });
    setTimeout(() => { clearInterval(rat); tTick(true); setTimeout(() => tTick(true), 120); }, 800);
    setTimeout(() => { gs.forEach(g => { g.style.transition = ''; g.style.opacity = ''; });
      disc.classList.remove('tbusy'); T.busy = false; }, 1050);
  }, 560);
}
function tMarkOn(){
  const other = T.side === 'now' ? 'then' : 'now';
  $('#tdisc').querySelectorAll('.tring').forEach(g => {
    const key = g.dataset.ring, o = W_PROPS.includes(key) ? tGet(key, other) : null;
    g.querySelectorAll('.tsec').forEach(s => { s.classList.toggle('on', s.dataset.id === tGet(key)); s.classList.toggle('other', o !== null && s.dataset.id === o); }); });
}
let tAudio = null;
function tTick(hi){
  if (!T.sound) return;
  try {
    tAudio = tAudio || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = tAudio.currentTime, o = tAudio.createOscillator(), g = tAudio.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(hi ? 1320 : 880, t0); o.frequency.exponentialRampToValueAtTime(hi ? 990 : 660, t0 + .09);
    g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(.12, t0 + .005); g.gain.exponentialRampToValueAtTime(.0001, t0 + .22);
    o.connect(g).connect(tAudio.destination); o.start(t0); o.stop(t0 + .25);
  } catch(e) {}
}
function tBindRing(g){
  if (g.classList.contains('locked')) return;
  const key = g.dataset.ring, n = +g.dataset.n, step = 360 / n, svg = g.ownerSVGElement;
  const angAt = e => { const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) * 760 / r.width - TC, y = (e.clientY - r.top) * 760 / r.height - TC;
    return Math.atan2(x, -y) * 180 / Math.PI; };
  let drag = null;
  g.addEventListener('pointerdown', e => { const sec0 = e.target.closest('.tsec'); drag = {a0:angAt(e), r0:T.ang[key], moved:0, last:Math.round(-T.ang[key] / step), k0:sec0 ? +sec0.dataset.k : null};
    g.setPointerCapture(e.pointerId); g.classList.add('drag'); });
  g.addEventListener('pointermove', e => { if (!drag) return;
    let d = angAt(e) - drag.a0; d = ((d + 540) % 360) - 180; drag.moved = Math.max(drag.moved, Math.abs(d));
    T.ang[key] = drag.r0 + d; g.style.transform = `rotate(${T.ang[key]}deg)`;
    const k = Math.round(-T.ang[key] / step); if (k !== drag.last){ drag.last = k; tTick(false); } });
  const end = e => { if (!drag) return; g.classList.remove('drag');
    let k;
    if (drag.moved < 3){ if (drag.k0 === null){ drag = null; return; } k = drag.k0;
      const want = -k * step; T.ang[key] = drag.r0 + ((((want - drag.r0) % 360) + 540) % 360 - 180); }
    else { k = Math.round(-T.ang[key] / step); T.ang[key] = -k * step; }
    drag = null; k = ((k % n) + n) % n;
    g.style.transform = `rotate(${T.ang[key]}deg)`; tTick(true);
    let id = tRingsAll().find(r => r.key === key).items[k].id;
    if (key === 'kind' && id === 'psi'){ const kk = tRings()[0].items.findIndex(x => x.id === Z.kind); T.ang.kind = -kk * step + Math.round((T.ang.kind + kk * step) / 360) * 360;
      setTimeout(() => { g.style.transform = `rotate(${T.ang.kind}deg)`; tTick(false); }, 200); return; }
    const mk = tMeasureKeys();
    if (tGet(key) !== id && tSet(key, id)){ tReconfigure(); return; }
    if (tMeasureKeys() !== mk){ tUnfold(); return; }
    tMarkOn(); tDials(); tResult();
    try { localStorage.setItem('leyzauber', JSON.stringify(Z)); } catch(err) {} };
  g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  // Tastatur: der Ring ist fokussierbar, Pfeile drehen ihn
  g.setAttribute('tabindex', '0'); g.setAttribute('role', 'slider');
  g.setAttribute('aria-label', tRingsAll().find(r => r.key === key).label);
  g.addEventListener('keydown', e => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0; if (!d) return;
    e.preventDefault(); const items = tRingsAll().find(r => r.key === key).items, k = items.findIndex(it => it.id === tGet(key));
    const nk = ((k + d) % n + n) % n; T.ang[key] -= d * step; tTick(true);
    const mk = tMeasureKeys();
    if (tSet(key, items[nk].id)){ g.style.transform = `rotate(${T.ang[key]}deg)`; tReconfigure(); setTimeout(() => { const r = $(`#tdisc .tring[data-ring="${key}"]`); if (r) r.focus(); }, 1100); return; }
    g.style.transform = `rotate(${T.ang[key]}deg)`; if (tMeasureKeys() !== mk){ tUnfold(); setTimeout(() => { const r = $(`#tdisc .tring[data-ring="${key}"]`); if (r) r.focus(); }, 50); return; } tMarkOn(); tDials(); tResult(); });
}
/* Stellräder in den Ecken der Grundplatte; ein Rad erscheint nur, wenn es gilt */
const T_CORNERS = [[86, 104], [674, 104], [86, 656], [674, 656]];
function tDialDefs(){
  const F = Z_FORM.find(f => f.id === Z.form), D = Z_DUR.find(d => d.id === Z.dur), keyed = /◇/.test(gFormula(Z).f);
  return [
    F.dist ? {key:'dist', label:'Reach', vals:[1,2,3,4,5,6,8,10], cur:Z.dist, show:v => `${v * SCHRITT_JE_KERBE} paces`} : null,
    D.reps ? {key:'reps', label:'Waves', vals:[2,3,4,5,6,8], cur:Z.reps, show:v => `${v} waves`} : null,
    D.breaths ? {key:'breaths', label:'Breaths', vals:[0,3,5,10], cur:Z.breaths, show:v => v ? `${v} breaths` : 'at will'} : null,
    keyed ? {key:'key', label:'The place', vals:KEYS_TXT.map(k => k[0]), cur:parseFloat($('#key').value) || 1, show:v => ({0.5:'helps', 1:'ordinary', 2:'against', 5:'strongly against'})[v]} : null];
}
const tDialA = (i, n) => n < 2 ? 0 : -135 + 270 * i / (n - 1);
function tDials(){
  let h = '';
  T_CORNERS.forEach(([x, y]) => { h += `<g transform="translate(${x} ${y})" class="tmoon tidle"><path d="M-16,-5 A18,18 0 0 0 16,-5 A14,14 0 0 1 -16,-5 Z"/><circle r="2.2" cy="10"/></g>`; });
  $('#tdials').innerHTML = h;
  tCenter();
}
// Klappt ein Maß aus oder ein, rücken die Ringe sichtbar: alte Lage, dann gleiten
function tUnfold(){
  const disc = $('#tdisc'), before = {};
  disc.querySelectorAll('.tring').forEach(g => { const r = (T.lay || {})[g.dataset.ring]; if (r) before[g.dataset.ring] = r; });
  renderTablet();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const gs = [...disc.querySelectorAll('.tring')];
  gs.forEach(g => { const key = g.dataset.ring, now = T.lay[key], a = T.ang[key] || 0; g.style.transition = 'none';
    if (before[key]) g.style.transform = `rotate(${a}deg) scale(${(before[key][0] + before[key][1]) / (now[0] + now[1])})`;
    else { g.style.transform = `rotate(${a - 40}deg) scale(.9)`; g.style.opacity = '0'; } });
  void disc.offsetWidth;
  gs.forEach(g => { const a = T.ang[g.dataset.ring] || 0; g.style.transition = 'transform .55s cubic-bezier(.3,1.25,.5,1), opacity .4s';
    g.style.transform = `rotate(${a}deg)`; g.style.opacity = ''; });
  const rat = setInterval(() => tTick(false), 70); setTimeout(() => { clearInterval(rat); tTick(true); }, 450);
  setTimeout(() => gs.forEach(g => { g.style.transition = ''; }), 600);
}
const tMeasureKeys = () => tMeasures().map(m => m.key).join();
/* Die Mitte ist der Wirkende: antippen = verschonen an/aus. Darum der Radius-Ring, wenn die Form eine Fläche hat. */
function tCenter(){
  const F = Z_FORM.find(f => f.id === Z.form), area = !!(F && F.rad);
  const [r0, r1] = TB.rad, mid = (r0 + r1) / 2; let h = `<circle cx="${TC}" cy="${TC}" r="${r1}" class="tradb ${area ? 'live' : ''}"/>`;
  [1,2,3,4].forEach((v, i) => {
    const a0 = i * 90 - 45 + 3, a1 = i * 90 + 45 - 3, on = area && v <= Z.rad, sel = area && v === Z.rad;
    const [lx0, ly0] = tPol(mid - 3, a0 + 4), [lx1, ly1] = tPol(mid - 3, a1 - 4), pid = 'trp' + v;
    h += `<g class="trad ${on ? 'on' : ''} ${sel ? 'sel' : ''}" ${area ? `data-trad="${v}" role="radio" aria-checked="${sel}" tabindex="0" aria-label="radius ${v * SCHRITT_JE_KERBE} paces"` : ''}>
      <path d="${tArc(r0, r1, a0, a1)}"/>
      <path id="${pid}" d="M${lx0},${ly0} A${mid - 3},${mid - 3} 0 0 1 ${lx1},${ly1}" fill="none" stroke="none"/>
      ${area ? `<text class="tradt"><textPath href="#${pid}" startOffset="50%">${v * SCHRITT_JE_KERBE} paces</textPath></text>` : ''}</g>`;
  });
  h += `<g class="tself ${Z.spare ? 'on' : ''}" data-tsp tabindex="0" role="switch" aria-checked="${Z.spare}" aria-label="spare myself">
    <circle cx="${TC}" cy="${TC}" r="${TB.pool}" class="tpool"/><circle cx="${TC}" cy="${TC}" r="${TB.pool - 6}" class="tpool2"/>
    <g transform="translate(${TC} ${TC - 6}) scale(.68)" class="tsigil"><path d="M-32,-2 A32,32 0 0 0 32,-2 A40,40 0 0 1 -32,-2 Z"/>
      <path d="M-7,-19 A13,13 0 1 0 7,-19" fill="none" class="tsr"/><path d="M0,33 C-5,40 -5,46 0,47 C5,46 5,40 0,33 Z"/></g>
    <text x="${TC}" y="${TC + 34}" class="tselft">${Z.spare ? 'spared' : 'not spared'}</text></g>`;
  $('#tcenter').innerHTML = h;
}
function tDialSet(c, k){
  const d = T.dials[c]; if (!d) return; const n = d.vals.length; k = ((k % n) + n) % n; const v = d.vals[k];
  if (d.key === 'key') $('#key').value = v; else Z[d.key] = v;
  tTick(k !== d.vals.indexOf(d.cur)); tDials(); tResult();
  const g = $(`#tdials .tdial[data-c="${c}"]`); if (g && document.activeElement && document.activeElement.closest && document.activeElement.closest('#tdials')) g.focus();
  try { localStorage.setItem('leyzauber', JSON.stringify(Z)); } catch(err) {}
}
/* Namensvorschläge aus der Auswahl: ein schlichter Name und ein Titel in der Art des Hauses */
const N_EL = {frost:{n:['Frost','Rime','Hoarfrost','Ice'], of:'Frost'}, fire:{n:['Ember','Flame','Cinder','Blaze'], of:'Fire'},
  arcane:{n:['Ley','Starfall','Arcane','Mana'], of:'Gathered Force'}, water:{n:['Dew','Rain','Spring','Water'], of:'Water'},
  gather:{n:['Keen','Stone','Iron','Whole'], of:'What Was Loose, Gathered'}, loosen:{n:['Dust','Mist','Ash','Drift'], of:'What Was Whole, Loosened'},
  stir:{n:['Gust','Stir','Wind','Breath'], of:'What Was Still, Stirred'}, calm:{n:['Hush','Lull','Calm','Still'], of:'What Moved, Stilled'}};
const N_FO = {here:{n:['Cup','Gift','Bloom','Palm'], of:['Gathered in the Hand','Called Into the Palm','Brought Forth Here']}, bolt:{n:['Bolt','Lance','Dart','Arrow'], of:['Sent at the Foe','Loosed Upon One','Flung Across the Air']},
  nova:{n:['Ring','Nova','Circle','Burst'], of:['Cast Down About Him','Laid in a Ring','Let Fall on Every Side']}, cone:{n:['Fan','Breath','Wedge','Wing'], of:['Breathed Out Before Him','Spread Like a Wing','Poured Forward']},
  zone:{n:['Fall','Storm','Field','Veil'], of:['Brought Down Afar','Let Fall Upon a Field','Sent and Spread']}};
const N_DU = {once:{pre:['', '', 'Swift ', ''], of:''}, stay:{pre:['Lingering ', 'Lasting ', 'Resting ', 'Lingering '], of:', Left to Lie'},
  hold:{pre:['Held ', 'Kept ', 'Held ', 'Steadied '], of:', Held by Breath'}, repeat:{pre:['', '', '', ''], post:['s', ' Volley', ' Storm', 's'], of:', Again and Again'},
  bind:{pre:['Bound ', 'Abiding ', 'Bound ', 'Sealed '], of:', Bound to Stay'}};
const N_NUM = ['', 'Once', 'Twice', 'Thrice', 'Four Times', 'Five Times', 'Six Times', 'Seven Times', 'Eight Times'];
const N_TH = {water:'the Cup', candle:'the Candle', blade:'the Blade', stone:'the Broken Stone', air:'the Air of the Room'};
const N_EF = {freeze:['Stilled to Ice','Frost Cup'], warm:['Made Warm','Warming'], vapour:['Given to the Air','Rising Mist'], light:['Kindled','Kindling'],
  sharpen:['Made Keen','Keen Edge'], glow:['Brought to Glow','Forge Glow'], mend:['Made Whole','Mending'], crumble:['Given to Dust','Crumbling'],
  cool:['Made Cool','Cooling Breath'], calm:['Stilled','Stillness']};
function tNames(seed){
  const pick = (a, o = 0) => a[(seed + o) % a.length];
  const E = N_EL[wFamily(Z)] || N_EL.gather, F = N_FO[Z.form], D = N_DU[Z.dur];
  let plain = pick(D.pre, 1) + pick(E.n) + ' ' + pick(F.n, 2);
  if (Z.dur === 'repeat') plain = pick(['Volley of ', 'Rain of ', 'Storm of '], 1) + pick(E.n) + ' ' + pick(F.n, 2) + 's';
  const of = `Of ${E.of} ${pick(F.of)}${Z.dur === 'repeat' ? ', ' + (N_NUM[Z.reps] || Z.reps + ' Times') + ' Over' : D.of}`;
  return {plain: plain.replace(/\s+/g, ' ').trim(), of};
}
function tResult(){
  const G = gFormula(Z), f = G.f, K = wKnown(Z); let name = K ? K.name : '', src = K ? K.src : '', does = '';
  if (G.empty){ $('#tgauge').innerHTML = `<div class="tplate"><small>the rings stand still</small><b>Nothing changes</b><i class="tof">What is and what shall be are the same. Turn a ring.</i></div>`;
    $('#ttext').innerHTML = ''; $('#tformula').innerHTML = `<div class="fbig g">${esc(f)}</div>`; $('#tley').innerHTML = ''; return; }
  let toks, r;
  try { toks = lex(normalize(f)); r = run(parse(toks), OPT()); }
  catch(e){ $('#tgauge').innerHTML = `<p class="hint">${esc(e.message)}</p>`; return; }
  does = gText(Z, r);
  const v = r.change, bad = r.notes.filter(n => n[0] !== 'ok'), ok = !r.notes.some(n => n[0] === 'bad');
  const fam = wFamily(Z), like = !name && G.P.known ? Z_LIKE[fam + '.' + Z.form] : '';
  const bead = $('#tbead'); if (bead) bead.style.transform = `rotate(${tScaleA(v)}deg)`;
  const nm = tNames(T.nseed);
  if ($('#tname')) $('#tname').textContent = name || nm.plain;
  if ($('#tforcetxt')) $('#tforcetxt').textContent = `${fmt(v)} vanyr · about ${fmt(Math.round(v / VANYR_PRO_MANA))} mana`;
  $('#tgauge').innerHTML = `
    <div class="tplate"><small>${name ? 'the tablet reads' : 'a name for it'}</small><b>${esc(name || nm.plain)}</b>
      <small>${esc(src || (like ? 'your own working, akin to ' + like : G.P.known ? 'your own working, from a path the house knows' : 'your own working; the stages are reckoned, not yet tried'))}</small>
      <i class="tof">${esc(nm.of)}</i>
      <span class="tnames"><button type="button" data-tname>Another name</button>${name ? '' : `<button type="button" data-act="copy" data-text="${esc(nm.plain)}">Copy the name</button>`}</span></div>
    <div class="tforce"><span>${fmt(v)}</span><small>vanyr</small></div>
    <div class="trows">
      <div><span>about</span><b>${fmt(Math.round(v / VANYR_PRO_MANA))} mana</b></div>
      <div><span>an apprentice casts it</span><b>${v >= LEHRLING ? 'not at all' : v ? fmt(Math.floor(LEHRLING / v)) + ' times' : '–'}</b></div>
      ${r.far ? `<div><span>farthest reach</span><b>${fmt(r.far * SCHRITT_JE_KERBE)} paces</b></div>` : ''}
      ${r.binding ? `<div><span>binding</span><b>${fmt(r.binding)} vanyr</b></div>` : ''}
    </div>
    <div class="tlamp ${ok ? 'ok' : 'bad'}"><i></i>${ok ? 'the working holds together' : 'the working does not hold'}</div>
`;
  $('#ttext').innerHTML = `${bad.length ? `<ul class="notes">${bad.map(([l, m]) => `<li class="${l}">${m}</li>`).join('')}</ul>` : ''}
    <p class="tdoes">${esc(does)}</p>`;
  try { const ast = parse(toks); lastRun = {ast, r};
    const obj = Z.kind === 'spark' || (Z.now.dens === 0 && Z.now.move) ? 'the air before him' : 'what lies before him';
    B = fixB(astToB(ast, [name || nm.plain, obj])); saveB(); renderWeave('#tweave'); } catch(err) {}
  $('#tformula').innerHTML = `<div class="fbig g">${esc(f)}</div>
    <div class="ex"><button type="button" data-act="copy" data-text="${esc(f)}">Copy the formula</button><button type="button" data-tgo="zauber">How to weave it</button><button type="button" data-tgo="rechner">Write it by hand</button></div>`;
  leyDraw(toks, '#tley');
}
$('#view-tablett').addEventListener('click', e => {
  if (e.target.closest && e.target.closest('#tdrawers')) return;
  const dr = e.target.closest('[data-tdrawer]'); if (dr){ location.hash = dr.dataset.tdrawer; return; }
  const tb = e.target.closest('[data-tturn="front"]'); if (tb){ location.hash = 'tablett'; return; }
  const sd = e.target.closest('[data-tside]'); if (sd){ tTurnSide(sd.dataset.tside); return; }
  const sg = e.target.closest('[data-tsidetoggle]'); if (sg){ tTurnSide(T.side === 'now' ? 'then' : 'now'); return; }
  const kd = e.target.closest('[data-tkind]'); if (kd){ tSetKind(kd.dataset.tkind); return; }
  const sp = e.target.closest('[data-tsp]'); if (sp){ Z.spare = !Z.spare; tTick(true); tCenter(); tResult(); return; }
  const rd = e.target.closest('[data-trad]'); if (rd){ Z.rad = +rd.dataset.trad; tTick(true); tCenter(); tResult(); return; }
  const dl = e.target.closest('.tdial'); if (dl){ const c = +dl.dataset.c, d = T.dials[c], dot = e.target.closest('.tdot');
    tDialSet(c, dot ? +dot.dataset.k : d.vals.indexOf(d.cur) + 1); return; }
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.act === 'copy') return copyBtn(b);
  if (b.dataset.tpre){ if (T.busy) return; const pr = T_CODEX[+b.dataset.tpre][1], kindChange = pr.kind !== Z.kind;
    Object.assign(Z, {spare:true, breaths:0}, JSON.parse(JSON.stringify(pr))); $('#key').value = 1; T.side = 'then'; tTick(true);
    if (kindChange) tReconfigure(); else renderTablet();
    return; }
  if (b.hasAttribute('data-tcodex')){ T.codex = !T.codex; renderTablet(); return; }
  if (b.dataset.tturn === 'back'){ location.hash = 'baukasten'; return; }
  if (b.dataset.act === 'alt'){ B.alt[b.dataset.slot] = (B.alt[b.dataset.slot] || 0) + 1; renderWeave('#tweave'); saveB(); return; }
  if (b.hasAttribute('data-tname')){ T.nseed++; tTick(false); tResult(); return; }
  if (b.dataset.tface){ if (Z.mode !== b.dataset.tface){ Z.mode = b.dataset.tface; T.ang = {}; $('#key').value = 1; tTick(true); renderTablet(); } return; }
  if (b.hasAttribute('data-tsound')){ T.sound = !T.sound; try { localStorage.setItem('leytsound', T.sound ? '1' : '0'); } catch(err) {} renderTablet(); return; }
  if (b.dataset.tgo === 'zauber'){ $('#tweave').scrollIntoView({behavior:'smooth'}); return; }
  if (b.dataset.tgo === 'rechner'){ $('#f').value = zFormulaNow(); location.hash = 'rechner'; show(); return; }
});
$('#view-tablett').addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('#tdrawers')) return;
  const dl = e.target.closest && e.target.closest('.tdial'), sp = e.target.closest && e.target.closest('[data-tsp]');
  if (sp && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); Z.spare = !Z.spare; tTick(true); tCenter(); tResult(); $('#tcenter [data-tsp]').focus(); return; }
  const lv = e.target.closest && e.target.closest('[data-tside],[data-tsidetoggle]');
  if (lv && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); tTurnSide(lv.dataset.tside || (T.side === 'now' ? 'then' : 'now')); return; }
  const rd = e.target.closest && e.target.closest('[data-trad]');
  if (rd && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); const v = +rd.dataset.trad; Z.rad = v; tTick(true); tCenter(); tResult(); $(`#tcenter [data-trad="${v}"]`).focus(); return; }
  if (!dl) return; const c = +dl.dataset.c, d = T.dials[c], i = d.vals.indexOf(d.cur);
  const dd = ['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowDown'].includes(e.key) ? -1 : 0;
  if (!dd) return; e.preventDefault(); if (i + dd < 0 || i + dd >= d.vals.length) return; tDialSet(c, i + dd);
});
$('#view-tablett').addEventListener('input', e => {
  if (e.target.closest && e.target.closest('#tdrawers')) return;
  const t = e.target;
  if (t.dataset.tlev){ const vals = t.dataset.vals.split(',').map(Number), v = vals[+t.value];
    if (t.dataset.tlev === 'key') $('#key').value = v; else Z[t.dataset.tlev] = v;
    tTick(false); t.nextElementSibling.textContent = T.show[t.dataset.tlev](v); tResult();
    try { localStorage.setItem('leyzauber', JSON.stringify(Z)); } catch(err) {} }
  if (t.hasAttribute('data-tspare')){ Z.spare = t.checked; tTick(true); tResult(); }
});

let start = EXAMPLES[0][1];
try { start = localStorage.getItem('leyrechner') || start; } catch(e) {}
$('#f').value = start;
show();
renderForm();
route();
}
