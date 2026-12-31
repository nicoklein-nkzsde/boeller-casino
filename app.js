'use strict';
/* ---------- Helfer ---------- */
const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'style') e.style.cssText = v;
    else if (k in e) e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.filter(k => k != null));
  return e;
};
const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const ri = n => Math.floor(rnd() * n);
const fmt = n => Math.round(n).toLocaleString('de-DE');
const eur = n => fmt(n) + '\u00a0€';
const fx2 = n => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const mx = m => (m >= 100 ? fmt(m) : fx2(m)) + '×';
const wait = ms => new Promise(r => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const START = 1000;
const COLORS = ['#ffc24b', '#ff7d9f', '#4be3ac', '#7cc4ff', '#c79bff', '#ff9d5c', '#d8ec62', '#f3b3e6'];

/* ---------- Zustand ---------- */
const KEY = 'boeller-casino';
const fresh = () => ({ players: [], cur: null, log: [], hist: [], bet: 50, mute: false, year: new Date().getFullYear(), game: 'rakete' });
let S = fresh();
try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const cur = () => S.players.find(p => p.id === S.cur);
let locks = 0;
const locked = () => { if (locks > 0) toast('Erst die laufende Runde beenden.'); return locks > 0; };

function take(p, amt) {
  if (!p) { openPlayers(); return false; }
  if (!(amt >= 1)) { toast('Mindestens 1 € Einsatz.'); return false; }
  if (amt > p.bal) { toast(p.bal ? `${p.name} hat nur noch ${eur(p.bal)}.` : `${p.name} ist pleite. In der Rangliste gibt es Nachschub.`); return false; }
  p.bal -= amt; ui(); return true;
}
function settle(p, game, bet, back) {
  back = Math.round(back);
  p.bal += back;
  S.log.unshift({ n: p.name, g: game, d: back - bet });
  S.log.length = Math.min(S.log.length, 8);
  if (back > bet) celebrate(p, game, back - bet, back / bet); else if (back < bet) sound('lose');
  ui();
}

/* ---------- Oberfläche ---------- */
let toastT;
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2400); }

function ui() {
  const p = cur();
  $('#bal').textContent = p ? eur(p.bal) : '0 €';
  $('#curName').textContent = p ? p.name + ', Spielgeld' : 'Kein Spieler';
  $('#turns').replaceChildren(...S.players.map(q => {
    const b = el('button', { onclick() { if (q.id === S.cur || locked()) return; S.cur = q.id; ui(); game && game.turn && game.turn(); } },
      el('i', { style: `--c:${q.color}` }), q.name);
    b.setAttribute('aria-pressed', q.id === S.cur); return b;
  }));
  $('#turns').style.display = S.players.length > 1 && S.game !== 'rakete' ? '' : 'none';
  const net = q => q.bal - q.loan;
  $('#rank').replaceChildren(...[...S.players].sort((a, b) => net(b) - net(a)).map(q => el('li', { className: 'rk' },
    el('i', { style: `--c:${q.color}` }), el('span', {}, q.name),
    q.loan ? el('small', {}, `${eur(q.loan)} geliehen`) : null,
    q.bal < 10 && !locks ? el('button', { className: 'btn quiet', onclick() { q.bal += START; q.loan += START; toast(`${q.name} leiht sich 1.000 €.`); ui(); } }, '1.000 € leihen') : null,
    el('b', {}, eur(q.bal)))));
  $('#log').replaceChildren(...(S.log.length ? S.log.map(l => el('li', {}, el('span', {}, l.n), el('small', {}, l.g),
    el('b', { className: l.d > 0 ? 'win' : l.d < 0 ? 'lose' : '' }, (l.d > 0 ? '+' : '') + eur(l.d)))) : [el('li', { className: 'empty' }, 'Noch keine Runde gespielt.')]));
  $('#mute').innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/>' + (S.mute ? '<path d="M17 9l5 6M22 9l-5 6"/>' : '<path d="M17 9a4 4 0 010 6M19.500 6.500a8 8 0 010 11"/>') + '</svg>';
  $('#mute').setAttribute('aria-label', S.mute ? 'Ton an' : 'Ton aus');
  save();
}
$('#mute').onclick = () => { S.mute = !S.mute; ui(); };

/* Spieler */
function renderPlayers() {
  $('#plist').replaceChildren(...S.players.map(p => el('li', {}, el('i', { style: `--c:${p.color}` }), el('span', {}, p.name),
    el('button', { onclick() { S.players = S.players.filter(q => q !== p); if (S.cur === p.id) S.cur = S.players[0]?.id ?? null; renderPlayers(); ui(); } }, 'Entfernen'))));
  $('#closePlayers').disabled = !S.players.length;
}
function openPlayers() { if (locked()) return; renderPlayers(); disarm(); if (!$('#players').open) $('#players').showModal(); $('#addName').focus(); }
$('#openPlayers').onclick = openPlayers;
function addPlayer() {
  const n = $('#addName').value.trim(); if (!n) return;
  if (S.players.length >= 8) return toast('Maximal 8 Spieler.');
  const used = S.players.map(p => p.color);
  const p = { id: Date.now() + '-' + ri(1e6), name: n, bal: START, loan: 0, color: COLORS.find(c => !used.includes(c)) };
  S.players.push(p); S.cur ??= p.id; $('#addName').value = ''; renderPlayers(); ui();
}
$('#addName').oninput = () => { $('#closePlayers').disabled = !S.players.length && !$('#addName').value.trim(); };
$('#addForm').onsubmit = e => { e.preventDefault(); addPlayer(); $('#addName').focus(); };
$('#closePlayers').onclick = () => { addPlayer(); $('#players').close(); };
$('#players').addEventListener('cancel', e => { if (!S.players.length) e.preventDefault(); });
$('#players').addEventListener('close', () => { if (!S.players.length) return openPlayers(); show(S.game); });
let armed = false;
const disarm = () => { armed = false; $('#reset').textContent = 'Abend zurücksetzen'; };
$('#reset').onclick = () => {
  if (!armed) { armed = true; $('#reset').textContent = 'Wirklich alles auf Anfang?'; return; }
  S.players.forEach(p => { p.bal = START; p.loan = 0; }); S.log = []; S.hist = []; disarm(); ui(); toast('Alle starten wieder mit 1.000 €.');
};

/* Ton */
let ac;
function tone(f, t = 0, d = .12, type = 'triangle', v = .12) {
  if (S.mute) return;
  try {
    ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime + t;
    o.type = type; o.frequency.setValueAtTime(f, n); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.001, n + d);
    o.connect(g).connect(ac.destination); o.start(n); o.stop(n + d);
  } catch {}
}
function boom() {
  if (S.mute) return;
  try {
    ac ??= new (window.AudioContext || window.webkitAudioContext)();
    const len = ac.sampleRate * .7, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = .5;
    s.buffer = b; s.connect(f).connect(g).connect(ac.destination); s.start();
  } catch {}
}
function noise(d, freq, q, vol, env) {
  if (S.mute) return;
  try {
    ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
    const len = Math.floor(ac.sampleRate * d), b = ac.createBuffer(1, len, ac.sampleRate), a = b.getChannelData(0); for (let i = 0; i < len; i++) a[i] = (Math.random() * 2 - 1) * env(i / len);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol; s.buffer = b; s.connect(f).connect(g).connect(ac.destination); s.start(); return f;
  } catch {}
}
const clack = (v = 1) => noise(.05, 2600, 3, .9 * v, x => (1 - x) ** 6);
const rolling = d => { const f = noise(d, 1100, 1.2, .16, x => Math.min(1, x * 12) * (1 - x) ** .5 * (.7 + .3 * Math.sin(x * x * -160 + x * 330))); if (f) f.frequency.linearRampToValueAtTime(420, ac.currentTime + d); };
function sound(k) {
  if (k === 'win') [523, 659, 784].forEach((f, i) => tone(f, i * .07));
  if (k === 'jackpot') [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, i * .08, .25));
  if (k === 'lose') tone(150, 0, .25, 'sine', .15);
  if (k === 'tick') tone(900, 0, .03, 'square', .03);
  if (k === 'pop') tone(700, 0, .08);
}

/* ---------- Feuerwerk über der ganzen Seite ---------- */
const fxc = $('#fx'), fg = fxc.getContext('2d');
let parts = [], fxEnd = 0, fxOn = false, nextB = 0;
function burst(list, x, y, n, pow) {
  const c = COLORS[ri(COLORS.length)], c2 = COLORS[ri(COLORS.length)];
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = pow * Math.sqrt(Math.random()); list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: 1, k: .5 + Math.random() * .5, c: i % 3 ? c : c2 }); }
}
function drawParts(g, list, dt) {
  for (const p of list) {
    p.vx *= .985 ** (dt * 60); p.vy = p.vy * .985 ** (dt * 60) + 130 * dt; const ox = p.x, oy = p.y;
    p.x += p.vx * dt; p.y += p.vy * dt; p.l -= p.k * dt;
    g.globalAlpha = Math.max(0, p.l); g.strokeStyle = p.c; g.lineWidth = 2.5; g.beginPath(); g.moveTo(ox - p.vx * .03, oy - p.vy * .03); g.lineTo(p.x, p.y); g.stroke();
  }
  g.globalAlpha = 1; return list.filter(p => p.l > 0);
}
function fireworks(ms) {
  if (calm) ms = Math.min(ms, 600);
  fxEnd = Math.max(fxEnd, performance.now() + ms); if (fxOn) return; fxOn = true; let last = performance.now();
  (function f(t) {
    const dt = Math.min(.05, Math.max(0, (t - last) / 1000)); last = t;
    if (fxc.width !== innerWidth) fxc.width = innerWidth; if (fxc.height !== innerHeight) fxc.height = innerHeight;
    fg.clearRect(0, 0, innerWidth, innerHeight);
    if (t < fxEnd && t > nextB) { nextB = t + 260; burst(parts, innerWidth * (.1 + .8 * Math.random()), innerHeight * (.1 + .4 * Math.random()), 90, 420); boom(); }
    parts = drawParts(fg, parts, dt); drawCoins(fg, dt);
    if (t < fxEnd || parts.length || coins.length) requestAnimationFrame(f); else { fg.clearRect(0, 0, innerWidth, innerHeight); fxOn = false; }
  })(last);
}

/* ---------- Gewinn-Eskalation ---------- */
const TIERS = [
  { min: 0, t: ['Gewonnen!', 'Läuft!', 'Stark!'], ms: 1500, coins: 45 },
  { min: 2, t: ['BÄÄÄM!', 'Ja Mann!', 'Sauber!'], ms: 2300, coins: 120 },
  { min: 5, t: ['RIESENGEWINN!', 'Absoluter Wahnsinn!', 'Was geht ab!'], ms: 3400, coins: 260 },
  { min: 15, t: ['JACKPOT!!!', 'KOMPLETTE ESKALATION!!!'], ms: 5200, coins: 520 }];
let coins = [], winT, winRaf;
function rain(n, ms) {
  if (calm) n = Math.min(n, 20);
  for (let i = 0; i < n; i++) coins.push({ x: Math.random() * innerWidth, y: -30 - Math.random() * innerHeight * ms / 1300, vx: (Math.random() - .5) * 90, vy: 260 + Math.random() * 260, r: 9 + Math.random() * 13, a: Math.random() * 6, w: 5 + Math.random() * 9 });
}
function fountain(n) {
  if (calm) return;
  for (let i = 0; i < n; i++) { const l = i % 2; coins.push({ x: l ? -10 : innerWidth + 10, y: innerHeight, vx: (l ? 1 : -1) * (180 + Math.random() * innerWidth * .55), vy: -500 - Math.random() * innerHeight * .8, r: 9 + Math.random() * 11, a: Math.random() * 6, w: 5 + Math.random() * 9 }); }
}
function drawCoins(g, dt) {
  for (const c of coins) {
    c.vy += 620 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.w * dt; if (c.y < -40) continue;
    const k = Math.cos(c.a), w = Math.max(.12, Math.abs(k)); g.save(); g.translate(c.x, c.y); g.scale(w, 1);
    g.fillStyle = k > 0 ? '#ffc93d' : '#d9921a'; g.beginPath(); g.arc(0, 0, c.r, 0, 7); g.fill(); g.lineWidth = c.r * .16; g.strokeStyle = '#a5650a'; g.stroke();
    if (w > .35) { g.fillStyle = '#8a5204'; g.font = `800 ${c.r * 1.25}px Figtree,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('€', 0, c.r * .06); }
    g.restore();
  }
  coins = coins.filter(c => c.y < innerHeight + 40);
}
function fanfare(l) {
  const ch = [[523, 659, 784], [587, 740, 880], [659, 831, 988], [784, 988, 1175, 1568]];
  const up = [523, 659, 784, 1047, 1319, 1568, 2093];
  up.slice(0, 4 + l).forEach((f, i) => { tone(f, i * .055, .16, 'square', .06); tone(f * 1.005, i * .055, .2, 'sawtooth', .04); });
  const s = .28 + l * .05; for (let i = 0; i <= l; i++) ch[i === l && l ? 3 : i].forEach(f => { tone(f, s + i * .2, i === l ? .9 : .2, 'sawtooth', .055); tone(f / 2, s + i * .2, i === l ? .9 : .2, 'triangle', .09); });
  tone(65, s, .5, 'sine', .4);
  for (let i = 0; i < 8 + l * 16; i++) { const t = .3 + Math.random() * (.6 + l * .9), f = 2400 + Math.random() * 2600; tone(f, t, .13, 'sine', .05); tone(f * 1.5, t + .02, .1, 'sine', .03); }
  if (l) { boom(); noise(1.2 + l * .9, 1500, .6, .1 + l * .09, x => Math.min(1, x * 6) * (1 - x) * (.75 + .25 * Math.sin(x * 60))); }
  if (l === 3) for (let i = 0; i < 14; i++) tone(i % 2 ? 1175 : 880, 1.2 + i * .13, .13, 'square', .06);
}
function celebrate(p, game, plus, m) {
  let l = TIERS.length - 1; while (m < TIERS[l].min) l--;
  if (game === 'Plinko' && m < 1.5) return sound('win');
  const T = TIERS[l], box = $('#win'), amt = $('#winAmt'), title = T.t[ri(T.t.length)], t0 = performance.now(), up = Math.min(T.ms * .55, 1900);
  fanfare(l); rain(T.coins, T.ms); if (l) fountain(30 * l); if (l > 1) fireworks(T.ms); else fireworks(0);
  $('#winTitle').textContent = title; $('#winWho').textContent = `${p.name} räumt ab, ${mx(m)}`;
  box.className = ''; void box.offsetWidth; box.className = `on t${l}` + (game === 'Rakete' ? ' low' : ''); box.style.setProperty('--c', p.color);
  document.body.classList.remove('quake'); if (l && !calm) { void document.body.offsetWidth; document.body.classList.add('quake'); }
  cancelAnimationFrame(winRaf); let tk = 0;
  (function f() { const k = Math.min(1, (performance.now() - t0) / up); amt.textContent = '+' + eur(plus * (1 - (1 - k) ** 3)); const q = Math.floor(k * 22); if (q !== tk) { tk = q; tone(700 + q * 60, 0, .04, 'square', .035); } if (k < 1) winRaf = requestAnimationFrame(f); })();
  clearTimeout(winT); winT = setTimeout(() => { box.className = ''; document.body.classList.remove('quake'); }, T.ms);
  if (l > 1 && !S.mute) try { const u = new SpeechSynthesisUtterance(`${title.replace(/!+/g, '!')} ${p.name}!`); u.lang = 'de-DE'; u.pitch = 1.5; u.rate = 1.1; speechSynthesis.speak(u); } catch {}
}

/* Countdown */
function clock() {
  const n = new Date(), y = n.getFullYear();
  if (y > S.year) {
    S.year = y; S.players.forEach(p => p.bal += 1000); ui(); fireworks(20000); toast(`Frohes neues Jahr! 1.000 € für alle.`);
  }
  if (n.getMonth() === 0 && n.getDate() === 1) { $('#clockLabel').textContent = 'Frohes neues Jahr'; $('#clock').textContent = y; return; }
  const s = Math.ceil((new Date(y + 1, 0, 1) - n) / 1000), d = Math.floor(s / 86400), pad = v => String(v).padStart(2, '0');
  $('#clockLabel').textContent = `Bis ${y + 1}`;
  $('#clock').textContent = (d ? d + ' T ' : '') + [Math.floor(s % 86400 / 3600), Math.floor(s % 3600 / 60), s % 60].map(pad).join(':');
}
setInterval(clock, 250);

/* ---------- Bausteine ---------- */
const field = (label, ...kids) => el('div', { className: 'f' }, el('div', { className: 'lab' }, label), ...kids);
function betBox() {
  const i = el('input', { type: 'number', min: 1, inputMode: 'numeric', value: S.bet, 'aria-label': 'Einsatz' });
  const set = v => { S.bet = Math.max(1, Math.floor(v) || 1); i.value = S.bet; save(); i.dispatchEvent(new Event('betchange')); };
  i.oninput = () => { S.bet = Math.max(0, Math.floor(+i.value) || 0); i.dispatchEvent(new Event('betchange')); };
  i.onblur = () => set(S.bet);
  const b = (t, f) => el('button', { onclick: () => set(f()) }, t);
  const w = field('Einsatz in Euro', el('div', { className: 'bet' }, i, b('½', () => S.bet / 2), b('2×', () => Math.min(S.bet * 2, Math.max(1, cur()?.bal || 1))), b('Max', () => cur()?.bal || 1)));
  w.input = i; w.lock = on => w.querySelectorAll('input,button').forEach(x => x.disabled = on);
  return w;
}
function seg(label, opts, val, cb) {
  const bs = opts.map(([v, t]) => el('button', { onclick() { val = v; mark(); cb(v); } }, t));
  const mark = () => bs.forEach((b, i) => b.setAttribute('aria-pressed', opts[i][0] === val)); mark();
  const w = field(label, el('div', { className: 'seg' }, ...bs)); w.lock = on => bs.forEach(b => b.disabled = on); return w;
}
const go = (t, f) => el('button', { className: 'btn go big', onclick: f }, t);
function canvasFit(c) { const r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); c.width = r.width * d; c.height = r.height * d; const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); return [g, r.width, r.height]; }
const STAR = '<svg viewBox="0 0 32 32" fill="#ffc24b"><path d="M16 2l3.400 9.200L29 8l-6 8 6 8-9.600-3.200L16 30l-3.400-9.200L3 24l6-8-6-8 9.600 3.200z"/></svg>';
const BOMB = '<svg viewBox="0 0 32 32"><rect x="10" y="11" width="12" height="19" rx="2" fill="#1a1236"/><rect x="10" y="16" width="12" height="6" fill="#f5f1ff"/><path d="M16 11c0-5 6-3 6-8" fill="none" stroke="#1a1236" stroke-width="2.500" stroke-linecap="round"/><circle cx="22" cy="3" r="2.500" fill="#ffc24b"/></svg>';

/* ---------- Mathe ---------- */
const crashPoint = () => Math.max(1, Math.min(10000, Math.floor(99 / (1 - rnd())) / 100));
const mineMult = (m, k) => { let v = .99; for (let i = 0; i < k; i++) v *= (25 - i) / (25 - m - i); return v; };
const binom = n => { const r = [1]; for (let i = 1; i <= n; i++) r.push(r[i - 1] * (n - i + 1) / i); return r.map(v => v / 2 ** n); };
function plinkoTable(rows, risk) {
  const [base, q] = { low: [.4, .35], mid: [.2, .65], high: [0, .85] }[risk], p = binom(rows);
  const c = (.985 - base) / p.reduce((s, x) => s + x ** (1 - q), 0);
  return p.map(x => { const m = base + c * x ** -q; return m >= 10 ? Math.floor(m) : Math.round(m * 10) / 10; });
}
const REEL = [['🧨', 6, 3], ['🥂', 5, 6], ['🍀', 4, 10], ['🐷', 3, 25], ['🎆', 2, 100]];
const slotMult = r => { const [a, b, c] = r; if (a === b && b === c) return REEL[a][2]; const pr = a === b || a === c ? a : b === c ? b : -1; return pr < 0 ? 0 : pr === 4 ? 2 : 1; };
const slotPick = () => { let n = ri(20); return REEL.findIndex(r => (n -= r[1]) < 0); };
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
function rouletteMult(k, n) {
  if (k[0] === 'n') return +k.slice(1) === n ? 36 : 0;
  if (!n) return 0;
  return { red: RED.has(n) && 2, black: !RED.has(n) && 2, even: n % 2 === 0 && 2, odd: n % 2 === 1 && 2, low: n < 19 && 2, high: n > 18 && 2,
    d1: n < 13 && 3, d2: n > 12 && n < 25 && 3, d3: n > 24 && 3, c1: n % 3 === 1 && 3, c2: n % 3 === 2 && 3, c3: n % 3 === 0 && 3 }[k] || 0;
}
const bjVal = h => { let s = 0, a = 0; for (const c of h) { s += c.r === 1 ? 11 : Math.min(10, c.r); if (c.r === 1) a++; } while (s > 21 && a) { s -= 10; a--; } return s; };

/* ---------- Spiele ---------- */
const GAMES = {};

GAMES.rakete = { name: 'Rakete', mount(C, T) {
  T.classList.add('sky');
  const cv = el('canvas'), M = el('div', { className: 'mult' }, '1,00×'), sub = el('div', { className: 'sub' }, 'Alle setzen, dann zünden.'), H = el('div', { className: 'hist' });
  T.append(cv, M, sub, H);
  let [g, W, Ht] = canvasFit(cv), phase = 'idle', t0 = 0, crash = 1, sparks = [], raf, last = performance.now(), rows = [], px = 0, py = 0, alive = true;
  const stars = Array.from({ length: 70 }, () => [Math.random(), Math.random() * .8, Math.random() * 1.4 + .4]);
  const city = Array.from({ length: 26 }, () => [.05 + Math.random() * .13, Math.random()]);
  const hist = () => H.replaceChildren(...S.hist.slice(0, 7).map(m => el('span', { className: m >= 5 ? 'hi' : '' }, mx(m))));
  const multAt = t => Math.floor(Math.exp(.15 * (t - t0) / 1000) * 100) / 100;
  function setup() {
    phase = 'idle';
    rows = S.players.map(p => {
      const old = rows.find(r => r.p === p);
      const r = { p, on: old ? old.on && p.bal > 0 : p.bal > 0, bet: Math.max(1, Math.min(old ? old.want : S.bet, p.bal)), want: old ? old.want : S.bet };
      return r;
    });
    C.replaceChildren(el('div', { className: 'note' }, 'Vor dem Knall rausgehen. Zu spät ist der Einsatz weg.'),
      field('Wer fliegt mit?', ...rows.map((r, i) => el('div', { className: 'crow', style: `--c:${r.p.color}` },
        el('input', { type: 'checkbox', id: 'cr' + i, checked: r.on, disabled: r.p.bal < 1, onchange() { r.on = this.checked; } }),
        el('label', { htmlFor: 'cr' + i }, r.p.name),
        el('input', { type: 'number', min: 1, value: r.bet, inputMode: 'numeric', 'aria-label': 'Einsatz ' + r.p.name, oninput() { r.bet = r.want = Math.floor(+this.value) || 0; } })))),
      go('Rakete zünden', start));
  }
  function start() {
    if (phase !== 'idle') return;
    const inn = rows.filter(r => r.on);
    if (!inn.length) return S.players.some(p => p.bal > 0) ? toast('Mindestens einer muss mitfliegen.') : toast('Alle pleite. In der Rangliste gibt es Nachschub.');
    const bad = inn.find(r => !(r.bet >= 1) || r.bet > r.p.bal); if (bad) return take(bad.p, bad.bet) && 0;
    locks++; inn.forEach(r => { take(r.p, r.bet); r.out = 0; });
    crash = crashPoint(); t0 = performance.now(); phase = 'fly'; sub.textContent = ''; M.className = 'mult';
    C.replaceChildren(el('div', { className: 'note' }, inn.length > 1 ? 'Eigenen Knopf drücken, um rauszugehen.' : 'Drücken, um rauszugehen.'), el('div', { className: 'cout' }, ...inn.map((r, i) => {
      r.val = el('span', {}, ''); r.btn = el('button', { style: `--c:${r.p.color}`, onclick: () => out(r) }, el('span', {}, (inn.length > 1 ? `${i + 1}  ` : '') + r.p.name), r.val); return r.btn;
    })), inn.length > 1 ? el('div', { className: 'note' }, `Am Laptop gehen auch die Tasten 1 bis ${inn.length}.`) : null);
    act = inn;
  }
  let act = [];
  function out(r) {
    if (phase !== 'fly' || r.out) return; const m = multAt(performance.now()); if (m >= crash) return;
    r.out = m; r.btn.disabled = true; r.btn.classList.add('ok'); r.val.textContent = `+${fmt(r.bet * m - r.bet)} bei ${mx(m)}`; settle(r.p, 'Rakete', r.bet, r.bet * m);
  }
  const key = e => { if (e.target.matches('input') || e.repeat) return; if (e.key === ' ' && act.length === 1 && phase === 'fly') { e.preventDefault(); out(act[0]); } else if (act[+e.key - 1]) out(act[+e.key - 1]); };
  addEventListener('keydown', key);
  function bang() {
    phase = 'boom'; M.textContent = mx(crash); M.className = 'mult lose'; sub.textContent = 'Geplatzt';
    burst(sparks, px, py, 130, 330); boom();
    act.filter(r => !r.out).forEach(r => { r.btn.disabled = true; r.val.textContent = `−${fmt(r.bet)}`; settle(r.p, 'Rakete', r.bet, 0); });
    S.hist.unshift(crash); S.hist.length = Math.min(12, S.hist.length); hist(); act = [];
    setTimeout(() => { locks--; ui(); if (alive) { setup(); sub.textContent = 'Nächste Runde. Einsätze setzen.'; } }, 2200);
  }
  function frame(t) {
    const dt = Math.min(.05, Math.max(0, (t - last) / 1000)); last = t;
    g.fillStyle = '#120b28'; g.fillRect(0, 0, W, Ht);
    const m = phase === 'fly' ? multAt(performance.now()) : 1, e = phase === 'fly' ? (performance.now() - t0) / 1000 : 0;
    g.fillStyle = '#f5f1ff'; for (const [x, y, r] of stars) { g.globalAlpha = .25 + r * .3; g.fillRect(x * W, (y * Ht + e * 24 * r) % (Ht * .9), r * 1.5, r * 1.5); } g.globalAlpha = 1;
    const drop = Math.min(Ht * .2, e * 14), cw = W / city.length;
    city.forEach(([h, l], i) => { const top = Ht - h * Ht - 30 + drop; g.fillStyle = '#281d4d'; g.fillRect(i * cw, top, cw + 1, Ht); g.fillStyle = '#ffc24b'; g.globalAlpha = .55; if (l > .4) g.fillRect(i * cw + cw * .3, top + 10, 4, 5); if (l > .6) g.fillRect(i * cw + cw * .6, top + 22, 4, 5); g.globalAlpha = 1; });
    if (phase !== 'boom') {
      const k = 1 - Math.exp(-e / 4), gx = W * .16, gy = Ht - 62;
      px = gx + (W * .8 - gx) * k; py = gy - (gy - Ht * .5) * k ** 1.300;
      if (phase === 'fly') {
        g.strokeStyle = '#ffc24b'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 30; i++) { const q = k * i / 30; g.lineTo(gx + (W * .8 - gx) * q, gy - (gy - Ht * .5) * q ** 1.300); } g.stroke();
        for (let i = 0; i < 2; i++) sparks.push({ x: px, y: py, vx: -90 - Math.random() * 70, vy: 60 + Math.random() * 60, l: .7, k: 1.300, c: COLORS[i ? 0 : 5] });
      }
      const ang = phase === 'fly' ? 1.05 : .15; g.save(); g.translate(px, py); g.rotate(ang);
      g.fillStyle = '#b8acd9'; g.fillRect(-1.500, 14, 3, 34); g.fillStyle = '#ff5b86'; g.fillRect(-9, -20, 18, 38); g.fillStyle = '#f5f1ff'; g.fillRect(-9, -8, 18, 10);
      g.fillStyle = '#ffc24b'; g.beginPath(); g.moveTo(-13, -20); g.lineTo(0, -44); g.lineTo(13, -20); g.fill(); g.restore();
    }
    sparks = drawParts(g, sparks, dt);
    if (phase === 'fly') {
      if (m >= crash) bang(); else { M.textContent = mx(m); act.forEach(r => { if (!r.out) r.val.textContent = 'Raus mit ' + fmt(r.bet * m); }); }
    } else if (phase === 'idle' && M.className === 'mult') M.textContent = '1,00×';
    raf = requestAnimationFrame(frame);
  }
  const rs = () => { [g, W, Ht] = canvasFit(cv); }; addEventListener('resize', rs);
  setup(); hist(); raf = requestAnimationFrame(frame);
  return { refresh() { if (phase === 'idle') setup(); }, off() { alive = false; cancelAnimationFrame(raf); removeEventListener('resize', rs); removeEventListener('keydown', key); T.classList.remove('sky'); } };
} };

GAMES.minen = { name: 'Minen', mount(C, T) {
  let m = 3, run = null; const B = betBox(), grid = el('div', { className: 'mines' }); T.append(grid);
  const sel = el('select', { 'aria-label': 'Böller im Feld', onchange() { m = +sel.value; info(); } }, ...Array.from({ length: 24 }, (_, i) => el('option', { value: i + 1, selected: i === 2 }, i + 1)));
  const kv = el('div', { className: 'kv' }), btn = go('Feld aufbauen', act);
  C.append(B, field('Böller im Feld', sel), kv, btn, el('div', { className: 'note' }, 'Sterne sammeln, Böller meiden. Jeder Stern erhöht den Gewinn.'));
  const info = () => kv.replaceChildren('Nächster Stern', el('b', {}, run && run.k === 25 - run.m ? '–' : mx(mineMult(run ? run.m : m, run ? run.k + 1 : 1))));
  const tiles = Array.from({ length: 25 }, (_, i) => el('button', { disabled: true, 'aria-label': 'Feld ' + (i + 1), onclick: () => pick(i) })); grid.append(...tiles); info();
  function act() {
    if (run) return run.k ? end(true) : toast('Erst mindestens ein Feld aufdecken.');
    const p = cur(), bet = S.bet; if (!take(p, bet)) return; locks++;
    const a = Array.from({ length: 25 }, (_, i) => i); for (let i = 24; i; i--) { const j = ri(i + 1);[a[i], a[j]] = [a[j], a[i]]; }
    run = { p, bet, m, k: 0, bombs: new Set(a.slice(0, m)) }; B.lock(true); sel.disabled = true;
    tiles.forEach(t => { t.className = ''; t.innerHTML = ''; t.disabled = false; }); btn.textContent = 'Feld aufdecken'; btn.className = 'btn out big'; btn.disabled = true; info();
  }
  function pick(i) {
    if (!run) return; const t = tiles[i]; t.disabled = true;
    if (run.bombs.has(i)) { t.className = 'boom'; t.innerHTML = BOMB; boom(); return end(false); }
    run.k++; t.className = 'star'; t.innerHTML = STAR; tone(500 + run.k * 60); btn.disabled = false; btn.textContent = `${fmt(run.bet * mineMult(run.m, run.k))} auszahlen`; info();
    if (run.k === 25 - run.m) end(true);
  }
  function end(won) {
    const r = run; run = null; locks--;
    tiles.forEach((t, i) => { t.disabled = true; if (!t.className) { t.className = 'ghost'; t.innerHTML = r.bombs.has(i) ? BOMB : STAR; } });
    settle(r.p, 'Minen', r.bet, won ? r.bet * mineMult(r.m, r.k) : 0);
    B.lock(false); sel.disabled = false; btn.disabled = false; btn.className = 'btn go big'; btn.textContent = 'Feld aufbauen'; info();
  }
  return { off() {} };
} };

GAMES.plinko = { name: 'Plinko', mount(C, T) {
  let rows = 12, risk = 'mid', tab, balls = [], hit = {}, raf, last = 0; const cv = el('canvas', { className: 'plk' }); T.append(cv);
  let [g, W, H] = canvasFit(cv); const B = betBox();
  const upd = () => { tab = plinkoTable(rows, risk); hit = {}; }; upd();
  const rk = seg('Risiko', [['low', 'Niedrig'], ['mid', 'Mittel'], ['high', 'Hoch']], risk, v => { risk = v; upd(); }), rw = seg('Reihen', [[8, '8'], [12, '12'], [16, '16']], rows, v => { rows = v; upd(); });
  C.append(B, rk, rw, go('Kugel fallen lassen', () => {
    if (balls.length >= 25) return; const p = cur(), bet = S.bet; if (!take(p, bet)) return; locks++; rk.lock(true); rw.lock(true);
    const path = [0]; for (let i = 0; i < rows; i++) path.push(path[i] + (rnd() < .5 ? 0 : 1)); balls.push({ p, bet, path, t: 0, r: -1 });
  }), el('div', { className: 'note' }, 'Mehrere Kugeln gleichzeitig sind erlaubt.'));
  const col = i => { const d = Math.abs(i - rows / 2) / (rows / 2), a = [124, 88, 200], b = [255, 91, 134], c = [255, 194, 75], [x, y, k] = d < .5 ? [a, b, d * 2] : [b, c, d * 2 - 1]; return `rgb(${x.map((v, j) => Math.round(v + (y[j] - v) * k))})`; };
  function frame(t) {
    const dt = Math.min(.05, Math.max(0, (t - last) / 1000)); last = t; g.clearRect(0, 0, W, H);
    const dx = Math.min(W / (rows + 1.200), 46), top = 26, dy = (H - top - 64) / rows, X = (r, k) => W / 2 + (k - r / 2) * dx;
    g.fillStyle = '#b8acd9'; for (let r = 0; r < rows; r++) for (let k = -1; k <= r + 1; k++) { g.beginPath(); g.arc(X(r, k), top + r * dy + dy * .5, rows > 12 ? 3 : 4, 0, 7); g.fill(); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    tab.forEach((m, i) => { const x = X(rows, i), k = hit[i] || 0, y = H - 44 + k * 8; hit[i] = Math.max(0, k - dt * 4); g.fillStyle = col(i); g.beginPath(); g.roundRect(x - dx / 2 + 1.500, y, dx - 3, 32, 6); g.fill(); g.fillStyle = '#140c2c'; g.font = `800 ${dx < 26 ? 9 : dx < 34 ? 11 : 13}px Figtree`; g.fillText(String(m).replace('.', ','), x, y + 17); });
    for (const b of balls) {
      b.t += dt / .13; const r = Math.floor(b.t); if (r !== b.r) { b.r = r; if (r && r <= rows) tone(400 + r * 25, 0, .04, 'triangle', .04); }
      if (b.t >= rows) { const i = b.path[rows], m = tab[i]; hit[i] = 1; b.done = 1; locks--; settle(b.p, 'Plinko', b.bet, b.bet * m); continue; }
      const f = b.t - r, x = X(r, b.path[r]) + (X(r + 1, b.path[r + 1]) - X(r, b.path[r])) * f, y = top + (r + f) * dy - Math.sin(f * Math.PI) * dy * .18;
      g.fillStyle = b.p.color; g.beginPath(); g.arc(x, y, rows > 12 ? 7 : 9, 0, 7); g.fill();
    }
    if (balls.some(b => b.done)) { balls = balls.filter(b => !b.done); if (!balls.length) { rk.lock(false); rw.lock(false); ui(); } }
    raf = requestAnimationFrame(frame);
  }
  const rs = () => { [g, W, H] = canvasFit(cv); }; addEventListener('resize', rs); raf = requestAnimationFrame(frame);
  return { off() { cancelAnimationFrame(raf); removeEventListener('resize', rs); } };
} };

GAMES.wuerfel = { name: 'Würfel', mount(C, T) {
  let tgt = 50, over = true, busy = false; const B = betBox();
  const res = el('div', { className: 'pin' }), sl = el('input', { type: 'range', min: 2, max: 98, value: 50, 'aria-label': 'Grenze', oninput() { tgt = +sl.value; draw(); } });
  const tr = el('div', { className: 'track' }, sl, res), a = el('b'), b = el('b'), c = el('b');
  T.append(el('div', { className: 'dice' }, tr, el('div', { className: 'scale' }, ...[0, 25, 50, 75, 100].map(n => el('span', {}, n))), el('div', { className: 'trio' }, el('div', {}, 'Grenze', a), el('div', {}, 'Chance', b), el('div', {}, 'Auszahlung', c))));
  const ch = () => over ? 100 - tgt : tgt, sg = seg('Ich wette auf', [[true, 'Drüber'], [false, 'Drunter']], true, v => { over = v; draw(); });
  const draw = () => { a.textContent = (over ? 'über ' : 'unter ') + tgt; b.textContent = ch() + ' %'; c.textContent = mx(99 / ch()); const [l, r] = over ? ['#ff5b86', '#4be3ac'] : ['#4be3ac', '#ff5b86']; tr.style.background = `linear-gradient(90deg,${l} ${tgt}%,${r} ${tgt}%)`; };
  C.append(B, sg, go('Würfeln', async () => {
    if (busy) return; const p = cur(), bet = S.bet; if (!take(p, bet)) return; busy = true; locks++; sl.disabled = true; sg.lock(true);
    const v = ri(10000) / 100, won = over ? v >= tgt : v < tgt, m = 99 / ch();
    sound('tick'); res.textContent = fx2(v); res.className = 'pin ' + (won ? 'win' : 'lose'); res.style.opacity = 1; res.style.left = v + '%'; await wait(360);
    locks--; settle(p, 'Würfel', bet, won ? bet * m : 0); busy = false; sl.disabled = false; sg.lock(false);
  }), el('div', { className: 'note' }, 'Regler verschieben: weniger Chance, mehr Auszahlung.')); draw();
  return { off() {} };
} };

GAMES.roulette = { name: 'Roulette', mount(C, T) {
  const VAL = [1, 5, 25, 100, 500, 1000], table = T.parentElement, small = innerWidth <= 860;
  table.classList.add('rl'); T.classList.add('felt');
  let bets = {}, prev = null, busy = false, order = [], chip = VAL.includes(S.chip) ? S.chip : 25, w3 = null, alive = true, rot = 0;
  S.rh ??= [];
  const colOf = n => !n ? 'g' : RED.has(n) ? 'r' : 'b', sum = () => Object.values(bets).reduce((a, b) => a + b, 0);
  const wheel = el('div', { className: 'wheel3' }), call = el('div', { className: 'call', role: 'status' }), hist = el('div', { className: 'rhist' }), board = el('div', { className: 'rboard' }), cells = {};
  const short = v => v >= 1000 ? String(Math.floor(v / 100) / 10).replace('.', ',') + 'k' : v;
  const disc = v => el('span', { className: 'chip c' + [...VAL].reverse().find(x => x <= v) }, el('b', {}, short(v)));
  const cell = (k, t, cls, st = '') => {
    cells[k] = el('button', { className: cls, style: st, onclick() {
      if (busy) return; const p = cur(); if (!p) return openPlayers();
      if (sum() + chip > p.bal) return toast(`${p.name} hat nur ${eur(p.bal)}.`);
      bets[k] = (bets[k] || 0) + chip; order.push([k, chip]); clack(); clearHit(); chips();
    } }, el('em', {}, t)); board.append(cells[k]);
  };
  const clearHit = () => Object.values(cells).forEach(c => c.classList.remove('hit'));
  cell('n0', '0', 'z', 'grid-column:1');
  for (let r = 0; r < 3; r++) { for (let c = 0; c < 12; c++) { const n = c * 3 + 3 - r; cell('n' + n, n, 'n ' + colOf(n), `grid-column:${c + 2};grid-row:${r + 1}`); } cell('c' + (3 - r), '2 zu 1', 'col', `grid-column:14;grid-row:${r + 1}`); }
  ['1. Dutzend', '2. Dutzend', '3. Dutzend'].forEach((t, i) => cell('d' + (i + 1), t, 'wide', `grid-column:${2 + i * 4}/span 4;grid-row:4`));
  [['low', '1–18'], ['even', 'Gerade'], ['red', '', 'dia r'], ['black', '', 'dia b'], ['odd', 'Ungerade'], ['high', '19–36']].forEach(([k, t, c], i) => { cell(k, t, 'wide ' + (c || ''), `grid-column:${2 + i * 2}/span 2;grid-row:5`); if (!t) cells[k].setAttribute('aria-label', k === 'red' ? 'Rot' : 'Schwarz'); });
  if (small) { for (let n = 1; n < 37; n++) board.append(cells['n' + n]); ['c1', 'c2', 'c3', 'd1', 'd2', 'd3', 'low', 'even', 'red', 'high', 'odd', 'black'].forEach(k => { if (k[0] === 'c') cells[k].firstChild.textContent = `${k[1]}, ${+k[1] + 3}, ${+k[1] + 6} …`; board.append(cells[k]); }); }
  T.append(el('div', { className: 'wside' }, wheel, call), el('div', { className: 'bside' }, hist, board, el('div', { className: 'plaque' }, 'Europäisches Roulette, Spielgeld-Tisch')));

  const kv = el('div', { className: 'stake' }), tray = el('div', { className: 'tray', role: 'group', 'aria-label': 'Chip wählen' });
  const drawTray = () => tray.replaceChildren(...VAL.map(v => { const b = el('button', { onclick() { chip = S.chip = v; save(); drawTray(); sound('pop'); } }, disc(v)); b.setAttribute('aria-label', eur(v)); b.setAttribute('aria-pressed', v === chip); return b; }));
  const act = (t, f) => el('button', { className: 'btn quiet', onclick: () => busy || f() }, t);
  const undo = act('Zurück', () => { const o = order.pop(); if (!o) return; if (o[0] === '*') bets = o[1]; else { bets[o[0]] -= o[1]; if (!bets[o[0]]) delete bets[o[0]]; } chips(); });
  const clr = act('Abräumen', () => { bets = {}; order = []; chips(); });
  const rep = act('Wiederholen', () => { if (!prev) return toast('Noch kein Einsatz zum Wiederholen.'); if (Object.values(prev).reduce((a, b) => a + b, 0) > (cur()?.bal || 0)) return toast('Dafür reicht das Guthaben nicht.'); order.push(['*', bets]); bets = { ...prev }; clack(); clearHit(); chips(); });
  const dbl = act('Verdoppeln', () => { if (!sum()) return; if (sum() * 2 > (cur()?.bal || 0)) return toast('Dafür reicht das Guthaben nicht.'); order.push(['*', bets]); bets = Object.fromEntries(Object.entries(bets).map(([k, v]) => [k, v * 2])); clack(); chips(); });
  const btn = el('button', { className: 'btn go big', onclick: spin }, 'Kugel werfen');
  C.append(tray, el('div', { className: 'racts' }, undo, clr, dbl, rep), kv, btn);
  function chips() { for (const k in cells) { cells[k].querySelector('.chip')?.remove(); if (bets[k]) cells[k].append(disc(bets[k])); } kv.replaceChildren('Einsatz', el('b', {}, eur(sum()))); }
  const drawHist = () => hist.replaceChildren(...S.rh.slice(0, small ? 10 : 15).map(n => el('span', { className: colOf(n) }, n)));
  const say = (t, voice) => { call.textContent = t; if (voice && !S.mute) try { const u = new SpeechSynthesisUtterance(t); u.lang = 'de-DE'; u.rate = .95; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch {} };
  drawTray(); chips(); drawHist(); say('Bitte das Spiel zu machen');

  // Ersatz ohne 3D: gezeichneter Kessel
  function flat() {
    const cv = el('canvas', { width: 460, height: 460, className: 'flat' }), g = cv.getContext('2d'), s = 2 * Math.PI / 37; wheel.replaceChildren(cv);
    const draw = ball => {
      g.setTransform(1, 0, 0, 1, 230, 230); g.clearRect(-230, -230, 460, 460); g.beginPath(); g.arc(0, 0, 229, 0, 7); g.fillStyle = '#4a1c0c'; g.fill();
      WHEEL.forEach((n, i) => { const a = rot + i * s - Math.PI / 2; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 205, a - s / 2, a + s / 2); g.fillStyle = { g: '#0a7a3c', r: '#b0101c', b: '#0b0b0d' }[colOf(n)]; g.fill(); g.strokeStyle = '#d9b45c'; g.stroke(); g.save(); g.rotate(a); g.translate(188, 0); g.rotate(Math.PI / 2); g.fillStyle = '#fff'; g.font = '700 18px Georgia'; g.textAlign = 'center'; g.fillText(n, 0, 6); g.restore(); });
      g.beginPath(); g.arc(0, 0, 135, 0, 7); g.fillStyle = '#5a2410'; g.fill(); if (ball != null) { g.beginPath(); g.arc(Math.cos(ball) * 153, Math.sin(ball) * 153, 10, 0, 7); g.fillStyle = '#fff'; g.fill(); }
    }; draw();
    return { off() {}, spin: n => new Promise(ok => { const t0 = performance.now(), r0 = rot, e = r0 + 7 + WHEEL.indexOf(n) * s - Math.PI / 2; (function f() { const k = Math.min(1, (performance.now() - t0) / 5000), q = 1 - (1 - k) ** 3; rot = r0 + 7 * q; draw(e - 40 * Math.PI * (1 - q)); k < 1 ? requestAnimationFrame(f) : ok(); })(); }) };
  }
  import('./wheel3d.js?4').then(m => { if (alive) w3 = m.createWheel(wheel, WHEEL, RED); }).catch(() => { if (alive) w3 = flat(); }).finally(() => { window.__wheel = w3; });

  async function spin() {
    if (busy) return; const p = cur(), tot = sum(); if (!w3) return toast('Der Kessel wird noch aufgebaut.'); if (!tot) return toast('Erst Chips auf den Tisch legen.'); if (!take(p, tot)) return;
    busy = true; locks++; btn.disabled = true; clearHit(); T.classList.add('live'); say('Nichts geht mehr', true);
    if (small) wheel.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    const n = ri(37); rolling(5.6); await w3.spin(n, i => clack(1 - i * .15));
    const name = n ? `${n}, ${RED.has(n) ? 'Rot' : 'Schwarz'}, ${n % 2 ? 'Ungerade' : 'Gerade'}` : 'Null'; say(name, true); cells['n' + n].classList.add('hit');
    S.rh.unshift(n); S.rh.length = Math.min(20, S.rh.length); drawHist();
    const back = Object.entries(bets).reduce((a, [k, v]) => a + v * rouletteMult(k, n), 0);
    prev = { ...bets }; await wait(700); locks--; settle(p, 'Roulette', tot, back); if (back && back <= tot) toast(`${p.name} bekommt ${eur(back)} zurück.`);
    for (const k in bets) if (!rouletteMult(k, n)) delete bets[k]; chips(); await wait(1500);
    bets = {}; order = []; chips(); T.classList.remove('live'); busy = false; btn.disabled = false;
  }
  return { turn() { if (busy) return; bets = {}; order = []; prev = null; chips(); }, off() { alive = false; w3?.off(); try { speechSynthesis.cancel(); } catch {} table.classList.remove('rl'); T.classList.remove('felt', 'live'); } };
} };

GAMES.blackjack = { name: 'Blackjack', mount(C, T) {
  let r = null, bank = [], hand = [], hide = false, msg = ''; const B = betBox(), box = el('div', { style: 'display:grid;gap:12px' }), W = el('div', { className: 'bj' }); C.append(B, box, el('div', { className: 'note' }, 'Die Bank zieht bis 17. Blackjack zahlt 3 zu 2.')); T.append(W);
  const N = { 1: 'A', 11: 'B', 12: 'D', 13: 'K' }, card = () => { const c = { r: 1 + ri(13), s: ri(4) }; sound('tick'); return c; };
  const nodes = new WeakMap(), face = c => { if (!nodes.has(c)) nodes.set(c, el('div', { className: 'card' + (c.s % 2 ? ' red' : '') }, N[c.r] || c.r, el('span', {}, ['♠', '♥', '♣', '♦'][c.s] + '\uFE0E'))); return nodes.get(c); };
  const back = el('div', { className: 'card back', 'aria-label': 'verdeckte Karte' });
  const side = (t, h, hd) => { const w = el('div', { className: 'cards' }); h.forEach((c, i) => w.append(hd && i ? back : face(c))); return el('div', { className: 'hand' }, el('p', {}, t + ' ', el('b', {}, h.length ? bjVal(hd ? h.slice(0, 1) : h) : '')), w); };
  const draw = () => { W.querySelectorAll('.card').forEach(c => c.classList.add('old')); W.replaceChildren(side('Bank', bank, hide), el('div', { className: 'result ' + (msg[1] || ''), style: 'font-size:26px;min-height:30px' }, msg[0] || ''), side(r ? r.p.name : cur()?.name || '', hand)); };
  function btns() {
    B.lock(!!r);
    if (!r) return box.replaceChildren(go('Karten geben', deal));
    const b = (t, f, c = 'quiet') => el('button', { className: 'btn ' + c, disabled: r.wait, onclick: f }, t), k = [b('Karte', hit, 'go'), b('Stehen', stand, 'out')];
    if (hand.length === 2 && r.p.bal >= r.bet) k.push(b('Verdoppeln', dbl)); box.replaceChildren(el('div', { className: 'acts' }, ...k));
  }
  function deal() { const p = cur(), bet = S.bet; if (r || !take(p, bet)) return; locks++; r = { p, bet }; msg = ''; bank = [card(), card()]; hand = [card(), card()]; hide = true; draw(); btns(); if (bjVal(hand) === 21) finish(); else if (bjVal(bank) === 21 && bank[0].r === 1) finish(); }
  function hit() { if (r.wait) return; hand.push(card()); draw(); const v = bjVal(hand); if (v > 21) finish(); else if (v === 21) stand(); else btns(); }
  function dbl() { if (r.wait || !take(r.p, r.bet)) return; r.bet *= 2; hand.push(card()); draw(); bjVal(hand) > 21 ? finish() : stand(); }
  async function stand() { if (r.wait) return; r.wait = true; btns(); await wait(350); hide = false; draw(); while (bjVal(bank) < 17) { await wait(600); bank.push(card()); draw(); } await wait(300); finish(); }
  function finish() {
    hide = false; const h = bjVal(hand), b = bjVal(bank), hb = h === 21 && hand.length === 2, bb = b === 21 && bank.length === 2, q = r; let m;
    if (h > 21) [m, msg] = [0, ['Überkauft', 'lose']]; else if (hb && !bb) [m, msg] = [2.500, ['Blackjack!', 'win']]; else if (bb && !hb) [m, msg] = [0, ['Bank hat Blackjack', 'lose']];
    else if (b > 21) [m, msg] = [2, ['Bank überkauft', 'win']]; else if (h > b) [m, msg] = [2, ['Gewonnen', 'win']]; else if (h === b) [m, msg] = [1, ['Unentschieden', '']]; else [m, msg] = [0, ['Bank gewinnt', 'lose']];
    draw(); r = null; locks--; settle(q.p, 'Blackjack', q.bet, q.bet * m); btns();
  }
  draw(); btns(); return { turn() { bank = []; hand = []; msg = ''; draw(); }, off() {} };
} };

GAMES.slot = { name: 'Slot', mount(C, T) {
  let busy = false; const B = betBox(), rs = [4, 4, 4].map(i => el('div', { className: 'reel' }, el('span', {}, REEL[i][0]))), out = el('div', { className: 'result' });
  T.append(el('div', { className: 'reels' }, ...rs), out);
  C.append(B, go('Drehen', async () => {
    if (busy) return; const p = cur(), bet = S.bet; if (!take(p, bet)) return; busy = true; locks++; out.textContent = '';
    const r = [slotPick(), slotPick(), slotPick()]; rs.forEach(x => x.classList.add('spin')); const iv = setInterval(() => { rs.forEach(x => { if (x.classList.contains('spin')) x.firstChild.textContent = REEL[ri(5)][0]; }); sound('tick'); }, 90);
    for (let i = 0; i < 3; i++) { await wait(i === 2 && r[0] === r[1] ? 1200 : 480); rs[i].classList.remove('spin'); rs[i].firstChild.textContent = REEL[r[i]][0]; sound('pop'); }
    clearInterval(iv); const m = slotMult(r); locks--; settle(p, 'Slot', bet, bet * m); out.className = 'result ' + (m > 1 ? 'win' : m ? '' : 'lose'); out.style.fontSize = '30px'; out.textContent = m > 1 ? `+${fmt(bet * m - bet)}` : m ? 'Einsatz zurück' : 'Nichts'; busy = false;
  }), field('Drei gleiche', el('div', { className: 'pays' }, ...REEL.map(r => el('div', { className: 'kv' }, el('span', {}, r[0] + r[0] + r[0]), el('b', {}, r[2] + '×'))).reverse())), el('div', { className: 'note' }, 'Zwei gleiche: Einsatz zurück. Zwei 🎆 zahlen doppelt.'));
  return { off() {} };
} };

/* ---------- Navigation ---------- */
let game;
function show(id) {
  if (!GAMES[id]) id = 'rakete';
  if (game) game.off(); S.game = id; $('#ctrl').replaceChildren(); $('#stage').replaceChildren();
  game = GAMES[id].mount($('#ctrl'), $('#stage')); navs(); ui();
}
const navs = () => $('#nav').replaceChildren(...Object.entries(GAMES).map(([k, v]) => { const b = el('button', { onclick() { if (k !== S.game && !locked()) show(k); } }, v.name); b.setAttribute('aria-current', k === S.game); return b; }));
$('.logo').onclick = e => { e.preventDefault(); if (!locked()) show('rakete'); };
$('#rank').addEventListener('click', () => setTimeout(() => game?.refresh?.()));
clock(); show(S.game); if (!S.players.length) openPlayers();
