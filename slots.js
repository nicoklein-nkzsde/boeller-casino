'use strict';
/* 5-Walzen-Slots: reine Spiellogik. Auszahlungen in Linien-Einsätzen (Einsatz / 10). */
const LINES = [[1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2],[0,0,1,2,2],[2,2,1,0,0],[1,0,0,0,1],[1,2,2,2,1],[0,1,1,1,0]];
const SLOTS = {
  mitternacht: { name: 'Mitternacht', mode: 'expand', scale: 1.09, free: 10,
    syms: [['A', 11, [0, 5, 30, 120], 'l'], ['K', 12, [0, 5, 25, 100], 'l'], ['D', 13, [0, 5, 20, 90], 'l'], ['B', 13, [0, 4, 20, 80], 'l'], ['10', 14, [0, 4, 15, 70], 'l'],
      ['🥂', 7, [0, 12, 60, 300]], ['🎩', 6, [0, 15, 80, 400]], ['🎻', 5, [2, 25, 120, 700]], ['💎', 3, [5, 50, 300, 2000]], ['🕛', 3.5, null, 'ws']],
    rule: 'Die Uhr ersetzt alle Symbole. Drei Uhren bringen 10 Freispiele. Darin wächst ein ausgelostes Symbol über ganze Walzen.' },
  tiefsee: { name: 'Tiefsee', mode: 'sticky', scale: 1.52, free: 8,
    syms: [['A', 12, [0, 5, 20, 80], 'l'], ['K', 12, [0, 5, 20, 70], 'l'], ['D', 13, [0, 4, 15, 60], 'l'], ['B', 13, [0, 4, 15, 50], 'l'],
      ['🐚', 9, [0, 8, 30, 120]], ['🐠', 8, [0, 10, 40, 160]], ['🐢', 6, [0, 15, 60, 250]], ['🦈', 5, [0, 25, 120, 500]], ['🐙', 3.4, null, 'w'], ['🔱', 3.6, null, 's']],
    rule: 'Die Krake ersetzt alles außer dem Dreizack. Drei Dreizacke bringen 8 Freispiele, darin bleiben Kraken auf ihrem Platz kleben.' },
  drift: { name: 'Neon Drift', mode: 'mult', scale: 1.63, free: 10,
    syms: [['A', 12, [0, 5, 20, 80], 'l'], ['K', 12, [0, 5, 20, 70], 'l'], ['D', 13, [0, 4, 15, 60], 'l'], ['B', 13, [0, 4, 15, 50], 'l'],
      ['⛽', 9, [0, 8, 30, 120]], ['🔧', 8, [0, 10, 40, 160]], ['🏁', 6, [0, 15, 70, 300]], ['🏎️', 4.500, [0, 30, 150, 800]], ['🔥', 3.4, null, 'w'], ['🚦', 3.6, null, 's']],
    rule: 'Feuer ersetzt alles außer der Ampel. Drei Ampeln bringen 10 Freispiele. Nach jedem Gewinn steigt der Multiplikator um 1.' }
};
const isW = (c, i) => (c.syms[i][3] || '').includes('w'), isS = (c, i) => (c.syms[i][3] || '').includes('s');
function slotGrid(c, R) {
  const tot = c.syms.reduce((a, s) => a + s[1], 0);
  return Array.from({ length: 5 }, () => { const col = []; while (col.length < 3) { let u = R() * tot, i = 0; while (i < c.syms.length - 1 && (u -= c.syms[i][1]) > 0) i++; if ((isS(c, i) || isW(c, i)) && col.includes(i)) continue; col.push(i); } return col; });
}
function slotEval(c, g) {
  let win = 0; const cells = new Set(), lines = [];
  for (const L of LINES) {
    let sym = -1, n = 0; for (let r = 0; r < 5; r++) { const s = g[r][L[r]]; if (isW(c, s)) { n++; continue; } if (isS(c, s)) break; if (sym < 0) sym = s; else if (s !== sym) break; n++; }
    if (sym < 0) sym = c.syms.findIndex((s, i) => s[2] && s[2][3] === Math.max(...c.syms.filter(x => x[2]).map(x => x[2][3])));
    const p = n > 1 ? c.syms[sym][2][n - 2] : 0; if (p) { lines.push(LINES.indexOf(L)); win += p * c.scale; for (let r = 0; r < n; r++) cells.add(r * 3 + L[r]); }
  }
  const sc = []; g.forEach((col, r) => col.forEach((s, y) => isS(c, s) && sc.push(r * 3 + y)));
  if (sc.length > 2) { win += [20, 100, 1000][Math.min(2, sc.length - 3)] * (c.scale > 1 ? 1 : c.scale); sc.forEach(x => cells.add(x)); }
  return { win, cells: [...cells], lines, sc: sc.length };
}
/* Ganze Runde vorab ausrechnen: Grundspiel und alle Freispiele */
function slotPlay(c, R) {
  const g = slotGrid(c, R), e = slotEval(c, g), steps = [{ g, win: e.win, cells: e.cells, lines: e.lines }]; let total = e.win, left = e.sc > 2 ? c.free : 0, all = left, n = 0, x = 1, sp = null; const stick = new Set();
  if (left && c.mode === 'expand') { const f = c.syms.map((s, i) => i).filter(i => c.syms[i][2]); sp = f[Math.floor(R() * f.length)]; }
  if (left) steps[0].bonus = { n: left, sp };
  while (left > 0 && total < 50000) {
    left--; n++; const h = slotGrid(c, R), s = { free: n, g: h };
    if (c.mode === 'sticky') { h.forEach((col, r) => col.forEach((v, y) => { if (r > 0 && r < 4 && isW(c, v)) stick.add(r * 3 + y); })); const w = c.syms.findIndex((_, i) => isW(c, i)); stick.forEach(k => h[Math.floor(k / 3)][k % 3] = w); s.stick = [...stick]; }
    const v = slotEval(c, h); s.win = v.win; s.cells = v.cells; s.lines = v.lines;
    if (c.mode === 'mult') { s.x = x; s.win *= x; if (v.win) x++; }
    if (c.mode === 'expand') { const reels = [0, 1, 2, 3, 4].filter(r => h[r].includes(sp)), p = reels.length > 1 ? c.syms[sp][2][reels.length - 2] : 0; if (p) { s.exp = { reels, win: p * 10 * c.scale }; s.win += s.exp.win; } }
    if (v.sc > 2 && all < 50) { left += c.free; all += c.free; s.more = c.free; } s.all = all;
    total += s.win; s.sum = total; steps.push(s);
  }
  return { steps, mult: Math.min(5000, total / 10), free: n };
}
