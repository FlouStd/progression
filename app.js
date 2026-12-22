{
const API = 'https://script.google.com/macros/s/AKfycbwtM42QLQoc6SdWxS_7hO_t21sWFR7EFGK6iYuZcidq3yBWF_Kkfl4JTeUXjgQH0Y8K/exec';
const $ = (id) => document.getElementById(id);
const KIND = { tache: 'Tâche cochée', ancre: "Point d'ancrage", rate: 'Raté', pause: 'Pause', tech: 'Technique apprise', retour: 'Retour client', projet: 'Projet terminé' };
const GAIN = { rate: -60, pause: -30, tech: 80, retour: 60, projet: 120 };
const TIME = ["Moins d'1 h", '1 à 3 h', 'Plus de 3 h'];
const m = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '\u202f') + ' m';
const sg = (n) => (n < 0 ? '\u2212' : '+') + m(Math.abs(n));
let data = [], good = [], axis = null, view = 'm', kind = 'rate', sel = null, pts = [], saving = false, whole = false;
const queue = [], shown = {};
let key = '';
try { key = localStorage.getItem('key') || ''; good = data = (key && JSON.parse(localStorage.getItem('data'))) || []; } catch (e) {}
const ticked = {}; // tâches cochées depuis l'ouverture, encore décochables
try { axis = localStorage.getItem('axis'); } catch (e) {}

const el = (tag, text, cls, click) => {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  if (tag === 'button') e.type = 'button';
  if (click) e.onclick = click;
  return e;
};
// L'écran réagit tout de suite, Google suit derrière, une demande à la fois.
const call = (...job) => { if (queue.push(job) === 1) next(); };
const next = async () => {
  const [name, args, ok] = queue[0];
  try {
    // text/plain évite une demande préalable que Google refuse. Aucun cookie n'est envoyé.
    const r = await fetch(API, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ key, name, args }) });
    const d = await r.json();
    if (d.error) throw Object.assign(new Error(d.error), { known: true });
    queue.shift(); good = d.data;
    try { localStorage.setItem('data', JSON.stringify(good)); } catch (e) {}
    const from = ok && ok();
    if (queue.length) return next();
    data = good; $('msg').textContent = data.length ? '' : 'Aucune liste dans Google Tasks.';
    draw(from);
  } catch (e) {
    queue.length = 0; saving = false; data = good; stop();
    if (e.known && e.message === 'cle') { lock('Cette clé ne marche pas.'); return; }
    $('msg').textContent = e.known ? 'Google a répondu : ' + e.message : 'Pas de connexion à Google. Rien n\'a été enregistré à coup sûr.';
    draw();
  }
};
const cur = () => data.find((l) => l.id === axis) || data[0];
const patch = (id, change) => { data = data.map((l) => (l.id === id ? { ...l, ...change(l) } : l)); };
const esc = (t) => t.replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';');
const total = (steps) => steps.reduce((n, s) => n + s.gain, 0);
const above = (alt) => Math.floor(alt / 250) * 250 + 250;

// Bruit régulier : toujours le même relief pour la même courbe.
const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
};
const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1, y * 2.1 + 9) * .3 + noise(x * 4.3, y * 4.3 + 21) * .15;

const grain = {}; // le bruit ne dépend pas de la courbe : on le garde d'une image à l'autre
// La crête passe exactement par chaque étape. Lignes : le chemin fait. Points : ce qui reste jusqu'au palier.
function relief(cv, w, h, ridge, now, base) {
  const k = Math.min(devicePixelRatio || 1, 3), c = cv.getContext('2d'), rows = 78, dx = 2;
  cv.width = w * k; cv.height = h * k; c.scale(k, k);
  if (grain.w !== w) { grain.w = w; grain.rows = []; }
  const top = [];
  for (let x = 0; x <= w + dx; x += dx) top.push(ridge(x));
  for (let n = 0; n < rows; n++) {
    const z = n / (rows - 1), y0 = base + Math.pow(z, 1.25) * (h - base - 6), fall = Math.pow(1 - z, 1.7), ys = [], li = [], keep = grain.rows[n] = grain.rows[n] || [];
    for (let i = 0; i < top.length; i++) {
      const x = i * dx;
      if (!n) { ys.push(top[i]); li.push(1); continue; }
      const [spur, from, soil] = keep[i] = keep[i] || [
        Math.pow(1 - Math.abs(2 * fbm(x * .017 + z * 1.6, z * 3.2 + 4) - 1), 2),
        Math.max(0, Math.min(top.length - 1, Math.round(i + (fbm(x * .01, z * 4) - .5) * 70 * z))),
        fbm(x * .02 + 7, z * 5)];
      const lift = (base - top[from]) * fall * (1 + Math.min(1, z * 6) * (spur * .75 - .45));
      const ground = soil * 44 * Math.sin(Math.PI * Math.min(1, z * 1.1)) * (.4 + spur * .6);
      const room = Math.max(1, y0 - top[i]), v = Math.max(0, lift + ground) / room;
      ys.push(y0 - room * v / Math.pow(1 + Math.pow(v, 6), 1 / 6)); li.push(spur);
    }
    c.beginPath(); c.moveTo(0, h);
    ys.forEach((y, i) => c.lineTo(i * dx, y));
    c.lineTo(w, h); c.fillStyle = '#000'; c.fill();
    const levels = {};
    for (let i = 1; i < ys.length; i++) {
      const light = n ? .16 + .78 * li[i] * li[i] + Math.max(0, Math.min(.35, (ys[i] - ys[i - 1]) * .16)) : 1;
      const key = Math.min(10, Math.round(light * (1 - z * .35) * 10)) / 10;
      (levels[key] = levels[key] || []).push(i);
    }
    c.lineWidth = n ? .7 : 1.6;
    for (const key in levels) {
      c.strokeStyle = c.fillStyle = 'rgba(255,255,255,' + key + ')';
      c.beginPath();
      for (const i of levels[key]) {
        const x = i * dx;
        if (x <= now - (n ? 46 * Math.pow(hash(n, 5), 2) : 0)) { c.moveTo(x - dx, ys[i - 1]); c.lineTo(x, ys[i]); }
        else if ((i + n) % 2) c.fillRect(x, ys[i], 1, 1);
      }
      c.stroke();
    }
  }
  const g = c.createLinearGradient(0, h - 70, 0, h);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000');
  c.fillStyle = g; c.fillRect(0, h - 70, w, 70);
}

let drawn = '';
const H = 430, T = 128, B = 296;
// Place les étapes à l'écran. first : rang de la première étape visible.
function layout(steps, camp, w, all = whole) {
  let a = 0;
  const full = [{ alt: 0, label: 'Départ', gain: 0 }, ...steps.map((s) => ({ ...s, alt: (a += s.gain) }))], pts = all ? full : full.slice(-20);
  const lo = Math.min(...pts.map((p) => p.alt)), hi = Math.max(camp, ...pts.map((p) => p.alt));
  const Y = (v) => B - (v - lo) / (hi - lo) * (B - T), n = pts.length - 1, end = w * .76;
  pts.forEach((p, i) => { p.x = n ? 24 + i * (end - 24) / n : 24; p.y = Y(p.alt); });
  return { pts, first: full.length - pts.length, peak: { x: w * .88, y: Y(camp) } };
}
// Entre deux dispositions : les nouvelles étapes partent de l'ancienne dernière étape.
function between(a, b, t) {
  const mix = (p, q) => ({ ...q, x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  return { pts: b.pts.map((q, i) => mix(a.pts[Math.min(a.pts.length - 1, Math.max(0, i + b.first - a.first))], q)), peak: mix(a.peak, b.peak) };
}

let timer = 0, again = false;
const stop = () => { cancelAnimationFrame(timer); timer = 0; again = false; };
// La montée : la crête avance, le compteur suit, puis le palier recule s'il est franchi.
function climb(from, steps) {
  const w = $('hero').clientWidth, a0 = total(from), a1 = total(steps), c0 = above(a0), c1 = above(a1);
  const one = layout(from, c0, w), two = layout(steps, c0, w), three = layout(steps, c1, w);
  const grow = 1300, move = c1 === c0 ? 0 : 1100, ping = 700, t0 = performance.now(), n = two.pts.length - 1;
  const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2);
  sel = n;
  const frame = (now) => {
    const t = Math.max(0, now - t0), u = ease(Math.min(1, t / grow)), v = move && ease(Math.max(0, Math.min(1, (t - grow) / move)));
    const alt = Math.round(a0 + (a1 - a0) * u);
    height(alt, v ? c1 : c0);
    paint(v ? between(two, three, v) : between(one, two, u), alt, v ? c1 : c0, { gain: a1 - a0, fade: Math.max(0, 1 - Math.max(0, t - grow) / ping), ping: Math.max(0, Math.min(1, (t - grow) / ping)) });
    if (move && t > grow) $('msg').textContent = c1 > c0 ? 'Palier ' + m(c0) + ' franchi' : '';
    if (t < grow + Math.max(move, ping)) { timer = requestAnimationFrame(frame); return; }
    const redo = again;
    stop();
    if (redo) draw(); else paint(three, a1, c1);
  };
  timer = requestAnimationFrame(frame);
}
// Passe des 20 dernières étapes à toute l'ascension, et retour.
function zoom(steps) {
  const w = $('hero').clientWidth, alt = total(steps), camp = above(alt), t0 = performance.now();
  const one = layout(steps, camp, w, whole), two = layout(steps, camp, w, !whole);
  whole = !whole; sel = null; draw();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const frame = (now) => {
    const t = Math.min(1, Math.max(0, now - t0) / 700);
    if (t === 1) { stop(); draw(); return; }
    paint(between(one, two, 1 - Math.pow(1 - t, 3)), alt, camp);
    timer = requestAnimationFrame(frame);
  };
  timer = requestAnimationFrame(frame);
}
const height = (alt, camp) => {
  $('alt').replaceChildren((alt < 0 ? '\u2212' : '') + m(Math.abs(alt)).slice(0, -2), el('span', 'm'));
  $('r1').textContent = m(camp);
  $('r2').textContent = m(Math.max(0, camp - alt));
};

function paint(at, alt, camp, live) {
  const svg = $('chart'), w = $('hero').clientWidth, h = H, peak = at.peak, goal = cur().goal;
  pts = at.pts;
  const n = pts.length - 1, last = pts[n];
  const all = [{ x: -30, y: pts[0].y + 10 }, ...pts, peak, { x: w + 40, y: peak.y + (B - peak.y) * .62 }];
  const slope = (i) => (i && i < all.length - 1 ? (all[i + 1].y - all[i - 1].y) / (all[i + 1].x - all[i - 1].x) * .6 : 0);
  const ridge = (x) => {
    let i = 0;
    while (i < all.length - 2 && x > all[i + 1].x) i++;
    const p = all[i], q = all[i + 1], d = q.x - p.x, t = Math.max(0, Math.min(1, (x - p.x) / d)), t2 = t * t, t3 = t2 * t;
    const y = (2 * t3 - 3 * t2 + 1) * p.y + (t3 - 2 * t2 + t) * d * slope(i) + (3 * t2 - 2 * t3) * q.y + (t3 - t2) * d * slope(i + 1);
    return y + (fbm(x * .11, 3) - .5) * Math.min(26, d * .55) * Math.sin(Math.PI * t);
  };
  const key = [w, peak.y, ...pts.map((p) => p.x + ' ' + p.y)].join();
  if (key !== drawn) { relief($('relief'), w, h, ridge, last.x, B); drawn = key; }

  if (sel == null || sel > n) sel = n;
  svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
  svg.setAttribute('aria-label', 'Montagne de progression, altitude ' + m(alt) + ', prochain palier ' + m(camp) + (goal ? ', sommet : ' + esc(goal) : '') + '. Flèches gauche et droite pour parcourir.');
  const line = (x1, y1, x2, y2, c, more) => '<path d="M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + '" stroke="' + c + '" ' + (more || '') + '/>';
  const c = pts[sel], q = 9;
  // Palier visé, puis viseur sur l'étape choisie.
  let g = line(24, peak.y, peak.x, peak.y, '#6a6a6a', 'stroke-dasharray="1 5"') + line(peak.x, peak.y - 14, peak.x, peak.y - 4, '#fff')
    + '<text x="' + (w - 24) + '" y="' + (peak.y - 20) + '" text-anchor="end"' + (goal ? ' style="fill:#fff"' : '') + '>' + (goal ? esc(goal.length > 38 ? goal.slice(0, 37) + '…' : goal) : m(camp)) + '</text>';
  // Trop d'étapes pour toutes les marquer : on garde les projets et sommets atteints.
  const tight = n && (last.x - pts[0].x) / n < 9;
  pts.forEach((p) => { if (p.kind === 'projet') g += line(p.x, p.y - 20, p.x, p.y - 7, '#fff', 'stroke-width="2"'); if (!tight) g += line(p.x - 3, p.y, p.x + 3, p.y, '#fff') + line(p.x, p.y - 3, p.x, p.y + 3, '#fff'); });
  g += line(c.x, c.y + 14, c.x, h - 26, '#fff', 'stroke-dasharray="1 4"');
  g += '<path fill="#000" stroke="none" d="M' + (c.x - 3) + ' ' + (c.y - 3) + 'h6v6h-6z"/><path fill="none" stroke="#fff" stroke-width="1.5" d="M' + (c.x - 3) + ' ' + (c.y - 3) + 'h6v6h-6z'
    + [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => 'M' + (c.x + i * q) + ' ' + (c.y + j * (q - 5)) + 'V' + (c.y + j * q) + 'H' + (c.x + i * (q - 5))).join('') + '"/>';
  const date = c.at ? new Date(c.at).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) : '';
  g += '<text x="' + Math.max(44, c.x) + '" y="' + (h - 10) + '" text-anchor="middle" style="fill:#fff">' + date + '</text>';
  if (live) {
    const r = q + 26 * live.ping;
    g += '<path fill="none" stroke="#fff" opacity="' + (live.ping && 1 - live.ping) + '" d="M' + (c.x - r) + ' ' + (c.y - r) + 'h' + 2 * r + 'v' + 2 * r + 'h' + -2 * r + 'z"/>'
      + '<text x="' + (c.x - 16) + '" y="' + (c.y - 16) + '" text-anchor="end" opacity="' + live.fade + '" style="fill:#fff;font-size:17px">' + sg(live.gain) + '</text>';
  }
  svg.innerHTML = g;
  $('sl').textContent = c.label;
  $('sg').textContent = c.gain ? sg(c.gain) : '';
}

function draw(from) {
  if (timer && !from) { again = true; return; }
  stop();
  const l = cur();
  $('axes').replaceChildren(...data.map((x) => el('button', (x.title.replace(/\p{Extended_Pictographic}|\uFE0F/gu, '').trim() || x.title) + (x.open.length ? ' ' + x.open.length : ''), x === l ? 'on' : 'g', () => {
    stop(); naming(false); axis = x.id; sel = null; try { localStorage.setItem('axis', axis); } catch (e) {} draw();
  })));
  $('nav').replaceChildren(...[['m', 'Progression'], ['l', 'Carnet'], ['b', 'Bilan']].map(([k, t]) => el('button', t, k === view ? 'on' : 'g', () => { stop(); view = k; draw(); scrollTo(0, 0); })));
  for (const k of 'mlb') $('v-' + k).hidden = !l || k !== view;
  if (!l) return;
  const alt = total(l.steps), camp = above(alt);
  $('r3').textContent = sg(total(l.steps.filter((s) => s.at > Date.now() - 6048e5)));
  if (view === 'm') {
    // À l'ouverture : on rejoue ce qui a été coché dans Google Tasks depuis la dernière visite.
    if (!shown[l.id]) {
      shown[l.id] = true;
      try { const n = Number(localStorage.getItem('seen:' + l.id)); if (n && n < l.steps.length) from = l.steps.slice(0, n); } catch (e) {}
    }
    try { localStorage.setItem('seen:' + l.id, l.steps.length); } catch (e) {}
    if (from && from.length < l.steps.length && !matchMedia('(prefers-reduced-motion: reduce)').matches) climb(from, l.steps);
    else { height(alt, camp); paint(layout(l.steps, camp, $('hero').clientWidth), alt, camp); }
  }

  $('all').hidden = l.steps.length < 20;
  $('all').textContent = whole ? 'Voir les 20 dernières étapes' : "Voir toute l'ascension";
  $('all').onclick = () => { if (!timer) zoom(l.steps); };
  const name = el('button', l.goal || 'Donner un nom au sommet', l.goal ? '' : 'g', () => { $('gi').value = l.goal; naming(true); $('gi').focus(); });
  if (l.goal) name.prepend(el('small', 'Sommet'));
  $('gv').replaceChildren(name);
  if (l.goal) {
    const b = el('button', 'Atteint', '', () => {
      const was = cur().steps;
      sel = null; stop();
      patch(l.id, (x) => ({ goal: '', steps: [...x.steps, { id: 'attente', kind: 'projet', label: l.goal, at: Date.now(), gain: 120 }] }));
      $('msg').textContent = 'Sommet atteint';
      draw(was); scrollTo({ top: 0, behavior: 'smooth' });
      call('reachGoal', [l.id, l.goal]);
    });
    b.append(el('small', sg(120)));
    $('gv').append(b);
  }

  const done = l.steps.filter((s) => ticked[s.id]);
  const rows = [...l.open.map((t) => [t, false]), ...done.map((t) => [t, true])].map(([t, on]) => {
    const r = el('div', null, 'row'), b = el('button', null, 't', () => {
      const { id, label, size, gain } = t, was = cur().steps;
      ticked[id] = !on; sel = null; stop();
      patch(l.id, (x) => (on
        ? { steps: x.steps.filter((s) => s.id !== id), open: [...x.open, { id, label, size, gain }] }
        : { open: x.open.filter((s) => s.id !== id), steps: [...x.steps, { id, kind: 'tache', label, at: Date.now(), size, gain }] }));
      $('msg').textContent = '';
      draw(on ? undefined : was);
      if (!on) scrollTo({ top: 0, behavior: 'smooth' });
      if (!on) try { navigator.vibrate(12); } catch (e) {}
      call('setDone', [l.id, id, !on]);
    });
    b.setAttribute('aria-pressed', on);
    b.append(el('i'), el('span', t.label));
    const s = el('button', sg(t.gain), '', () => {
      const size = (t.size + 1) % 3, set = (x) => (x.id === t.id ? { ...x, size, gain: [20, 50, 100][size] } : x);
      stop(); patch(l.id, (x) => ({ open: x.open.map(set), steps: x.steps.map(set) })); draw();
      call('setSize', [t.id, size]);
    });
    s.setAttribute('aria-label', 'Changer la durée de ' + t.label + ' : ' + TIME[t.size]);
    s.append(el('small', TIME[t.size]));
    r.append(b, s);
    return r;
  });
  $('tasks').replaceChildren(...(rows.length ? rows : [el('p', 'Rien à faire dans cette liste.', 'g')]));

  $('log').replaceChildren(...(l.steps.length ? [...l.steps].reverse().map((s) => {
    const r = el('div', null, 'row'), a = el('div', s.label);
    a.append(el('small', KIND[s.kind] + ', ' + new Date(s.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })));
    if (s.kind !== 'tache') a.append(el('button', 'Supprimer', 'g', () => { sel = null; call('removeReview', [s.id]); }));
    r.append(a, el('span', sg(s.gain)));
    return r;
  }) : [el('p', 'Ta première étape apparaîtra ici.', 'g')]));
  form();
}

function form() {
  $('kinds').replaceChildren(...Object.keys(GAIN).map((k) => { const b = el('button', KIND[k], k === kind ? 'on' : 'g', () => { kind = k; form(); }); b.setAttribute('aria-pressed', k === kind); return b; }));
  const down = GAIN[kind] < 0;
  $('lw').hidden = !down;
  $('save').textContent = 'Ajouter (' + sg(GAIN[kind] + (down && $('lesson').value.trim() ? 90 : 0)) + ')';
  $('save').disabled = saving;
}
const naming = (on) => { $('gf').hidden = !on; $('gv').hidden = on; };
$('gf').onsubmit = (e) => {
  e.preventDefault();
  const goal = $('gi').value.trim(), id = cur().id;
  naming(false);
  if (goal !== cur().goal) { patch(id, () => ({ goal })); call('setGoal', [id, goal]); }
  draw();
};
$('lesson').oninput = form;
$('save').onclick = () => {
  const was = cur().steps;
  saving = true; form(); $('msg').textContent = 'Enregistrement…';
  call('addReview', [cur().id, kind, $('what').value.trim() || KIND[kind], $('lesson').value.trim()], () => {
    saving = false; $('what').value = $('lesson').value = ''; view = 'm'; sel = null; scrollTo(0, 0);
    return was;
  });
};
const pick = (i) => { stop(); sel = Math.max(0, Math.min(pts.length - 1, i)); draw(); };
$('chart').onclick = (e) => {
  $('chart').blur();
  const x = e.clientX - $('chart').getBoundingClientRect().left;
  pick(pts.reduce((b, p, i) => (Math.abs(p.x - x) < Math.abs(pts[b].x - x) ? i : b), 0));
};
$('chart').onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); pick(sel + d); } };
addEventListener('resize', () => { if (data.length) { stop(); draw(); } });
// Sans clé, l'appli ne montre rien et n'appelle personne.
function lock(text) {
  key = ''; data = good = [];
  try { localStorage.removeItem('key'); localStorage.removeItem('data'); } catch (e) {}
  draw(); $('axes').replaceChildren(); $('nav').replaceChildren();
  $('kf').hidden = false; $('msg').textContent = text;
}
$('kf').onsubmit = (e) => {
  e.preventDefault();
  key = $('ki').value.trim(); $('ki').value = '';
  if (!key) return;
  try { localStorage.setItem('key', key); } catch (e) {}
  $('kf').hidden = true; refresh();
};
let fresh = 0;
const refresh = () => {
  if (!key || queue.length || saving) return;
  fresh = Date.now();
  if (!data.length) $('msg').textContent = 'Chargement…';
  // Ce qui a été coché ailleurs depuis la dernière fois est rejoué à l'écran.
  const id = data.length && cur().id, was = id && cur().steps;
  call('getData', [], () => { const l = good.find((x) => x.id === axis) || good[0]; return was && l && l.id === id ? was : undefined; });
};
// Au retour dans l'appli, puis chaque minute tant qu'elle est ouverte.
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - fresh > 3e3) refresh(); });
setInterval(() => { if (!document.hidden && !timer && Date.now() - fresh > 55e3) refresh(); }, 1e4);
if (key) { draw(); refresh(); } else lock('');
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
}
