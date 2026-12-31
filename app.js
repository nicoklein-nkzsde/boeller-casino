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
const START = () => S.hr ? 100000 : 1000;
const COLORS = ['#ffc24b', '#ff7d9f', '#4be3ac', '#7cc4ff', '#c79bff', '#ff9d5c', '#d8ec62', '#f3b3e6'];

/* ---------- Zustand ---------- */
const KEY = 'boeller-casino';
const fresh = () => ({ players: [], cur: null, log: [], hist: [], bet: 50, mute: false, year: new Date().getFullYear(), game: 'lobby' });
let S = fresh();
try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); if (S.on) localStorage.setItem(slot4(S.on.id, S.hr), JSON.stringify(S)); } catch {} sync(); };
const cur = () => S.players.find(p => p.id === S.cur);
let locks = 0;
/* Troll-Modus: 5x schnell aufs Guthaben tippen. Beim Ausschalten kommt der alte Kontostand zurück. Duell, Live-Rakete und Kamelrennen bleiben fair. */
const luck = () => !!S.tr && S.tr.id === S.cur;
function toggleLuck() {
  const p = cur(); if (!p || locks) return;
  if (S.tr) { const q = S.players.find(x => x.id === S.tr.id); if (q) { q.bal = S.tr.bal; q.loan = S.tr.loan; } delete S.tr; } else streak = 0, S.tr = { id: p.id, bal: p.bal, loan: p.loan, n: 0 };
  ui();
}
const slot4 = (id, hr) => `${KEY}:${id}${hr ? ':hr' : ''}`;
const others = new Map(), online = () => !!S.on;
const locked = () => { if (locks > 0) toast('Erst die laufende Runde beenden.'); return locks > 0; };

function take(p, amt) {
  if (!p) { openPlayers(); return false; }
  if (!(amt >= 1)) { toast('Mindestens 1 € Einsatz.'); return false; }
  if (amt > p.bal) { toast(p.bal ? `${p.name} hat nur noch ${eur(p.bal)}.` : `${p.name} ist pleite. In der Rangliste gibt es Nachschub.`); return false; }
  p.bal -= amt; ui(); return true;
}
const logIt = (n, g, d, b, m) => { S.log.unshift({ n, g, d, b, m, t: Date.now() }); S.log.length = Math.min(S.log.length, 10); };
function settle(p, game, bet, back) {
  back = Math.round(back);
  p.bal += back; logIt(p.name, game, back - bet, bet, bet ? back / bet : 0); report(p.name, game, back - bet, bet ? back / bet : 0);
  if (back > bet) celebrate(p, game, back - bet, back / bet); else if (back < bet) sound('lose');
  ui();
}

/* ---------- Oberfläche ---------- */
let toastT;
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2400); }

function ui() {
  const hb = document.querySelector('.hbal'); if (hb) hb.textContent = eur(cur()?.bal || 0);
  document.body.classList.toggle('lk', luck()); document.body.classList.toggle('hr', !!S.hr); document.querySelectorAll('.hrb').forEach(b => b.textContent = S.hr ? 'Zum normalen Tisch' : 'Highroller mit 100.000 €');
  const p = cur();
  $('#bal').textContent = p ? eur(p.bal) : '0 €';
  $('#curName').textContent = p ? 'Spielgeld' : 'Kein Spieler';
  $('#turns').replaceChildren(...S.players.map(q => {
    const b = el('button', { onclick() { if (q.id === S.cur || !(game && game.free) && locked()) return; S.cur = q.id; ui(); game && game.turn && game.turn(); } },
      el('i', { style: `--c:${q.color}` }), q.name);
    b.setAttribute('aria-pressed', q.id === S.cur); return b;
  }));
  $('#turns').style.display = S.players.length > 1 && !['rakete', 'lobby'].includes(S.game) && !online() ? '' : 'none';
  const net = q => q.bal - q.loan;
  $('#rank').replaceChildren(...(online() ? [...S.players, ...others.values()] : [...S.players]).sort((a, b) => net(b) - net(a)).map(q => el('li', { className: 'rk' + (online() && !here(q) ? ' away' : '') },
    el('i', { style: `--c:${q.color}` }), el('span', {}, q.name + (online() && q.id === S.on.id ? ' (du)' : '')),
    online() && here(q) && GAMES[q.game] && q.id !== S.on.id ? el('small', {}, GAMES[q.game].name) : null,
    q.loan ? el('small', {}, `${eur(q.loan)} geliehen`) : null,
    q.bal < START() / 100 && !locks && S.players.includes(q) ? el('button', { className: 'btn quiet', onclick() { q.bal += START(); q.loan += START(); toast(`${q.name} leiht sich ${eur(START())}.`); ui(); } }, `${eur(START())} leihen`) : null,
    el('b', {}, eur(q.bal)))));
  $('#log').replaceChildren(...(S.log.length ? S.log.map(l => el('tr', {}, el('td', {}, l.g), el('td', {}, l.n), el('td', {}, l.b ? eur(l.b) : '–'), el('td', {}, l.m != null ? mx(l.m) : '–'), el('td', { className: l.d > 0 ? 'win' : '' }, (l.d > 0 ? '+' : '') + eur(l.d)))) : [el('tr', {}, el('td', { colSpan: 5, className: 'empty' }, 'Noch keine Runde gespielt.'))]));
  if (S.game === 'lobby') lobbyLive();
  $('#openPlayers').textContent = online() ? 'Einladen' : 'Spieler'; $('#react').hidden = !online();
  $('#mute').innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/>' + (S.mute ? '<path d="M17 9l5 6M22 9l-5 6"/>' : '<path d="M17 9a4 4 0 010 6M19.500 6.500a8 8 0 010 11"/>') + '</svg>';
  $('#mute').setAttribute('aria-label', S.mute ? 'Ton an' : 'Ton aus');
  save();
}
let taps = []; $('.wallet').addEventListener('click', () => { const t = Date.now(); taps = [...taps.filter(x => t - x < 3000), t]; if (taps.length >= 5) { taps = []; toggleLuck(); } });
$('#mute').onclick = () => { S.mute = !S.mute; ui(); };

/* Spieler */
function renderPlayers() {
  $('#plist').replaceChildren(...S.players.map(p => el('li', {}, el('i', { style: `--c:${p.color}` }), el('span', {}, p.name),
    el('button', { onclick() { S.players = S.players.filter(q => q !== p); if (S.cur === p.id) S.cur = S.players[0]?.id ?? null; renderPlayers(); ui(); } }, 'Entfernen'))));
  $('#closePlayers').disabled = !S.players.length;
}
function openPlayers() { if (locked()) return; if (online()) return openTable(); if (!S.players.length && S.mode !== 'lokal') return openLogin(); renderPlayers(); disarm(); if (!$('#players').open) $('#players').showModal(); $('#addName').focus(); }
$('#openPlayers').onclick = openPlayers;
function addPlayer() {
  const n = $('#addName').value.trim(); if (!n) return;
  if (S.players.length >= 8) return toast('Maximal 8 Spieler.');
  const used = S.players.map(p => p.color);
  const p = { id: Date.now() + '-' + ri(1e6), name: n, bal: START(), loan: 0, color: COLORS.find(c => !used.includes(c)) };
  S.players.push(p); S.cur ??= p.id; $('#addName').value = ''; renderPlayers(); ui();
}
$('#addName').oninput = () => { $('#closePlayers').disabled = !S.players.length && !$('#addName').value.trim(); };
$('#addForm').onsubmit = e => { e.preventDefault(); addPlayer(); $('#addName').focus(); };
$('#closePlayers').onclick = () => { addPlayer(); $('#players').close(); };
$('#players').addEventListener('cancel', e => { if (!S.players.length) e.preventDefault(); });
$('#players').addEventListener('close', () => { if (switching) return; if (!S.players.length) return openPlayers(); show(S.game); });
let armed = false;
const disarm = () => { armed = false; $('#reset').textContent = 'Abend zurücksetzen'; };
$('#reset').onclick = () => {
  if (!armed) { armed = true; $('#reset').textContent = 'Wirklich alles auf Anfang?'; return; }
  S.players.forEach(p => { p.bal = START(); p.loan = 0; }); S.log = []; S.hist = []; disarm(); ui(); toast('Alle starten wieder von vorn.');
};

/* Ton */
let ac, mix;
const out = () => { if (!mix) { mix = ac.createDynamicsCompressor(); mix.threshold.value = -16; mix.ratio.value = 12; mix.connect(ac.destination); } return mix; };
function tone(f, t = 0, d = .12, type = 'triangle', v = .12) {
  if (S.mute) return;
  try {
    ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime + t;
    o.type = type; o.frequency.setValueAtTime(f, n); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.001, n + d);
    o.connect(g).connect(out()); o.start(n); o.stop(n + d);
  } catch {}
}
function boom() {
  if (S.mute) return;
  try {
    ac ??= new (window.AudioContext || window.webkitAudioContext)();
    const len = ac.sampleRate * .7, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = .5;
    s.buffer = b; s.connect(f).connect(g).connect(out()); s.start();
  } catch {}
}
function noise(d, freq, q, vol, env) {
  if (S.mute) return;
  try {
    ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
    const len = Math.floor(ac.sampleRate * d), b = ac.createBuffer(1, len, ac.sampleRate), a = b.getChannelData(0); for (let i = 0; i < len; i++) a[i] = (Math.random() * 2 - 1) * env(i / len);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol; s.buffer = b; s.connect(f).connect(g).connect(out()); s.start(); return f;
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
    if (c.e) { g.font = `${c.r * 3}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(c.e, 0, 0); g.restore(); continue; }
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
const SLOTN = new Set(Object.values(SLOTS).map(x => x.name));
/* Volle Eskalation im Troll-Modus, wird mit jedem Gewinn in Folge schlimmer */
const HYPE = ['JACKPOT!', 'SCHON WIEDER?!', 'DAS GIBT’S NICHT!', 'VIER IN FOLGE!!', 'ER HÖRT NICHT AUF!', 'RUFT DEN CHEF!!', 'ABSOLUT KRANK!!!', 'DER AUTOMAT BRENNT!', 'EINER NOCH!!!', 'DAS CASINO IST PLEITE!'];
let streak = 0, hypeT;
function horn(t) { [0, .16, .32, .52].forEach((d, i) => [466, 470, 587, 932].forEach(f => tone(f, t + d, i === 3 ? .7 : .12, 'sawtooth', .09))); }
function hypeSound(n, sec) {
  horn(0); boom(); if (n > 4) horn(1.6); if (n > 7) horn(3.2);
  const b = .42; for (let i = 0; i * b < sec - .6; i++) { const t = .9 + i * b; tone(58, t, .24, 'sine', .55); tone(110, t, .07, 'square', .12); [0, .5].forEach(o => tone(6200, t + o * b, .03, 'square', .025)); const k = [220, 220, 262, 196][Math.floor(i / 2) % 4]; tone(k / 2, t + b / 2, .18, 'sawtooth', .13); [1, 1.26, 1.5, 2].forEach((q, j) => tone(k * 2 * q, t + j * b / 4, .1, 'square', .045)); }
  for (let i = 0; i < 40 + n * 12; i++) tone(2200 + Math.random() * 3200, Math.random() * sec, .12, 'sine', .04);
  noise(sec, 1500, .5, .3, x => Math.min(1, x * 8) * (1 - x) ** .6 * (.7 + .3 * Math.sin(x * 90)));
  for (let i = 0; i < 12; i++) tone(i % 2 ? 1175 : 830, .3 + i * .17, .17, 'square', .05);
}
function hype(p, plus) {
  const n = Math.min(10, ++streak), last = streak === 10, ms = last ? 13000 : 5200 + n * 250, box = $('#win'), amt = $('#winAmt'), t0 = performance.now(), sumUp = last && S.tr ? Math.max(plus, p.bal - S.tr.bal) : plus;
  hypeSound(n, ms / 1000); clearTimeout(winT); clearInterval(hypeT); cancelAnimationFrame(winRaf); const len = eur(sumUp).length + 1;
  $('#winTitle').textContent = HYPE[n - 1]; $('#winWho').textContent = last ? `${p.name}: 10 Gewinne in Folge` : streak > 1 ? `${p.name}: ${streak} Gewinne in Folge` : `${p.name} räumt ab`; amt.style.fontSize = len > 9 ? `min(150px, ${165 / len}vw)` : '';
  box.className = ''; void box.offsetWidth; box.className = 'on t3 hype' + (last ? ' final' : ''); document.body.classList.remove('quake'); void document.body.offsetWidth; if (!calm) document.body.classList.add('quake', 'party');
  const E = ['💸', '🤑', '🔥', '💰', '🎆', '👑', '🚨', '💎'], drop = q => { if (calm || coins.length > 700) return; for (let i = 0; i < q; i++) coins.push({ x: Math.random() * innerWidth, y: -40 - Math.random() * 300, vx: (Math.random() - .5) * 120, vy: 200 + Math.random() * 300, r: 9 + Math.random() * 9, a: 0, w: 2 + Math.random() * 4, e: E[ri(E.length)] }); };
  fireworks(ms); rain(160 + n * 25, 2500); fountain(70 + n * 12); drop(30 + n * 5); let k = 0;
  hypeT = setInterval(() => { drop(12 + n * 2); fountain(26 + n * 4); if (++k % 2) boom(); if (!calm) { document.body.classList.remove('quake'); void document.body.offsetWidth; document.body.classList.add('quake'); } }, 900);
  if (!S.mute) try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(HYPE[n - 1].toLowerCase().replace(/!+/g, '!') + (last ? ` ${p.name} hat alles gewonnen! Wahnsinn!` : ` ${p.name}!`)); u.lang = 'de-DE'; u.pitch = Math.min(2, 1.2 + n * .08); u.rate = 1.05 + n * .03; setTimeout(() => speechSynthesis.speak(u), 650); } catch {}
  const up = last ? 4500 : 2200; (function f() { const q = Math.min(1, (performance.now() - t0) / up); amt.textContent = '+' + eur(sumUp * (1 - (1 - q) ** 3)); if (q < 1) winRaf = requestAnimationFrame(f); })();
  winT = setTimeout(() => { clearInterval(hypeT); box.className = ''; document.body.classList.remove('quake', 'party'); }, ms);
}
function celebrate(p, game, plus, m) {
  if (luck() && m >= 2 && game !== 'Duell') return hype(p, plus); clearInterval(hypeT); document.body.classList.remove('party');
  let l = TIERS.length - 1; while (m < TIERS[l].min) l--;
  if (game === 'Plinko' && m < 1.5 || SLOTN.has(game) && m < 2) return sound('win');
  const T = TIERS[l], box = $('#win'), amt = $('#winAmt'), len = eur(plus).length + 1; amt.style.fontSize = len > 9 ? `min(110px, ${170 / len}vw)` : ''; const title = T.t[ri(T.t.length)], t0 = performance.now(), up = Math.min(T.ms * .55, 1900);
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
    S.year = y; S.players.forEach(p => p.bal += S.hr ? 10000 : 1000); ui(); fireworks(20000); toast(`Frohes neues Jahr! ${eur(S.hr ? 10000 : 1000)} für alle.`);
  }
  if (n.getMonth() === 0 && n.getDate() === 1) { $('#clockLabel').textContent = 'Frohes neues Jahr'; $('#hClock').textContent = $('#clock').textContent = y; $('#hTitle').textContent = 'Frohes neues Jahr'; return; }
  const s = Math.ceil((new Date(y + 1, 0, 1) - n) / 1000), d = Math.floor(s / 86400), pad = v => String(v).padStart(2, '0');
  $('#clockLabel').textContent = `Bis ${y + 1}`;
  $('#hClock').textContent = $('#clock').textContent = (d ? d + ' T ' : '') + [Math.floor(s % 86400 / 3600), Math.floor(s % 3600 / 60), s % 60].map(pad).join(':');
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
  const live = online(); let lk = null, queued = 0, paused = false, fl = [], stakeUI;
  const crew = el('ul', { className: 'crew' });
  const drawCrew = () => crew.replaceChildren(...fl.filter(f => f.k === lk).map(f => el('li', {}, el('span', {}, f.n), el('b', { className: f.m ? 'win' : f.dead ? 'lose' : '' }, f.m ? `raus bei ${mx(f.m)}` : f.dead ? 'verbrannt' : eur(f.bet)))));
  function joinLive() { const p = cur(), bet = S.bet; if (!take(p, bet)) { queued = 0; return ctl(); } locks++; act = [{ p, bet, out: 0, k: lk }]; fl.push({ k: lk, n: p.name, bet, me: 1 }); emit({ t: 'rb', k: lk, b: bet }); clack(); drawCrew(); ctl(); }
  function ctl() {
    const r = act[0]; if (stakeUI.lock) stakeUI.lock(!!r || !!queued);
    let b; if (r && phase === 'fly') { r.val = el('span', {}, ''); b = r.btn = el('button', { style: `--c:${r.p.color}`, onclick: () => out(r) }, el('span', {}, 'Raus!'), r.val); b = el('div', { className: 'cout bigout' }, b); }
    else if (r) b = el('button', { className: 'btn quiet big', disabled: true }, `${eur(r.bet)} an Bord`);
    else if (phase === 'idle' && !paused) b = go('Mitfliegen', joinLive);
    else b = el('button', { className: 'btn big ' + (queued ? 'quiet' : 'go'), onclick() { queued = queued ? 0 : 1; ctl(); } }, queued ? 'Nächste Runde dabei, abbrechen' : 'Nächste Runde mitfliegen');
    slot.replaceChildren(b);
  }
  const slot = el('div');
  function tick() {
    const R = liveRocket(now());
    if (R.k !== lk) { if (act.length) { locks--; const r = act[0]; act = []; settle(r.p, 'Rakete', r.bet, 0); } lk = R.k; paused = !!R.pause; crash = R.c; phase = 'idle'; M.className = 'mult'; fl = fl.filter(f => f.k === lk); if (queued && !R.pause && R.phase === 'idle') { queued = 0; joinLive(); } else ctl(); drawCrew(); }
    if (R.phase === 'idle') { const s = Math.ceil(R.left / 1000), t = R.pause ? 'Kurze Pause' : `Start in ${s} s`; if (sub.textContent !== t) { sub.textContent = t; if (s < 4) sound('tick'); } }
    if (R.phase === 'fly' && phase === 'idle') { phase = 'fly'; t0 = performance.now() - R.e; sub.textContent = ''; ctl(); }
    if (R.phase === 'boom' && phase !== 'boom') bang();
  }
  function setup() {
    if (live) { stakeUI ??= betBox(); return C.replaceChildren(stakeUI, slot, el('div', { className: 'note' }, 'Alle am Tisch fliegen in derselben Rakete. Vor dem Knall rausgehen.'), crew); }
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
    crash = crashPoint(); if (luck()) crash = Math.max(crash, 15 + rnd() * 35); t0 = performance.now(); phase = 'fly'; sub.textContent = ''; M.className = 'mult';
    C.replaceChildren(el('div', { className: 'note' }, inn.length > 1 ? 'Eigenen Knopf drücken, um rauszugehen.' : 'Drücken, um rauszugehen.'), el('div', { className: 'cout' }, ...inn.map((r, i) => {
      r.val = el('span', {}, ''); r.btn = el('button', { style: `--c:${r.p.color}`, onclick: () => out(r) }, el('span', {}, (inn.length > 1 ? `${i + 1}  ` : '') + r.p.name), r.val); return r.btn;
    })), inn.length > 1 ? el('div', { className: 'note' }, `Am Laptop gehen auch die Tasten 1 bis ${inn.length}.`) : null);
    act = inn;
  }
  let act = [];
  function out(r) {
    if (phase !== 'fly' || r.out) return; const m = multAt(performance.now()); if (m >= crash) return;
    r.out = m; if (live) { act = []; locks--; emit({ t: 'ro', k: lk, m }); const f = fl.find(x => x.me && x.k === lk); if (f) f.m = m; drawCrew(); }
    r.btn.disabled = true; r.btn.classList.add('ok'); r.val.textContent = `+${fmt(r.bet * m - r.bet)} bei ${mx(m)}`; settle(r.p, 'Rakete', r.bet, r.bet * m); if (live) ctl();
  }
  const key = e => { if (e.target.matches('input') || e.repeat) return; if (e.key === ' ' && act.length === 1 && phase === 'fly') { e.preventDefault(); out(act[0]); } else if (act[+e.key - 1]) out(act[+e.key - 1]); };
  addEventListener('keydown', key);
  function bang() {
    phase = 'boom'; M.textContent = mx(crash); M.className = 'mult lose'; sub.textContent = 'Geplatzt';
    burst(sparks, px, py, 130, 330); boom();
    if (live) { fl.forEach(f => { if (f.k === lk && !f.m) f.dead = 1; }); drawCrew(); if (act.length) locks--; }
    act.filter(r => !r.out).forEach(r => { if (r.btn) { r.btn.disabled = true; r.val.textContent = `−${fmt(r.bet)}`; } settle(r.p, 'Rakete', r.bet, 0); });
    S.hist.unshift(crash); S.hist.length = Math.min(12, S.hist.length); hist(); act = []; if (live) return ctl();
    setTimeout(() => { locks--; ui(); if (alive) { setup(); sub.textContent = 'Nächste Runde. Einsätze setzen.'; } }, 2200);
  }
  function frame(t) {
    const dt = Math.min(.05, Math.max(0, (t - last) / 1000)); last = t;
    if (live) tick();
    { const q = g.createLinearGradient(0, 0, 0, Ht); q.addColorStop(0, '#05070f'); q.addColorStop(.6, '#101b3c'); q.addColorStop(1, '#3a2348'); g.fillStyle = q; g.fillRect(0, 0, W, Ht); }
    const m = phase === 'fly' ? multAt(performance.now()) : 1, e = phase === 'fly' ? (performance.now() - t0) / 1000 : 0;
    g.fillStyle = '#f5f1ff'; for (const [x, y, r] of stars) { g.globalAlpha = .25 + r * .3; g.fillRect(x * W, (y * Ht + e * 24 * r) % (Ht * .9), r * 1.5, r * 1.5); } g.globalAlpha = 1;
    const drop = Math.min(Ht * .2, e * 14), cw = W / city.length;
    city.forEach(([h, l], i) => { const top = Ht - h * Ht - 30 + drop; g.fillStyle = i % 3 ? '#090c16' : '#0d1220'; g.fillRect(i * cw, top, cw + 1, Ht); g.fillStyle = '#ffc24b'; g.globalAlpha = .55; if (l > .4) g.fillRect(i * cw + cw * .3, top + 10, 4, 5); if (l > .6) g.fillRect(i * cw + cw * .6, top + 22, 4, 5); g.globalAlpha = 1; });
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
      if (m >= crash) bang(); else { M.textContent = mx(m); act.forEach(r => { if (!r.out && r.val) r.val.textContent = (live ? '' : 'Raus mit ') + eur(r.bet * m); }); }
    } else if (phase === 'idle' && M.className === 'mult') M.textContent = '1,00×';
    raf = requestAnimationFrame(frame);
  }
  const rs = () => { [g, W, Ht] = canvasFit(cv); }; addEventListener('resize', rs);
  setup(); hist(); raf = requestAnimationFrame(frame);
  return { refresh() { if (phase === 'idle' && !live) setup(); }, evt(e) { if (!live) return; if (e.t === 'rb' && Number.isInteger(e.b)) { fl.push({ k: e.k, n: e.n, bet: e.b }); drawCrew(); } if (e.t === 'ro' && Number.isFinite(e.m)) { const f = fl.find(x => x.n === e.n && x.k === e.k && !x.me); if (f) { f.m = e.m; f.dead = 0; } drawCrew(); } }, off() { alive = false; cancelAnimationFrame(raf); removeEventListener('resize', rs); removeEventListener('keydown', key); T.classList.remove('sky'); } };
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
    if (luck() && run.bombs.has(i)) { const fr = tiles.map((_, j) => j).filter(j => j !== i && !run.bombs.has(j) && !tiles[j].className); if (fr.length) { run.bombs.delete(i); run.bombs.add(fr[ri(fr.length)]); } }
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
    let path; const min = Math.max(1.05, Math.max(...tab) * .05); do { path = [0]; for (let i = 0; i < rows; i++) path.push(path[i] + (rnd() < .5 ? 0 : 1)); } while (luck() && tab[path[rows]] < min); balls.push({ p, bet, path, t: 0, r: -1 });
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
    let v = ri(10000) / 100; while (luck() && !(over ? v >= tgt : v < tgt)) v = ri(10000) / 100; const won = over ? v >= tgt : v < tgt, m = 99 / ch();
    sound('tick'); res.textContent = fx2(v); res.className = 'pin ' + (won ? 'win' : 'lose'); res.style.opacity = 1; res.style.left = v + '%'; await wait(360);
    locks--; settle(p, 'Würfel', bet, won ? bet * m : 0); busy = false; sl.disabled = false; sg.lock(false);
  }), el('div', { className: 'note' }, 'Regler verschieben: weniger Chance, mehr Auszahlung.')); draw();
  return { off() {} };
} };

GAMES.roulette = { name: 'Roulette', mount(C, T) {
  const HX = S.hr ? 100 : 1, VAL = [1, 5, 25, 100, 500, 1000].map(v => v * HX), table = T.parentElement, small = innerWidth <= 860;
  table.classList.add('rl'); T.classList.add('felt');
  let bets = {}, prev = null, busy = false, order = [], chip = VAL.includes(S.chip) ? S.chip : 25 * HX, w3 = null, alive = true, rot = 0;
  S.rh ??= [];
  const colOf = n => !n ? 'g' : RED.has(n) ? 'r' : 'b', sum = () => Object.values(bets).reduce((a, b) => a + b, 0);
  const wheel = el('div', { className: 'wheel3' }), call = el('div', { className: 'call', role: 'status' }), hist = el('div', { className: 'rhist' }), board = el('div', { className: 'rboard' }), cells = {};
  const short = v => v >= 1000 ? String(Math.floor(v / 100) / 10).replace('.', ',') + 'k' : v;
  const disc = v => el('span', { className: 'chip c' + [...VAL].reverse().find(x => x <= v) / HX }, el('b', {}, short(v)));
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
    let n = ri(37); if (luck()) { const w = k => Object.entries(bets).reduce((a, [b, v]) => a + v * rouletteMult(b, k), 0), top = Math.max(...WHEEL.map(w)), ok = WHEEL.filter(k => w(k) === top); n = ok[ri(ok.length)]; } rolling(5.6); await w3.spin(n, i => clack(1 - i * .15));
    const name = n ? `${n}, ${RED.has(n) ? 'Rot' : 'Schwarz'}, ${n % 2 ? 'Ungerade' : 'Gerade'}` : 'Null'; say(name, true); cells['n' + n].classList.add('hit');
    S.rh.unshift(n); S.rh.length = Math.min(20, S.rh.length); drawHist();
    const back = Object.entries(bets).reduce((a, [k, v]) => a + v * rouletteMult(k, n), 0);
    prev = { ...bets }; await wait(700); locks--; settle(p, 'Roulette', tot, back); if (back && back <= tot) toast(`${p.name} bekommt ${eur(back)} zurück.`);
    for (const k in bets) if (!rouletteMult(k, n)) delete bets[k]; chips(); await wait(1500);
    bets = {}; order = []; chips(); T.classList.remove('live'); busy = false; btn.disabled = false;
  }
  return { turn() { if (busy) return; bets = {}; order = []; prev = null; chips(); }, off() { alive = false; w3?.off(); try { speechSynthesis.cancel(); } catch {} table.classList.remove('rl'); T.classList.remove('felt', 'live'); } };
} };

const cardEl = (r, s, x = '') => { const q = ['♠', '♥', '♣', '♦'][s] + '\uFE0E', ix = c => el('i', { className: c }, r, el('u', {}, q)); return el('div', { className: 'card' + (s % 2 ? ' red' : '') + x }, ix('a'), el('span', {}, q), ix('z')); };
GAMES.blackjack = { name: 'Blackjack', mount(C, T) {
  let r = null, bank = [], hand = [], hide = false, msg = ''; const B = betBox(), box = el('div', { style: 'display:grid;gap:12px' }), W = el('div', { className: 'bj' }); C.append(B, box, el('div', { className: 'note' }, 'Die Bank zieht bis 17. Blackjack zahlt 3 zu 2.')); T.append(W);
  const N = { 1: 'A', 11: 'B', 12: 'D', 13: 'K' }, card = () => { const c = { r: 1 + ri(13), s: ri(4) }; sound('tick'); return c; };
  const nodes = new WeakMap(), face = c => { if (!nodes.has(c)) nodes.set(c, cardEl(N[c.r] || c.r, c.s)); return nodes.get(c); };
  const back = el('div', { className: 'card back', 'aria-label': 'verdeckte Karte' });
  const side = (t, h, hd) => { const w = el('div', { className: 'cards' }); h.forEach((c, i) => w.append(hd && i ? back : face(c))); return el('div', { className: 'hand' }, el('p', {}, t + ' ', el('b', {}, h.length ? bjVal(hd ? h.slice(0, 1) : h) : '')), w); };
  const draw = () => { W.querySelectorAll('.card').forEach(c => c.classList.add('old')); W.replaceChildren(el('div', { className: 'arc', innerHTML: '<svg viewBox="0 0 700 120"><path id="arcp" d="M40 12Q350 128 660 12" fill="none"/><text><textPath href="#arcp" startOffset="50%" text-anchor="middle">Blackjack zahlt 3 zu 2</textPath></text></svg>' }), side('Bank', bank, hide), el('div', { className: 'result ' + (msg[1] || ''), style: 'font-size:26px;min-height:30px' }, msg[0] || ''), side(r ? r.p.name : cur()?.name || '', hand)); };
  function btns() {
    B.lock(!!r);
    if (!r) return box.replaceChildren(go('Karten geben', deal));
    const b = (t, f, c = 'quiet') => el('button', { className: 'btn ' + c, disabled: r.wait, onclick: f }, t), k = [b('Karte', hit, 'go'), b('Stehen', stand, 'out')];
    if (hand.length === 2 && r.p.bal >= r.bet) k.push(b('Verdoppeln', dbl)); box.replaceChildren(el('div', { className: 'acts' }, ...k));
  }
  function deal() { const p = cur(), bet = S.bet; if (r || !take(p, bet)) return; locks++; r = { p, bet }; msg = ''; bank = [card(), card()]; hand = [card(), card()]; if (luck()) { hand[0].r = 1; hand[1].r = 10 + ri(4); while (bjVal(bank) === 21) bank[1] = card(); } hide = true; draw(); btns(); if (bjVal(hand) === 21) finish(); else if (bjVal(bank) === 21 && bank[0].r === 1) finish(); }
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
  let busy = false; const B = betBox(), sym = i => el('span', {}, REEL[i][0]), strips = [0, 1, 2].map(() => el('div', { className: 'strip' }, sym(ri(5)), sym(4), sym(ri(5)))), wins = strips.map(s => el('div', { className: 'reel' }, s));
  const disp = el('div', { className: 'disp', role: 'status' }, 'Viel Glück'), lamps = el('div', { className: 'lamps' }, ...Array.from({ length: 15 }, () => el('i'))), cab = el('div', { className: 'cab' }, lamps, el('div', { className: 'reels' }, ...wins, el('div', { className: 'line' })), disp);
  T.append(cab, el('div', { className: 'pays' }, ...REEL.map(r => el('div', {}, el('span', {}, r[0] + r[0] + r[0]), el('b', {}, r[2] + '×'))).reverse()));
  C.append(B, go('Drehen', async () => {
    if (busy) return; const p = cur(), bet = S.bet; if (!take(p, bet)) return; busy = true; locks++; disp.textContent = 'Dreht'; cab.className = 'cab spin';
    const r = [slotPick(), slotPick(), slotPick()]; if (luck()) r.fill(S.tr.n++ < 10 ? 4 : 1 + ri(4)); const near = r[0] === r[1];
    await Promise.all(strips.map(async (s, i) => {
      const n = 22 + i * 10 + (i === 2 && near ? 22 : 0), old = [...s.children].slice(0, 3), D = calm ? 200 : 900 + i * 480 + (i === 2 && near ? 1300 : 0);
      s.replaceChildren(sym(slotPick()), sym(r[i]), sym(slotPick()), ...Array.from({ length: n }, () => sym(slotPick())), ...old); const h = s.firstChild.offsetHeight;
      const a = s.animate([{ transform: `translateY(${-(n + 3) * h}px)` }, { transform: `translateY(${h * .22}px)`, offset: .93 }, { transform: 'none' }], { duration: D, easing: 'cubic-bezier(.25,.5,.35,1)' });
      const iv = setInterval(() => sound('tick'), 95); if (i === 2 && near) wins[2].classList.add('near'); await a.finished.catch(() => {}); clearInterval(iv); wins[i].classList.remove('near'); while (s.children.length > 3) s.lastChild.remove(); clack(); tone(180, 0, .1, 'square', .08);
    }));
    const m = slotMult(r); cab.className = 'cab' + (m > 1 ? ' won' : ''); locks--; busy = false; settle(p, 'Slot', bet, bet * m); disp.textContent = m > 1 ? `Gewinn ${eur(bet * m)}` : m ? 'Einsatz zurück' : 'Kein Gewinn';
  }), el('div', { className: 'note' }, 'Es zählt die mittlere Reihe. Zwei gleiche: Einsatz zurück. Zwei 🎆 zahlen doppelt.'));
  return { off() {} };
} };

/* ---------- 5-Walzen-Slots mit Freispielen ---------- */
function slot5(id) { const c = SLOTS[id]; return { name: c.name, mount(C, T) {
  let busy = false, auto = 0, alive = true, ivs = new Set(); const B = betBox();
  const sy = i => { const [t, , , k] = c.syms[i]; return el('span', { className: 'sy ' + (k === 'l' ? 'lt lt' + i : '') }, el('b', {}, t)); };
  const strips = slotGrid(c, rnd).map(col => el('div', { className: 'strip' }, ...col.map(sy))), wins = strips.map(s => el('div', { className: 'reel' }, s));
  const box = el('div', { className: 'reels5' }, ...wins), ban = el('div', { className: 'ban' }), info = el('div', { className: 'msg', role: 'status' }, 'Viel Glück'), sum = el('b', {}, eur(0)), stake = el('b', {}, eur(S.bet)), hud = el('div', { className: 'hud' }, el('div', {}, 'Guthaben', el('b', { className: 'hbal' }, eur(cur()?.bal || 0))), el('div', {}, 'Einsatz', stake), el('div', {}, 'Gewinn', sum));
  const LC = ['#ffd35c', '#ff5b6e', '#5fb0ff', '#63e28d', '#d08bff', '#ff9d4d', '#4fe3e8', '#ff7ac0', '#c5ee5a', '#ffffff'], svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 500 300'); svg.setAttribute('preserveAspectRatio', 'none');
  const marks = side => el('div', { className: 'marks' }, ...LINES.map((L, i) => [L[side ? 4 : 0], i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, i]) => { const m = el('i', { style: `--c:${LC[i]}` }, i + 1); m.dataset.l = i; return m; }));
  const drawLines = ls => { svg.innerHTML = ls.map(i => `<polyline points="0,${LINES[i][0] * 100 + 50} ${LINES[i].map((y, x) => `${x * 100 + 50},${y * 100 + 50}`).join(' ')} 500,${LINES[i][4] * 100 + 50}" style="stroke:${LC[i]}"/>`).join(''); frame.querySelectorAll('.marks i').forEach(m => m.classList.toggle('lit', ls.includes(+m.dataset.l))); };
  let choose = null;
  box.append(svg); const frame = el('div', { className: 'm5' }, el('div', { className: 'sign' }, c.name), el('div', { className: 'deck' }, marks(0), box, marks(1)), info, hud, ban); T.append(frame);
  const table = el('div', { className: 'ptab' }); const spinB = go('Drehen', () => choose ? choose('take') : auto ? stop() : spin()), autoB = el('button', { className: 'btn quiet', onclick() { if (choose) return choose('risk'); if (auto) return stop(); if (busy) return; auto = 20; lab(); if (!busy) spin(); } }, 'Autospiel');
  const stop = () => { auto = 0; lab(); }, lab = () => { autoB.textContent = auto ? `Stopp (noch ${auto})` : 'Autospiel, 20 Runden'; B.lock(busy || !!auto); spinB.disabled = busy; };
  function pay() { table.replaceChildren(...c.syms.map((x, i) => [x, i]).filter(([x]) => x[2]).reverse().map(([x, i]) => el('div', {}, sy(i), el('p', {}, ...[4, 3, 2].map(n => x[2][n - 1 + 0] ? el('span', {}, `${n + 1}× `, el('b', {}, eur(x[2][n - 1 + 0] * c.scale * S.bet / 10))) : ''))))); }
  B.input.addEventListener('betchange', () => { pay(); stake.textContent = eur(S.bet); }); C.append(B, spinB, autoB, table, el('div', { className: 'note' }, c.rule + ' Gewinne zählen von links auf 10 Linien.')); pay(); lab();
  const cell = k => strips[Math.floor(k / 3)].children[k % 3];
  async function roll(st, fast) {
    frame.classList.remove('hot'); drawLines([]); let seenS = 0;
    const near = st.g.map(col => { const n = seenS >= 2; if (col.some(i => isS(c, i))) seenS++; return n && !fast; }); let extra = 0;
    await Promise.all(strips.map(async (s, i) => {
      if (near[i]) extra++; const n = 14 + i * 5 + extra * 12, old = [...s.children].slice(0, 3), D = calm ? 150 : (fast ? 520 : 700) + i * 190 + extra * 900;
      s.replaceChildren(...st.g[i].map(sy), ...Array.from({ length: n }, () => sy(ri(c.syms.length))), ...old); const h = s.firstChild.offsetHeight;
      if (st.stick) st.stick.filter(k => Math.floor(k / 3) === i).forEach(k => s.children[k % 3].classList.add('held'));
      const a = s.animate([{ transform: `translateY(${-(n) * h}px)` }, { transform: `translateY(${h * .16}px)`, offset: .92 }, { transform: 'none' }], { duration: D, easing: 'cubic-bezier(.25,.5,.35,1)' });
      const g0 = near[i] ? setTimeout(() => { wins[i].classList.add('near'); if (alive) for (let q = 0; q < 8; q++) tone(400 + q * 70, q * .1, .1, 'sawtooth', .04); }, Math.max(0, D - 950)) : 0;
      await a.finished.catch(() => {}); clearTimeout(g0); wins[i].classList.remove('near'); while (s.children.length > 3) s.lastChild.remove(); clack(.8);
      if (st.g[i].some(x => isS(c, x))) { tone(660 + i * 90, 0, .3, 'triangle', .14); st.g[i].forEach((x, y) => isS(c, x) && s.children[y].classList.add('sct')); }
    }));
  }
  async function hot(cells, ls = []) { frame.classList.add('hot'); drawLines(ls); cells.forEach(k => cell(k)?.classList.add('on')); [523, 659, 784].forEach((f, i) => tone(f, i * .06)); await wait(calm ? 300 : 850); }
  async function banner(t, sub, node, ms = 2600) { ban.replaceChildren(el('strong', {}, t), node || '', el('span', {}, sub)); ban.classList.add('on'); fanfare(2); rain(120, 1800); fireworks(0); await wait(ms); ban.classList.remove('on'); }
  const ask = () => new Promise(r => choose = v => { choose = null; r(v); });
  async function risk(v) {
    for (let n = 0; n < 6; n++) {
      spinB.disabled = false; spinB.textContent = `Nehmen ${eur(v)}`; autoB.textContent = n ? 'Oben Rot oder Schwarz tippen' : 'Risiko: verdoppeln'; autoB.disabled = !!n; let a;
      if (!n) { a = await ask(); if (a !== 'risk') break; }
      if (n === 5) break;
      const cardBox = el('div', {}, el('div', { className: 'card back' })), pick = (t, k, cl) => el('button', { className: 'btn big ' + cl, onclick: () => choose?.(k) }, t); autoB.disabled = true; autoB.textContent = 'Oben Rot oder Schwarz tippen';
      ban.replaceChildren(el('strong', { className: 'rk1' }, `${eur(v)} auf ${eur(v * 2)}`), cardBox, el('div', { className: 'rb' }, pick('Rot', 1, 'rr'), pick('Schwarz', 0, 'ss'))); ban.classList.add('on'); a = await ask(); if (a === 'take') break; if (a === 'risk') { n--; continue; }
      spinB.disabled = true; const s = luck() ? ri(2) * 2 + a : ri(4), r = 1 + ri(13); for (let i = 0; i < 7; i++) { tone(300 + i * 70, 0, .07, 'square', .05); await wait(110); }
      cardBox.replaceChildren(cardEl({ 1: 'A', 11: 'B', 12: 'D', 13: 'K' }[r] || r, s)); if (s % 2 !== a) { v = 0; sum.textContent = eur(0); sound('lose'); info.textContent = 'Risiko verloren'; await wait(1200); break; }
      v *= 2; sum.textContent = eur(v); fanfare(1); rain(40, 900); info.textContent = `Verdoppelt auf ${eur(v)}`; await wait(1000);
    }
    ban.classList.remove('on'); spinB.textContent = 'Drehen'; autoB.disabled = false; return v;
  }
  async function spin() {
    if (busy) return; const p = cur(), bet = S.bet; if (!take(p, bet)) return stop(); busy = true; locks++; if (auto) auto--; lab(); sum.textContent = eur(0); info.textContent = auto ? `Autospiel, noch ${auto}` : 'Viel Glück';
    let R = slotPlay(c, rnd); if (luck()) for (let i = 0; i < 4000 && R.mult < 8; i++) R = slotPlay(c, rnd); const iv = setInterval(() => alive && sound('tick'), 85); await roll(R.steps[0]); clearInterval(iv); let tot = R.steps[0].win * bet / 10; sum.textContent = eur(tot);
    if (R.steps[0].cells.length) await hot(R.steps[0].cells, R.steps[0].lines);
    const bo = R.steps[0].bonus;
    if (bo) {
      T.classList.add('bonus'); await banner(`${bo.n} Freispiele`, bo.sp != null ? 'Dieses Symbol wächst' : c.mode === 'sticky' ? 'Kraken bleiben kleben' : 'Jeder Gewinn erhöht den Multiplikator', bo.sp != null ? sy(bo.sp) : null);
      for (const st of R.steps.slice(1)) {
        info.textContent = `Freispiel ${st.free} von ${st.all}` + (st.x ? `, Multi ${st.x}×` : ''); await roll(st, true);
        if (st.cells.length) await hot(st.cells, st.lines);
        if (st.exp) { frame.classList.remove('hot'); for (const q of st.exp.reels) { strips[q].replaceChildren(sy(bo.sp), sy(bo.sp), sy(bo.sp)); [...strips[q].children].forEach(x => x.classList.add('on', 'grow')); tone(330 + q * 110, 0, .3, 'sawtooth', .07); await wait(220); } frame.classList.add('hot'); await wait(900); }
        tot = Math.min(5000 * bet, st.sum * bet / 10); sum.textContent = eur(tot); if (st.more) await banner(`+${st.more} Freispiele`, 'Weiter geht’s', null, 1700); await wait(180);
      }
      await wait(500); T.classList.remove('bonus');
    }
    let back = Math.round(R.mult * bet); if (back && !auto && alive) { info.textContent = 'Nehmen oder Risiko?'; back = await risk(back); } locks--; settle(p, c.name, bet, back); const m = back / bet; info.textContent = m ? `${mx(m)} Einsatz` : R.mult ? 'Risiko verloren' : 'Kein Gewinn'; await wait(auto ? m >= 2 ? (TIERS.findLast ? TIERS.findLast(t => m >= t.min).ms : 2500) : 350 : 0); busy = false; if (!alive) return; lab(); if (auto) spin(); else lab();
  }
  return { turn: stop, off() { alive = false; auto = 0; T.classList.remove('bonus'); } };
} }; }
for (const k in SLOTS) GAMES[k] = slot5(k);

/* ---------- Gemeinsame Uhr und Zufall: alle Handys rechnen dieselbe Runde aus ---------- */
let clockOff = 0;
const now = () => Date.now() + clockOff;
fetch('index.html', { method: 'HEAD', cache: 'no-store' }).then(r => { const d = Date.parse(r.headers.get('date')); if (d) { const o = d + 500 - Date.now(); if (Math.abs(o) > 2500) clockOff = o; } }).catch(() => {});
function seeded(txt) {
  let h = 1779033703 ^ txt.length; for (let i = 0; i < txt.length; i++) { h = Math.imul(h ^ txt.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
  let a = h >>> 0; const f = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  for (let i = 0; i < 5; i++) f(); return f;
}
const roomKey = () => (S.on ? S.on.room : 'lokal') + (S.hr ? '|HR' : '');
const HOUR = 3600e3, WAITMS = 9000, REST = 3500; let lrc = null;
function liveRocket(t) {
  const h = Math.floor(t / HOUR) * HOUR, id = roomKey() + h;
  if (!lrc || lrc.id !== id || t < lrc.s) lrc = { id, s: h, k: 0, c: 0 };
  for (;;) {
    if (!lrc.c) { const u = seeded(`${id}|rakete|${lrc.k}`)(); lrc.c = Math.max(1, Math.min(60, Math.floor(99 / (1 - u)) / 100)); lrc.d = Math.log(lrc.c) / .15 * 1000; }
    const end = lrc.s + WAITMS + lrc.d + REST;
    if (end > h + HOUR) return { k: id + 'p', phase: 'idle', c: 1, left: h + HOUR - t + WAITMS, pause: true };
    if (t < end) { const e = t - lrc.s - WAITMS; return { k: `${id}|${lrc.k}`, c: lrc.c, phase: e < 0 ? 'idle' : e < lrc.d ? 'fly' : 'boom', e, left: -e }; }
    lrc = { id, s: end, k: lrc.k + 1, c: 0 };
  }
}

/* ---------- Tisch: Login und Live-Verbindung ---------- */
let net = null, netLib = null, sid = Math.random().toString(36).slice(2), switching = false, lastSent = '', putT, wantRemote = null;
const here = q => q.id === S.on?.id || Date.now() - (q.at || 0) < 50000;
const lib = () => netLib ??= import('./net.js?7');
function sync(force) {
  if (!net || !S.on || !S.players[0]) return; const p = S.players[0], j = JSON.stringify([p.bal, p.loan, S.game]);
  if (j === lastSent && !force) return; if (j !== lastSent) { S.on.v = (S.on.v || 0) + 1; lastSent = j; try { localStorage.setItem(KEY, JSON.stringify(S)); localStorage.setItem(slot4(S.on.id, S.hr), JSON.stringify(S)); } catch {} }
  clearTimeout(putT); putT = setTimeout(() => net && S.on && net.put(S.on.id, { id: p.id, name: p.name, color: p.color, bal: p.bal, loan: p.loan, game: S.game, v: S.on.v, year: S.year, sid, t: now() }), 350);
}
setInterval(() => { if (net && S.on && !document.hidden) sync(true); if (S.on) ui(); }, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && net) { net.wake(); sync(true); } });
function onState(id, o) {
  if (!o || typeof o.name !== 'string' || !Number.isFinite(o.bal) || !Number.isFinite(o.loan)) return;
  o = { ...o, id, name: o.name.slice(0, 14), color: COLORS.includes(o.color) ? o.color : COLORS[0], at: Math.min(Date.now(), Date.now() - (now() - o.t)) };
  if (wantRemote && id === wantRemote.id) return wantRemote.got(o);
  if (S.on && id === S.on.id) { if (o.sid !== sid && o.v > (S.on.v || 0) && !locks) { const p = S.players[0]; p.bal = o.bal; p.loan = o.loan; S.on.v = o.v; lastSent = JSON.stringify([p.bal, p.loan, S.game]); ui(); } return; }
  others.set(id, o); if (S.on) ui();
}
let repT, repBuf = null;
function report(n, g, d, m) {
  if (!net || !S.on || !d) return; if (!repBuf || Math.abs(d) > Math.abs(repBuf.d)) repBuf = { t: 'r', n, g, d, m, b: m ? Math.round(d / (m - 1)) || 0 : -d };
  repT ??= setTimeout(() => { net?.send({ ...repBuf, from: S.on?.id }); repBuf = null; repT = null; }, 700);
}
const emit = o => net && S.on && net.send({ ...o, from: S.on.id, n: S.players[0].name });
function onEvent(e) {
  if (!S.on || e.from === S.on.id || typeof e.n !== 'string') return; e.n = e.n.slice(0, 14);
  if (e.t === 'r' && Number.isFinite(e.d)) { logIt(e.n, String(e.g).slice(0, 14), e.d, Number.isFinite(e.b) ? e.b : null, Number.isFinite(e.m) ? e.m : null); if (e.d > 0 && e.m >= 3) { toast(`${e.n} holt ${eur(e.d)} bei ${String(e.g).slice(0, 14)}!`); if (e.m >= 15) fireworks(1500); } ui(); }
  if (e.t === 'emo') floatEmo(e.e, e.n);
  duel.event(e); game?.evt?.(e);
}
const EMO = ['🔥', '😂', '😭', '🤑', '🎆'];
function floatEmo(x, n) { if (!EMO.includes(x)) return; const d = el('div', { className: 'emo', style: `left:${8 + Math.random() * 80}vw` }, x, el('b', {}, n)); document.body.append(d); sound('pop'); setTimeout(() => d.remove(), 3000); }
let emoAt = 0;
$('#react').append(...EMO.map(x => { const b = el('button', { onclick() { if (Date.now() - emoAt < 350) return; emoAt = Date.now(); floatEmo(x, S.players[0].name); emit({ t: 'emo', e: x }); } }, x); b.setAttribute('aria-label', 'Reaktion ' + x); return b; }));
const setNet = up => { $('#net').hidden = !S.on || up; };
const cleanRoom = v => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
const hashRoom = () => cleanRoom((location.hash.match(/tisch=([\w-]+)/i) || [])[1] || '');
const newRoom = () => Array.from({ length: 10 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[ri(32)]).join('');
function openLogin(room) {
  room ||= hashRoom() || S.last?.room || ''; $('#lRoom').value = room; $('#lName').value = S.last?.name || ''; $('#lPin').value = ''; $('#lErr').textContent = '';
  $('#lRoomWrap').hidden = !!hashRoom(); if (!$('#login').open) $('#login').showModal(); $(S.last?.name ? '#lPin' : '#lName').focus();
}
$('#login').addEventListener('cancel', e => { if (!S.players.length) e.preventDefault(); });
$('#loginForm').onsubmit = async e => {
  e.preventDefault(); const name = $('#lName').value.trim(), pin = $('#lPin').value.trim(), err = t => { $('#lErr').textContent = t; $('#lGo').disabled = false; $('#lGo').textContent = 'Einloggen'; };
  if (!name) return err('Gib deinen Namen ein.'); if (!/^\d{4}$/.test(pin)) return err('Die PIN braucht 4 Ziffern.');
  let room = cleanRoom($('#lRoom').value); if (room && room.length < 6) return err('Der Tischcode ist zu kurz.'); room ||= newRoom();
  $('#lGo').disabled = true; $('#lGo').textContent = 'Verbinde …'; $('#lErr').textContent = '';
  try { const L = await lib(); await enter(room, await L.accountId(room, name, pin), name, hashHr(), err); err(''); if ($('#login').open && S.on?.room === room && net) $('#login').close(); }
  catch (x) { if (x?.say) return err(x.say); wantRemote = null; net?.close(); net = null; if (S.on) resume(); err('Keine Verbindung zum Tisch. Prüf dein Internet und versuch es nochmal.'); }
};
async function enter(room, id, name, hr) {
    const L = await lib(); duel.open.clear(); clearTimeout(putT); net?.close(); others.clear(); let hit = null, go; const found = new Promise(r => go = r);
    wantRemote = { id, got(o) { if (!hit || o.v > hit.v) hit = o; setTimeout(go, 700); } };
    net = await L.join(room + (hr ? '|HR' : ''), { state: onState, event: onEvent, status: setNet });
    for (let i = 0; i < 45 && !net.online(); i++) await wait(200);
    if (!net.online()) throw 0;
    await Promise.race([found, wait(2600)]); wantRemote = null;
    let c = null; try { c = JSON.parse(localStorage.getItem(slot4(id, hr))); } catch {}
    if (!hit && !c && [...others.values()].some(o => o.name.toLowerCase() === name.toLowerCase())) { net.close(); net = null; if (S.on) resume(); throw { say: 'Den Namen gibt es hier schon. Falsche PIN, oder nimm einen anderen Namen.' }; }
    if (!S.on) try { localStorage.setItem(slot4('lokal', S.hr), JSON.stringify(S)); } catch {}
    const used = [...others.values()].map(o => o.color), mute = S.mute, g0 = S.game, f = fresh(); f.game = g0; if (hr) f.bet = 5000; S.hr = hr;
    if (c && c.on && (!hit || (c.on.v || 0) >= hit.v)) S = Object.assign(f, c);
    else { S = Object.assign(f, { players: [hit ? { id, name: hit.name, bal: hit.bal, loan: hit.loan, color: hit.color } : { id, name, bal: START(), loan: 0, color: COLORS.find(x => !used.includes(x)) || COLORS[ri(8)] }], cur: id }); if (hit?.year) S.year = hit.year; }
    S.hr = hr; S.on = { room, id, v: Math.max(hit?.v || 0, c?.on?.v || 0) }; S.mode = 'online'; S.last = { room, name }; S.mute = mute; lastSent = '';
    history.replaceState(null, '', tableLink());
    show(S.game); emit({ t: 'emo', e: '🎆' }); toast(hr ? `Highroller-Tisch, ${name}. Viel Glück.` : hit || c ? `Willkommen zurück, ${name}.` : `Willkommen am Tisch, ${name}.`); if (!hr && ![...others.values()].some(here)) { $('#login').close(); openTable(); }
}
const hashHr = () => /modus=hr/i.test(location.hash);
let hopping = false;
async function toggleHr() {
  if (hopping || locked()) return; const hr = !S.hr;
  if (S.on) {
    const { room, id } = S.on, name = S.players[0].name; hopping = true; save(); net?.put(id, { id, name, color: S.players[0].color, bal: S.players[0].bal, loan: S.players[0].loan, game: 'lobby', v: ++S.on.v, year: S.year, sid, t: now() }); save(); toast('Tisch wird gewechselt …'); await wait(250);
    try { await enter(room, id, name, hr); } catch { wantRemote = null; net?.close(); S.hr = !hr; ui(); resume(); toast('Keine Verbindung. Versuch es gleich nochmal.'); } hopping = false; return;
  }
  save(); try { localStorage.setItem(slot4('lokal', S.hr), JSON.stringify(S)); } catch {}
  let l = null; try { l = JSON.parse(localStorage.getItem(slot4('lokal', hr))); } catch {} const o = S; S = Object.assign(fresh(), hr ? { bet: 5000 } : {}, l || {}); S.hr = hr; S.mode = o.mode; S.last = o.last; S.mute = o.mute; S.game = o.game;
  for (const p of o.players) if (!S.players.some(q => q.id === p.id)) S.players.push({ ...p, bal: START(), loan: 0 }); S.players = S.players.filter(q => o.players.some(p => p.id === q.id)); S.cur = o.cur; show(S.game); toast(hr ? 'Highroller: jeder hat 100.000 € Spielgeld.' : 'Zurück am normalen Tisch.');
}
document.querySelectorAll('.hrb').forEach(b => b.onclick = toggleHr);
async function resume() { try { const L = await lib(); net = await L.join(roomKey(), { state: onState, event: onEvent, status: setNet }); for (let i = 0; i < 60 && !net.online(); i++) await wait(250); await wait(1500); sync(true); } catch { setNet(false); } }
$('#lLocal').onclick = () => { S.mode = 'lokal'; $('#login').close(); save(); openPlayers(); };
$('#toLogin').onclick = () => { switching = true; $('#players').close(); setTimeout(() => { switching = false; openLogin(); }, 60); };
const tableLink = () => location.origin + location.pathname + '#tisch=' + S.on.room + (S.hr ? '&modus=hr' : '');
async function openTable() {
  $('#tCode').textContent = S.on.room; $('#tWho').textContent = `Du bist als ${S.players[0].name} eingeloggt.`; if (!$('#tableDlg').open) $('#tableDlg').showModal();
  $('#qr').innerHTML = (await lib()).qr(tableLink());
}
$('#tClose').onclick = () => $('#tableDlg').close();
$('#tShare').onclick = async () => { const url = tableLink(); try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: 'Böller Casino', text: 'Komm an den Tisch, reines Spielgeld:', url }); else { await navigator.clipboard.writeText(url); $('#tShare').textContent = 'Link kopiert'; setTimeout(() => $('#tShare').textContent = 'Link teilen', 1800); } } catch {} };
$('#tOut').onclick = () => {
  const last = S.last; save(); clearTimeout(putT); net?.close(); net = null; others.clear(); let l = null; try { l = JSON.parse(localStorage.getItem(slot4('lokal', false))); } catch {}
  S = Object.assign(fresh(), l || {}); delete S.on; S.last = last; S.mode = undefined; setNet(true); history.replaceState(null, '', location.pathname + location.search); $('#tableDlg').close(); show(S.game); openLogin(last?.room);
};
function boot() {
  show(S.game); const h = hashRoom();
  if (S.on && (!h || h === S.on.room)) { resume(); if (h && hashHr() && !S.hr) toggleHr(); else history.replaceState(null, '', tableLink()); }
  else if (h) openLogin(h); else if (!S.players.length) openLogin();
}
addEventListener('hashchange', () => { const h = hashRoom(); if (h && h !== S.on?.room && !locks) openLogin(h); else if (h && S.on && hashHr() !== !!S.hr && !locks) toggleHr(); });

/* ---------- Duell-Logik (läuft auch im Hintergrund) ---------- */
const duel = {
  mine: null, open: new Map(), res: null,
  create(amt) { const p = cur(); if (this.mine || !net?.online()) return toast('Gerade keine Verbindung.'); if (!take(p, amt)) return; locks++; this.mine = { d: Math.random().toString(36).slice(2), amt, p, role: 'a', t: Date.now() }; this.call(); this.draw(); },
  call() { const m = this.mine; if (m?.role === 'a' && !m.done) { if (Date.now() - m.t > 90000) { this.cancel(); return toast('Keiner hat angenommen. Einsatz zurück.'); } emit({ t: 'duel', d: m.d, amt: m.amt }); setTimeout(() => this.mine === m && this.call(), 3000); } },
  cancel() { const m = this.mine; if (!m || m.done) return; m.p.bal += m.amt; locks--; this.mine = null; emit({ t: 'dx', d: m.d }); ui(); this.draw(); },
  accept(d) { const o = this.open.get(d), p = cur(); if (!o || this.mine) return; if (!take(p, o.amt)) return; locks++; const m = this.mine = { d, amt: o.amt, p, role: 'b', vs: o.n }; emit({ t: 'da', d }); this.draw(); setTimeout(() => { if (this.mine === m && !m.done) { m.p.bal += m.amt; locks--; this.mine = null; this.open.delete(d); ui(); this.draw(); toast('Zu spät, das Duell ist weg. Einsatz zurück.'); } }, 9000); },
  event(e) {
    const m = this.mine;
    if (e.t === 'duel' && Number.isInteger(e.amt) && e.amt > 0) { if (!this.open.has(e.d)) { toast(`${e.n} fordert raus: ${eur(e.amt)}`); sound('pop'); } this.open.set(e.d, { amt: e.amt, n: e.n, t: Date.now() }); this.draw(); }
    if (e.t === 'dx') { this.open.delete(e.d); this.draw(); }
    if (e.t === 'da' && m?.role === 'a' && m.d === e.d && !m.done) { const win = ri(2) ? 'a' : 'b'; emit({ t: 'dk', d: m.d, to: e.from, win }); m.vs = e.n; this.flip(win); }
    if (e.t === 'dk') { this.open.delete(e.d); if (m?.role === 'b' && m.d === e.d && !m.done) { if (e.to === S.on.id) this.flip(e.win); else { m.p.bal += m.amt; locks--; this.mine = null; ui(); toast('Jemand war schneller. Einsatz zurück.'); } } this.draw(); }
  },
  async flip(win) { const m = this.mine; m.done = true; m.won = win === m.role; this.draw(); for (let i = 0; i < 14; i++) setTimeout(() => sound('tick'), i * 170); await wait(2700); locks--; this.mine = null; this.res = { won: m.won, vs: m.vs, amt: m.amt }; settle(m.p, 'Duell', m.amt, m.won ? m.amt * 2 : 0); this.draw(); },
  draw() { game?.duel?.(); }
};
setInterval(() => { let c = 0; for (const [k, o] of duel.open) if (Date.now() - o.t > 9500) { duel.open.delete(k); c = 1; } if (c) duel.draw(); }, 2000);

GAMES.duell = { name: 'Duell', mount(C, T) {
  const B = betBox(), box = el('div', { style: 'display:grid;gap:10px' }), coin = el('div', { className: 'coin' }, el('div', { className: 'heads' }, 'DU'), el('div', { className: 'tails' }, 'ER')), txt = el('div', { className: 'result', style: 'font-size:26px' }), list = el('div', { className: 'duels' }); let shown = null;
  C.append(B, box, el('div', { className: 'note' }, 'Einer gegen einen, 50 zu 50. Der Gewinner bekommt beide Einsätze.')); T.append(coin, txt, list);
  function draw() {
    const m = duel.mine; B.lock(!!m);
    box.replaceChildren(!m ? go('Runde herausfordern', () => { duel.res = null; duel.create(S.bet); }) : m.done ? '' : m.role === 'a' ? el('button', { className: 'btn quiet big', onclick: () => duel.cancel() }, 'Zurückziehen') : '');
    if (m?.done && shown !== m) { shown = m; coin.lastChild.textContent = m.vs.slice(0, 7); coin.className = 'coin'; void coin.offsetWidth; coin.className = 'coin ' + (m.won ? 'fw' : 'fl'); }
    txt.className = 'result ' + (!m && duel.res ? duel.res.won ? 'win' : 'lose' : '');
    txt.textContent = m ? m.done ? `${m.p.name} gegen ${m.vs}` : m.role === 'a' ? 'Warte auf einen Gegner' : 'Nehme an …' : duel.res ? duel.res.won ? `Gegen ${duel.res.vs} gewonnen` : `${duel.res.vs} gewinnt` : 'Wer traut sich?';
    list.replaceChildren(...[...duel.open].map(([d, o]) => el('div', {}, el('span', {}, `${o.n} setzt `, el('b', {}, eur(o.amt))), el('button', { className: 'btn out', disabled: !!m, onclick: () => { duel.res = null; duel.accept(d); } }, 'Annehmen'))));
  }
  draw(); return { duel: draw, off() {} };
} };

GAMES.kamel = { name: 'Kamelrennen', mount(C, T) {
  const NAMES = ['Blitz', 'Wüstenwind', 'Knaller', 'Opa Kurt', 'Diva', 'Turbo'], CY = 38000, BET = 18000, RACE = 14000;
  const B = betBox(), lanes = NAMES.map((n, i) => { const c = el('span', { className: 'camel' }, el('i', {}, '🐪')), who = el('small'), odd = el('b'), b = el('button', { className: 'lane', style: `--c:${COLORS[i]}`, onclick: () => put(i) }, el('span', { className: 'ln' }, el('u', {}, i + 1), n, odd), c, who); return { b, c, who, odd }; });
  const head = el('div', { className: 'result', style: 'font-size:24px;min-height:32px' }), track = el('div', { className: 'racetrack' }, ...lanes.map(l => l.b)), kv = el('div', { className: 'kv' }), cn = el('button', { className: 'btn quiet', onclick: back }, 'Wetten zurücknehmen');
  T.append(head, track); C.append(B, el('div', { className: 'note' }, 'Einsatz wählen und auf ein Kamel tippen. Alle am Tisch sehen dasselbe Rennen.'), kv, cn);
  let R = null, bets = [], ext = [], done = false, raf, gait = 0;
  function round(k) {
    const f = seeded(`${roomKey()}|kamel|${k}`), w = NAMES.map(() => .35 + f() * 1.6), s = w.reduce((a, b) => a + b, 0), p = w.map(x => x / s);
    let u = f(), win = 0; while (win < 5 && (u -= p[win]) > 0) win++;
    return { k, win, odds: p.map(x => Math.floor(9.5 / x) / 10), run: NAMES.map((_, i) => ({ T: i === win ? 11.2 : 11.6 + f() * 1.5, a: [f() * .5 - .25, f() * .4 - .2, f() * .3 - .15] })) };
  }
  const pos = (r, t) => { const u = t / r.T; if (u >= 1) return 1; return u + r.a.reduce((s, a, j) => s + a * Math.sin(Math.PI * (j + 1) * 2 * u) / (Math.PI * (j + 1) * 2), 0); };
  const names = () => lanes.forEach((l, i) => { const m = new Map(); for (const b of [...bets.map(b => ({ n: b.p.name, i: b.i, amt: b.amt })), ...ext]) if (b.i === i) m.set(b.n, (m.get(b.n) || 0) + b.amt); l.who.textContent = [...m].map(([n, a]) => `${n} ${eur(a)}`).join(', '); l.b.classList.toggle('on', bets.some(b => b.i === i)); });
  const show2 = () => { kv.replaceChildren('Deine Wetten', el('b', {}, eur(bets.reduce((s, b) => s + b.amt, 0)))); names(); };
  const open = () => now() % CY < BET - 300;
  function put(i) { if (!open()) return toast('Das Rennen läuft schon. Gleich kommt das nächste.'); const p = cur(), amt = S.bet; if (!take(p, amt)) return; locks++; bets.push({ p, i, amt, k: R.k }); clack(); emit({ t: 'kb', k: R.k, i, amt }); show2(); }
  function back() { if (!bets.length) return; if (!open()) return toast('Zu spät, sie laufen schon.'); bets.forEach(b => { b.p.bal += b.amt; locks--; }); bets = []; emit({ t: 'kx', k: R.k }); ui(); show2(); }
  function pay() { const by = new Map(); for (const b of bets) { const o = by.get(b.p) || { bet: 0, back: 0 }; o.bet += b.amt; if (b.i === R.win) o.back += b.amt * R.odds[b.i]; by.set(b.p, o); locks--; } bets = []; for (const [p, o] of by) settle(p, 'Kamelrennen', o.bet, o.back); kv.replaceChildren('Deine Wetten', el('b', {}, eur(0))); }
  function frame() {
    const t = now(), k = Math.floor(t / CY), e = t - k * CY;
    if (!R || R.k !== k) { if (R && bets.length) pay(); R = round(k); ext = ext.filter(x => x.k === k); done = false; lanes.forEach((l, i) => { l.odd.textContent = fx2(R.odds[i]).replace(/0$/, '') + '×'; l.b.classList.remove('winner'); }); show2(); }
    const rt = (e - BET) / 1000, run = rt > 0;
    lanes.forEach((l, i) => { const p = run ? pos(R.run[i], rt) : 0, mv = run && p < 1; l.c.style.left = `calc(${p * 100}% - ${p * 46}px)`; l.c.firstChild.style.transform = `scaleX(-1) translateY(${mv ? Math.abs(Math.sin(rt * 9 + i)) * -7 : 0}px) rotate(${mv ? Math.sin(rt * 9 + i) * 7 : 0}deg)`; });
    if (run && rt < 11.2) { const g = Math.floor(rt * 5); if (g !== gait) { gait = g; noise(.05, 300 + g % 2 * 120, 2, .25, x => (1 - x) ** 4); } }
    const fin = rt >= 11.2; if (fin && !done) { done = true; lanes[R.win].b.classList.add('winner'); setTimeout(() => R.k === k && pay(), 500); }
    const tx = fin ? `${NAMES[R.win]} gewinnt!` : run ? 'Sie laufen!' : `Start in ${Math.ceil((BET - e) / 1000)} s`; if (head.textContent !== tx) { head.textContent = tx; cn.disabled = run; track.classList.toggle('run', run); if (!run && BET - e < 4000) sound('tick'); }
    raf = requestAnimationFrame(frame);
  }
  frame();
  return { free: true, evt(e) { if (e.t === 'kb' && e.i >= 0 && e.i < 6 && Number.isInteger(e.amt)) { ext.push({ k: e.k, i: e.i, amt: e.amt, n: e.n }); names(); } if (e.t === 'kx') { ext = ext.filter(x => x.n !== e.n); names(); } }, off() { cancelAnimationFrame(raf); } };
} };

GAMES.rad = { name: 'Glücksrad', mount(C, T) {
  const SEG = [0, 1.5, 0, 0, 3, 0, 0, 2, 0, 1.5, 0, 0, 7, 0, 0, 1.5, 0, 3, 0, 0, 2, 0, 1.5, 0], N = SEG.length, A = 360 / N, COL = { 0: '#23262e', 1.5: '#1fa85a', 2: '#2f7fe0', 3: '#d81f3c', 7: '#f7b52c' };
  const B = betBox(), cv = el('canvas', { width: 900, height: 900 }), g = cv.getContext('2d'), out = el('div', { className: 'result' }), w = el('div', { className: 'lucky' }, cv, ...Array.from({ length: 24 }, (_, i) => el('i', { style: `transform:rotate(${i * 15}deg)` })), el('span')); let busy = false, rot = 0;
  g.translate(450, 450); SEG.forEach((m, i) => { const a = (i * A - 90) * Math.PI / 180, h = A * Math.PI / 360; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 438, a - h, a + h); g.fillStyle = COL[m]; g.fill(); g.strokeStyle = '#d9a441'; g.lineWidth = 3; g.stroke(); g.save(); g.rotate(a); g.fillStyle = m ? m === 7 ? '#2a1800' : '#fff' : '#7d8596'; g.font = '800 46px "Barlow Condensed",Figtree,sans-serif'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(m ? String(m).replace('.', ',') + '×' : '0', 415, 0); g.restore(); });
  g.beginPath(); g.arc(0, 0, 105, 0, 7); { const q = g.createRadialGradient(-35, -40, 8, 0, 0, 110); q.addColorStop(0, '#fff3c4'); q.addColorStop(.4, '#e3aa3d'); q.addColorStop(1, '#8a5a12'); g.fillStyle = q; } g.fill(); g.lineWidth = 14; g.strokeStyle = '#ffc24b'; g.stroke(); T.append(w, out);
  C.append(B, go('Rad drehen', async () => {
    if (busy) return; const p = cur(), bet = S.bet; if (!take(p, bet)) return; busy = true; locks++; out.textContent = ''; const i = luck() ? [12, 4, 17][ri(3)] : ri(N), r0 = rot, r1 = Math.ceil(rot / 360) * 360 + 360 * 5 - i * A + (rnd() - .5) * A * .8, D = calm ? 400 : 5200, t0 = performance.now(); let q = 0;
    await new Promise(ok => (function f() { const k = Math.min(1, (performance.now() - t0) / D); rot = r0 + (r1 - r0) * (1 - (1 - k) ** 3.2); cv.style.transform = `rotate(${rot}deg)`; const s = Math.floor(rot / A + .5); if (s !== q) { q = s; sound('tick'); } k < 1 ? requestAnimationFrame(f) : ok(); })());
    locks--; busy = false; out.className = 'result ' + (SEG[i] ? 'win' : 'lose'); out.textContent = SEG[i] ? mx(SEG[i]) : 'Nichts'; settle(p, 'Glücksrad', bet, bet * SEG[i]);
  }), el('div', { className: 'note' }, 'Einmal gibt es die 7, dafür viele Nieten.')); return { off() {} };
} };

GAMES.turm = { name: 'Turm', mount(C, T) {
  let w = 3, run = null; const FL = 8, B = betBox(), grid = el('div', { className: 'tower' }), lv = seg('Schwierigkeit', [[4, 'Leicht'], [3, 'Mittel'], [2, 'Schwer']], 3, v => { w = v; build(); }), btn = go('Klettern', act), mult = k => .99 * (w / (w - 1)) ** k; let rows = [];
  T.append(grid); C.append(B, lv, btn, el('div', { className: 'note' }, 'Pro Etage ist ein Böller versteckt. Jede Etage erhöht den Gewinn.'));
  function build() { rows = Array.from({ length: FL }, (_, f) => Array.from({ length: w }, (_, i) => { const b = el('button', { disabled: true, onclick: () => pick(f, i) }); b.setAttribute('aria-label', `Etage ${f + 1}, Feld ${i + 1}`); return b; })); grid.replaceChildren(...rows.map((r, f) => el('div', { style: `grid-template-columns:62px repeat(${w},1fr)` }, el('b', {}, mx(mult(f + 1))), ...r)).reverse()); }
  function act() {
    if (run) return run.k ? end(true) : toast('Erst mindestens eine Etage schaffen.'); const p = cur(), bet = S.bet; if (!take(p, bet)) return; locks++; build(); run = { p, bet, k: 0, b: Array.from({ length: FL }, () => ri(w)) }; B.lock(true); lv.lock(true); btn.className = 'btn out big'; btn.textContent = 'Etage 1 wählen'; btn.disabled = true; rows[0].forEach(x => { x.disabled = false; x.className = 'now'; });
  }
  function pick(f, i) {
    if (!run || f !== run.k) return; rows[f].forEach(x => { x.disabled = true; x.className = ''; }); const x = rows[f][i];
    if (luck() && run.b[f] === i) run.b[f] = (i + 1) % w;
    if (run.b[f] === i) { x.className = 'boom'; x.innerHTML = BOMB; boom(); return end(false); }
    x.className = 'star'; x.innerHTML = STAR; run.k++; tone(440 * 1.12 ** run.k, 0, .18); if (run.k === FL) return end(true); btn.disabled = false; btn.textContent = `${eur(run.bet * mult(run.k))} auszahlen`; rows[run.k].forEach(y => { y.disabled = false; y.className = 'now'; });
  }
  function end(won) { const r = run; run = null; locks--; rows.forEach((q, f) => q.forEach((x, i) => { x.disabled = true; if (x.className === 'now') x.className = ''; if (r.b[f] === i && !x.innerHTML) { x.innerHTML = BOMB; x.className = 'ghost'; } })); B.lock(false); lv.lock(false); btn.disabled = false; btn.className = 'btn go big'; btn.textContent = 'Klettern'; settle(r.p, 'Turm', r.bet, won ? r.bet * mult(r.k) : 0); }
  build(); return { off() {} };
} };

GAMES.hilo = { name: 'Hi-Lo', mount(C, T) {
  const N = { 1: 'A', 11: 'B', 12: 'D', 13: 'K' }, B = betBox(), draw = () => ({ r: 1 + ri(13), s: ri(4) }), face = c => cardEl(N[c.r] || c.r, c.s, ' bigc'); let c = draw(), run = null, past = [];
  const pile = el('div'), hist = el('div', { className: 'mini' }), hi = el('button', { className: 'btn out big', onclick: () => guess(1) }), lo = el('button', { className: 'btn big pk', onclick: () => guess(-1) }), btn = go('Starten', act), kv = el('div', { className: 'kv' });
  T.append(pile, hist); C.append(B, btn, hi, lo, kv, el('div', { className: 'note' }, 'Ass ist die niedrigste Karte, König die höchste. Gleich zählt als richtig.'));
  const pr = d => (d > 0 ? 14 - c.r : c.r) / 13;
  function ref() { pile.replaceChildren(face(c)); hist.replaceChildren(...past.slice(-9).map(x => el('span', { className: x.s % 2 ? 'red' : '' }, (N[x.r] || x.r) + ['♠', '♥', '♣', '♦'][x.s] + '\uFE0E'))); for (const [b, d, t] of [[hi, 1, 'Höher'], [lo, -1, 'Tiefer']]) { b.disabled = !run || pr(d) === 1; b.textContent = pr(d) === 1 ? `${t}, zu sicher` : `${t}, ${mx(.99 / pr(d))}`; } B.lock(!!run); btn.className = run ? 'btn quiet big' : 'btn go big'; btn.disabled = !!run && !run.k; btn.textContent = run ? run.k ? `${eur(run.bet * run.m)} auszahlen` : 'Höher oder tiefer?' : 'Starten'; kv.replaceChildren('Aktuell', el('b', {}, run ? mx(run.m) : '–')); }
  function act() { if (run) return end(true); const p = cur(), bet = S.bet; if (!take(p, bet)) return; locks++; past = []; c = draw(); run = { p, bet, m: 1, k: 0 }; ref(); }
  function guess(d) { if (!run) return; const q = pr(d), o = c; past.push(o); do c = draw(); while (luck() && !(d > 0 ? c.r >= o.r : c.r <= o.r)); sound('tick'); if (d > 0 ? c.r >= o.r : c.r <= o.r) { run.m *= .99 / q; run.k++; tone(440 * 1.1 ** Math.min(20, run.k), 0, .18); ref(); } else { const r = run; run = null; locks--; ref(); settle(r.p, 'Hi-Lo', r.bet, 0); } }
  function end() { const r = run; run = null; locks--; ref(); settle(r.p, 'Hi-Lo', r.bet, r.bet * r.m); }
  ref(); return { off() {} };
} };

/* ---------- Navigation ---------- */
let game;
function show(id) {
  if (id !== 'lobby' && (!GAMES[id] || !allowed(id))) id = 'lobby';
  if (game) game.off(); game = null; S.game = id; document.body.dataset.game = id; $('#lobby').hidden = id !== 'lobby'; $('#room').hidden = id === 'lobby'; $('.table').classList.remove('showrules'); $('#rules').setAttribute('aria-pressed', false);
  if (id === 'lobby') { $('#ctrl').replaceChildren(); $('#stage').replaceChildren(); navs(); return ui(); } $('#ctrl').replaceChildren(); $('#stage').replaceChildren();
  game = GAMES[id].mount($('#ctrl'), $('#stage')); navs(); ui();
}
const GROUPS = [['Slots mit Freispielen', ['drift', 'tiefsee', 'mitternacht']], ['Live am Tisch', ['rakete', 'kamel', 'duell']], ['Tischspiele', ['roulette', 'blackjack', 'hilo']], ['Klassiker', ['slot', 'rad', 'plinko']], ['Sofortspiele', ['minen', 'turm', 'wuerfel']]];
const allowed = k => k !== 'duell' || online(), open1 = k => { if (k === S.game) return; if (k === 'duell' && !online()) return toast('Für Duelle muss jeder eingeloggt sein.'); if (!locked()) { show(k); scrollTo(0, 0); } };
const navs = () => { $('#nav').replaceChildren(navBtn('lobby', 'Lobby'), ...GROUPS.flatMap(([t, ks]) => [el('h3', {}, t), ...ks.map(k => navBtn(k, GAMES[k].name))])); $('#gname').textContent = GAMES[S.game]?.name || ''; };
function navBtn(k, t) { const b = el('button', { onclick: () => open1(k) }, k === 'lobby' ? el('span', { className: 'home', innerHTML: '<svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/></svg>' }) : el('img', { src: `img/${k}.webp`, alt: '' }), t); b.setAttribute('aria-current', k === S.game); return b; }
function lobbyInit() {
  $('#rows').replaceChildren(...GROUPS.map(([t, ks], i) => el('section', { className: i ? '' : 'feat' }, el('h2', {}, t), el('div', { className: 'tiles' }, ...ks.map(k => { const b = el('button', { className: 'tile', onclick: () => open1(k) }, el('img', { src: `img/${k}.webp`, alt: '', width: 480, height: 600 }), el('strong', {}, GAMES[k].name), el('span', { className: 'pl' })); b.dataset.k = k; return b; })))));
}
function lobbyLive() {
  const at = {}; others.forEach(q => { if (here(q)) (at[q.game] ??= []).push(q.name); });
  document.querySelectorAll('.tile').forEach(t => { const w = at[t.dataset.k] || []; t.lastChild.textContent = w.length ? w.length < 3 ? w.join(' und ') : `${w.length} am Spielen` : ''; });
  const all = online() ? [...S.players, ...others.values()] : S.players, top = [...all].sort((a, b) => b.bal - b.loan - a.bal + a.loan)[0], win = S.log.filter(l => l.d > 0).sort((a, b) => b.d - a.d)[0];
  $('#hLead').textContent = top ? `${top.name}, ${eur(top.bal)}` : '–'; $('#hWin').textContent = win ? `${win.n}, +${eur(win.d)}` : '–'; $('#hIn').textContent = online() ? all.filter(here).length : all.length;
}
$('#back').onclick = () => open1('lobby'); $('#hPlay').onclick = () => open1('rakete');
$('#rules').onclick = () => { const o = $('.table').classList.toggle('showrules'); $('#rules').setAttribute('aria-pressed', o); };
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => { const t = b.dataset.t; if (t === 'invite') return openPlayers(); if (t === 'lobby') return open1('lobby'); $('#rankBox').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); });
$('.logo').onclick = e => { e.preventDefault(); open1('lobby'); };
$('#rank').addEventListener('click', () => setTimeout(() => game?.refresh?.()));
lobbyInit(); clock(); boot();
