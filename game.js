// The rules engine. Pure: no I/O, no timers. The server owns the clock and calls resolve().
const PF = require('./shared');
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const FRACS = [0.25, 0.5, 0.75, 1], EXTRA = [3, 5, 8];
const rnd = n => Math.floor(Math.random() * n);

const capCell = (g, corner) => { const q = PF.CORNERS[corner]; return (q[1] ? g.H - 1 : 0) * g.W + (q[0] ? g.W - 1 : 0); };
const nb = (g, c, d) => { const x = c % g.W + DIRS[d][0], y = Math.floor(c / g.W) + DIRS[d][1]; return x < 0 || y < 0 || x >= g.W || y >= g.H ? -1 : y * g.W + x; };
const isCap = (g, c) => g.players.findIndex(p => p.alive && p.cap === c);
const tilesOf = g => { const t = g.players.map(() => 0); for (const c of g.cells) if (c.o >= 0) t[c.o]++; return t; };

function newGame(players, opt) {
  opt = opt || {}; const W = [7, 9, 11].includes(opt.size) ? opt.size : 9, H = W;
  const g = { W, H, round: 1, maxRounds: opt.rounds || 24, cells: [], players: [], plans: [], offers: [], last: null, seq: 0, over: null, offerId: 1 };
  const corners = [0, 1, 2, 3].slice(0, players.length);
  const dist = c => { const x = c % W, y = Math.floor(c / W); return Math.min(...[0, 1, 2, 3].map(k => { const f = PF.frame(W, H, k, x, y); return f[0] + f[1]; })); };
  const bag = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4];
  for (let c = 0; c < W * H; c++) g.cells.push({ o: -1, t: dist(c) <= 2 ? 0 : bag[rnd(bag.length)], d: null });
  // deeds: scattered away from the corners, not touching one another where that can be helped
  const ids = Object.keys(PF.DEEDS), spots = []; let tries = 0;
  while (spots.length < ids.length && tries++ < 5000) { const c = rnd(W * H); if (dist(c) < 3 || spots.includes(c)) continue; if (tries < 3000 && spots.some(s => Math.abs(s % W - c % W) + Math.abs(Math.floor(s / W) - Math.floor(c / W)) < 2)) continue; spots.push(c); }
  ids.sort(() => Math.random() - 0.5).forEach((id, i) => { if (spots[i] != null) g.cells[spots[i]].d = id; });
  players.forEach((p, i) => { const cap = capCell(g, corners[i]); g.players.push({ id: p.id, name: p.name, bot: !!p.bot, corner: corners[i], color: PF.COLORS[i], coins: 5, alive: true, cap }); g.cells[cap].o = i; g.cells[cap].d = null; g.cells[cap].t = 0; });
  g.plans = g.players.map(() => freshPlan());
  return g;
}
const freshPlan = () => ({ orders: [], extra: 0, wager: null, strike: null, ready: false });

// Supply. The capital holds 100. Every tile passes half of what it holds to each of the two tiles ahead of it (ahead: away from the
// capital along either index), so a tile holds half the sum of its two feeders: Pascal's recursion with the row's power of two divided
// out. On a full wedge the tile (i, j) holds 100 C(i+j, i) / 2^(i+j). What is passed to a tile the player does not hold is lost.
// 'count' is the bare number of supply paths, the numerator.
function supply(g, pi, S, half) {
  const p = g.players[pi], q = PF.CORNERS[p.corner], dx = q[2], dy = q[3], W = g.W, H = g.H, x0 = q[0] ? W - 1 : 0, y0 = q[1] ? H - 1 : 0, f = half ? 0.5 : 1;
  for (let s = 0; s <= W + H - 2; s++) for (let i = 0; i <= s; i++) { const j = s - i; if (i >= W || j >= H) continue; const x = x0 + dx * i, y = y0 + dy * j, c = y * W + x; if (g.cells[c].o !== pi) continue;
    S[c] = s === 0 ? (half ? 100 : 1) : f * ((i > 0 && g.cells[c - dx].o === pi ? S[c - dx] : 0) + (j > 0 && g.cells[c - dy * W].o === pi ? S[c - dy * W] : 0)); }
  return S;
}
function allSupply(g) { const S = new Array(g.W * g.H).fill(0); g.players.forEach((p, i) => { if (p.alive) supply(g, i, S, true); }); return S; }
function allCounts(g) { const S = new Array(g.W * g.H).fill(0); g.players.forEach((p, i) => { if (p.alive) supply(g, i, S, false); }); return S; }
const ideal = (g, pi, c) => { const f = PF.frame(g.W, g.H, g.players[pi].corner, c % g.W, Math.floor(c / g.W)); const v = PF.binom(f[0] + f[1], f[0]); return { n: f[0] + f[1], k: Math.min(f[0], f[1]), value: v, share: 100 * v / Math.pow(2, f[0] + f[1]) }; };
const weight = cell => (cell.d ? 30 : 20);
// Press: how hard a tile is to move. A held tile presses with what it holds; unheld ground has a set weight.
const pressAll = (g, S) => g.cells.map((c, i) => c.o < 0 ? weight(c) : S[i]);
const budget = (g, pi) => Math.min(6, 3 + Math.floor(tilesOf(g)[pi] / 10)) + g.plans[pi].extra;
const heldDeeds = (g, pi) => g.cells.filter(c => c.o === pi && c.d).map(c => c.d);
const score = (g, pi) => tilesOf(g)[pi] + 3 * PF.complete(heldDeeds(g, pi)).length + Math.floor(g.players[pi].coins / 10);
const strikeCost = n => 2 + Math.floor(n / 2);

// ---- planning actions; each returns an error string or null ----
function checkOrders(g, pi, orders) {
  if (!Array.isArray(orders)) return 'bad orders'; if (orders.length > budget(g, pi)) return 'too many orders';
  const S = allSupply(g), used = {}, out = [];
  for (const o of orders) {
    if (o.type === 'brace') { if (!g.cells[o.cell] || g.cells[o.cell].o !== pi) return 'brace: not your tile'; out.push({ type: 'brace', cell: o.cell }); continue; }
    if (o.type !== 'push') return 'bad order'; const c = g.cells[o.from]; if (!c || c.o !== pi || !(S[o.from] > 0)) return 'push: not your tile';
    if (!FRACS.includes(o.frac) || ![0, 1, 2, 3].includes(o.dir)) return 'bad push'; const t = nb(g, o.from, o.dir); if (t < 0 || g.cells[t].o === pi) return 'push: no target there';
    used[o.from] = (used[o.from] || 0) + o.frac; if (used[o.from] > 1.001) return 'push: more than the tile holds'; out.push({ type: 'push', from: o.from, dir: o.dir, frac: o.frac });
  }
  return out;
}
function act(g, pi, m) {
  const p = g.players[pi], plan = g.plans[pi]; if (g.over || !p || !p.alive) return 'not playing';
  if (m.type === 'orders') { const r = checkOrders(g, pi, m.orders); if (typeof r === 'string') return r; plan.orders = r; plan.ready = false; return null; }
  if (m.type === 'ready') { plan.ready = !!m.ready; return null; }
  if (m.type === 'buy') { if (plan.extra >= 3) return 'three extra orders at most'; const cost = EXTRA[plan.extra]; if (p.coins < cost) return 'that extra order costs ' + cost + ' coins'; p.coins -= cost; plan.extra++; return null; }
  if (m.type === 'wager') { if (m.stake === 0) { plan.wager = null; return null; } if (!(m.sum >= 3 && m.sum <= 18) || ![1, 2, 3].includes(m.stake)) return 'bad wager'; if (p.coins < m.stake) return 'not enough coins'; plan.wager = { sum: m.sum, stake: m.stake }; return null; }
  if (m.type === 'strikeStart') { if (plan.strike) return 'one strike a round'; const c = g.cells[m.cell]; if (!c || c.o === pi || isCap(g, m.cell) >= 0) return 'cannot strike there'; const id = ideal(g, pi, m.cell), cost = strikeCost(id.n); if (p.coins < cost) return 'a strike there costs ' + cost + ' coins';
    p.coins -= cost; plan.strike = { cell: m.cell, state: id.k <= 1 ? 'ready' : 'pending', value: id.value, share: id.share, n: id.n, k: id.k, until: Date.now() + 45000 }; return null; }
  if (m.type === 'strikeDone') { const s = plan.strike; if (!s || s.state !== 'pending') return 'no strike pending'; const want = PF.factor(s.value).join(','), got = (m.left || []).slice().sort((a, b) => a - b).join(',');
    s.state = want === got && Date.now() <= s.until + 3000 ? 'ready' : 'failed'; return null; }
  if (m.type === 'strikeFail') { if (plan.strike && plan.strike.state === 'pending') plan.strike.state = 'failed'; return null; }
  if (m.type === 'offer') { const to = g.players.findIndex(q => q.id === m.to); if (to < 0 || to === pi || !g.players[to].alive) return 'no such player';
    const o = { id: g.offerId++, from: pi, to, giveCoins: Math.max(0, m.giveCoins | 0), wantCoins: Math.max(0, m.wantCoins | 0), giveCell: m.giveCell >= 0 ? m.giveCell : -1, wantCell: m.wantCell >= 0 ? m.wantCell : -1 };
    const e = offerError(g, o); if (e) return e; if (!o.giveCoins && !o.wantCoins && o.giveCell < 0 && o.wantCell < 0) return 'an empty offer'; g.offers = g.offers.filter(x => !(x.from === pi && x.to === to)); g.offers.push(o);
    if (g.players[to].bot && !o.wantCoins && o.wantCell < 0) acceptOffer(g, o); return null; }
  if (m.type === 'answer') { const o = g.offers.find(x => x.id === m.id); if (!o || (o.to !== pi && o.from !== pi)) return 'no such offer'; if (m.accept && o.to === pi) { const e = offerError(g, o); if (e) { g.offers = g.offers.filter(x => x !== o); return e; } acceptOffer(g, o); } else g.offers = g.offers.filter(x => x !== o); return null; }
  return 'unknown action';
}
function offerError(g, o) { const a = g.players[o.from], b = g.players[o.to]; if (a.coins < o.giveCoins) return 'the offerer lacks the coins'; if (b.coins < o.wantCoins) return 'the other side lacks the coins';
  if (o.giveCell >= 0 && (!g.cells[o.giveCell] || g.cells[o.giveCell].o !== o.from || a.cap === o.giveCell)) return 'that tile cannot be given'; if (o.wantCell >= 0 && (!g.cells[o.wantCell] || g.cells[o.wantCell].o !== o.to || b.cap === o.wantCell)) return 'that tile cannot be asked for'; return null; }
function acceptOffer(g, o) { const a = g.players[o.from], b = g.players[o.to]; a.coins += o.wantCoins - o.giveCoins; b.coins += o.giveCoins - o.wantCoins; if (o.giveCell >= 0) g.cells[o.giveCell].o = o.to; if (o.wantCell >= 0) g.cells[o.wantCell].o = o.from;
  g.offers = g.offers.filter(x => x !== o && x.giveCell !== o.giveCell && x.wantCell !== o.wantCell || (x !== o && o.giveCell < 0 && o.wantCell < 0));
  [o.from, o.to].forEach(pi => { const r = checkOrders(g, pi, g.plans[pi].orders.filter(q => g.cells[q.type === 'brace' ? q.cell : q.from].o === pi)); g.plans[pi].orders = typeof r === 'string' ? [] : r; });
  g.trades = (g.trades || 0) + 1; }

// ---- the round's resolution ----
function resolve(g) {
  const n = g.W * g.H, S = allSupply(g), log = [], tiles = tilesOf(g), commit = new Array(n).fill(0), braced = new Array(n).fill(false);
  let pushes = [];
  g.players.forEach((p, pi) => { if (!p.alive) return; for (const o of g.plans[pi].orders) { if (o.type === 'brace') { if (g.cells[o.cell].o === pi) braced[o.cell] = true; continue; } if (g.cells[o.from].o !== pi) continue; const to = nb(g, o.from, o.dir); if (to < 0 || g.cells[to].o === pi) continue; const P = o.frac * S[o.from]; if (!(P > 0)) continue; if (p.cap !== o.from) commit[o.from] += o.frac;
    const same = pushes.find(q => q.from === o.from && q.dir === o.dir); if (same) same.P += P; else pushes.push({ p: pi, from: o.from, dir: o.dir, to, P }); } });
  // the press of every tile: what was not sent out, doubled under a brace
  const N0 = pressAll(g, S), N = g.cells.map((c, i) => c.o < 0 ? N0[i] : N0[i] * (1 - Math.min(1, commit[i])) * (braced[i] ? 2 : 1));
  // head-on pushes along one edge cancel each other first
  for (const a of pushes) { const b = pushes.find(q => q.from === a.to && q.to === a.from && q.p !== a.p); if (b && a.P > 0 && b.P > 0 && a.from < b.from) { const m = Math.min(a.P, b.P); log.push({ k: 'headon', a: a.p, b: b.p, from: a.from, to: a.to, Pa: a.P, Pb: b.P }); a.P -= m; b.P -= m; } }
  pushes = pushes.filter(q => q.P > 1e-9);
  // several pushes into one tile: one player's add up; between players the largest goes through
  const groups = new Map(); for (const q of pushes) { if (!groups.has(q.to)) groups.set(q.to, new Map()); const m = groups.get(q.to), e = m.get(q.p) || { p: q.p, P: 0, best: 0, dir: 0, from: 0, froms: [] }; e.P += q.P; e.froms.push(q.from); if (q.P > e.best) { e.best = q.P; e.dir = q.dir; e.from = q.from; } m.set(q.p, e); }
  const attempts = [];
  for (const [to, m] of groups) { const list = [...m.values()].sort((a, b) => b.P - a.P), tie = list[1] && Math.abs(list[1].P - list[0].P) < 1e-9; list.forEach((e, i) => { if (i === 0 && !tie) attempts.push(Object.assign({ to }, e)); else log.push({ k: 'push', p: e.p, from: e.from, froms: e.froms, dir: e.dir, to, P: e.P, N: N[to], t: g.cells[to].t, res: tie && i < 2 ? 'deadlock' : 'outpushed', path: [] }); }); }
  attempts.sort((a, b) => b.P - a.P);
  const taken = new Set(), fallen = [];
  for (const a of attempts) { const ev = { k: 'push', p: a.p, from: a.from, froms: a.froms, dir: a.dir, to: a.to, P: a.P, N: N[a.to], t: g.cells[a.to].t, res: 'hold', path: [] }; log.push(ev);
    if (taken.has(a.to) || g.cells[a.to].o === a.p) { ev.res = 'late'; continue; }
    let cur = a.to, P = a.P; if (!(P > PF.SPECIES[g.cells[cur].t].ms * N[cur] + 1e-9)) continue; ev.res = 'break';
    for (;;) { const cell = g.cells[cur], cp = isCap(g, cur); ev.path.push({ c: cur, prev: cell.o }); cell.o = a.p; taken.add(cur); P -= PF.SPECIES[cell.t].mk * N[cur];
      if (cp >= 0 && cp !== a.p) { fallen.push({ who: cp, by: a.p }); g.players[cp].alive = false; break; }
      const next = nb(g, cur, a.dir); if (next < 0 || g.cells[next].o === a.p || taken.has(next) || isCap(g, next) >= 0) break; if (!(P > PF.SPECIES[g.cells[next].t].ms * N[next] + 1e-9)) break; cur = next; }
    ev.left = Math.max(0, P); }
  // strikes: the explicit coefficient, dropped on a tile
  g.players.forEach((p, pi) => { const s = g.plans[pi].strike; if (!s || !p.alive && !fallen.some(f => f.who === pi)) return; if (!p.alive) return; const ev = { k: 'strike', p: pi, to: s.cell, P: s.share, count: s.value, N: N[s.cell], t: g.cells[s.cell].t, res: s.state === 'ready' ? 'hold' : 'miss', prev: g.cells[s.cell].o }; log.push(ev); if (s.state !== 'ready') return;
    if (taken.has(s.cell) || g.cells[s.cell].o === pi || isCap(g, s.cell) >= 0) { ev.res = 'late'; return; } if (s.share > PF.SPECIES[g.cells[s.cell].t].ms * N[s.cell] + 1e-9) { ev.res = 'break'; g.cells[s.cell].o = pi; taken.add(s.cell); } });
  for (const f of fallen) { const lost = []; g.cells.forEach((c, i) => { if (c.o === f.who) { c.o = -1; lost.push(i); } }); g.players[f.by].coins += g.players[f.who].coins; log.push({ k: 'fall', who: f.who, by: f.by, coins: g.players[f.who].coins, cells: lost }); g.players[f.who].coins = 0; }
  // tiles with no supply path left go back to no one
  const S2 = allSupply(g), stranded = []; g.cells.forEach((c, i) => { if (c.o >= 0 && !(S2[i] > 0)) { stranded.push({ c: i, prev: c.o }); c.o = -1; } }); if (stranded.length) log.push({ k: 'stranded', cells: stranded });
  // dice and wagers
  const dice = [1 + rnd(6), 1 + rnd(6), 1 + rnd(6)], sum = dice[0] + dice[1] + dice[2], pays = [];
  g.players.forEach((p, pi) => { const w = g.plans[pi].wager; if (!w || !p.alive || p.coins < w.stake) return; const win = w.sum === sum ? w.stake * PF.dicePay(sum) : -w.stake; p.coins += win; pays.push({ p: pi, sum: w.sum, stake: w.stake, win }); });
  log.push({ k: 'dice', dice, sum, pays });
  // income: base, deeds held, deeds determined, relations complete; a determined deed in another's hands pays rent
  const inc = []; g.players.forEach((p, pi) => { if (!p.alive) return; const held = heldDeeds(g, pi), det = [...PF.determine(held)], rel = PF.complete(held).length; let rent = 0, free = 0;
    for (const d of det) { const cell = g.cells.find(c => c.d === d); if (!cell) continue; if (cell.o < 0) free++; else if (cell.o !== pi && g.players[cell.o].coins > 0) { g.players[cell.o].coins--; rent++; } }
    const total = 2 + held.length + free + 2 * rel + rent; p.coins += total; inc.push({ p: pi, base: 2, deeds: held.length, determined: free, relations: 2 * rel, rent, total }); });
  log.push({ k: 'income', inc });
  g.round++; g.offers = []; g.plans = g.players.map(() => freshPlan()); g.seq++; g.last = { seq: g.seq, round: g.round - 1, log };
  const alive = g.players.map((p, i) => i).filter(i => g.players[i].alive);
  if (alive.length <= 1 || g.round > g.maxRounds) { const rank = alive.slice().sort((a, b) => score(g, b) - score(g, a) || g.players[b].coins - g.players[a].coins); g.over = { winner: rank.length ? rank[0] : -1, by: alive.length <= 1 ? 'capital' : 'score', scores: g.players.map((p, i) => score(g, i)) }; }
  return log;
}

// what one player may see
function view(g, pi) {
  const S = allSupply(g), tiles = tilesOf(g);
  return { W: g.W, H: g.H, round: g.round, maxRounds: g.maxRounds, o: g.cells.map(c => c.o), t: g.cells.map(c => c.t), d: g.cells.map(c => c.d), S, C: allCounts(g), N: pressAll(g, S),
    players: g.players.map((p, i) => ({ id: p.id, name: p.name, bot: p.bot, corner: p.corner, color: p.color, coins: p.coins, alive: p.alive, cap: p.cap, tiles: tiles[i], score: score(g, i), ready: g.plans[i].ready || p.bot || !p.alive })),
    me: pi, plan: pi >= 0 ? g.plans[pi] : null, budget: pi >= 0 ? budget(g, pi) : 0, offers: g.offers.filter(o => o.from === pi || o.to === pi), last: g.last, over: g.over };
}

// ---- a simple bot ----
function botPlan(g, pi) {
  const me = g.players[pi]; if (!me.alive) return; const S = allSupply(g), N0 = pressAll(g, S), plan = g.plans[pi], cands = [];
  const pressOf = t => N0[t];
  g.cells.forEach((c, i) => { if (c.o !== pi || !(S[i] > 0)) return; const hot = [0, 1, 2, 3].some(d => { const t = nb(g, i, d); return t >= 0 && g.cells[t].o >= 0 && g.cells[t].o !== pi; });
    for (let d = 0; d < 4; d++) { const t = nb(g, i, d); if (t < 0 || g.cells[t].o === pi) continue; const sp = PF.SPECIES[g.cells[t].t], Nt = pressOf(t); let frac = 1; if (hot && 0.75 * S[i] > sp.ms * Nt * 1.1) frac = 0.75; let P = frac * S[i]; if (!(P > sp.ms * Nt * 1.05)) continue;
      let len = 0, cur = t; while (cur >= 0 && g.cells[cur].o !== pi && (len === 0 || isCap(g, cur) < 0) && P > PF.SPECIES[g.cells[cur].t].ms * pressOf(cur)) { len++; P -= PF.SPECIES[g.cells[cur].t].mk * pressOf(cur); cur = nb(g, cur, d); }
      // what the tile would hold once taken: the sum of my tiles that feed it. A tile fed from both sides fattens the wedge; one with no feeder is stranded at once.
      const o = g.cells[t].o, q = PF.CORNERS[me.corner], fa = t - q[2], fb = t - q[3] * g.W, okA = (t % g.W) !== (q[0] ? g.W - 1 : 0) && g.cells[fa] && g.cells[fa].o === pi, okB = Math.floor(t / g.W) !== (q[1] ? g.H - 1 : 0) && g.cells[fb] && g.cells[fb].o === pi, Sn = (okA ? S[fa] : 0) + (okB ? S[fb] : 0);
      if (!(Sn > 0) && !(o >= 0 && isCap(g, t) >= 0)) continue;
      cands.push({ from: i, dir: d, frac, t, val: len * 0.4 + (okA && okB ? 3 : 0) + Sn / 12 + (g.cells[t].d ? 4 : 0) + (o >= 0 ? 2 : 0) + (o >= 0 && isCap(g, t) >= 0 ? 1000 : 0) + Math.random() }); } });
  cands.sort((a, b) => b.val - a.val); const orders = [], usedFrom = new Set(), usedTo = new Set(), max = budget(g, pi);
  // a brace where an enemy neighbor could break in on something worth keeping
  let brace = -1, bv = 0; g.cells.forEach((c, i) => { if (c.o !== pi) return; const threat = Math.max(0, ...[0, 1, 2, 3].map(d => { const t = nb(g, i, d); return t >= 0 && g.cells[t].o >= 0 && g.cells[t].o !== pi ? S[t] : 0; })); const mine = N0[i]; if (threat > PF.SPECIES[c.t].ms * mine) { const v = (me.cap === i ? 50 : 0) + (c.d ? 5 : 0) + S[i] / 10 + 1; if (v > bv) { bv = v; brace = i; } } });
  if (brace >= 0 && bv > 2 && Math.random() < 0.7) { orders.push({ type: 'brace', cell: brace }); usedFrom.add(brace); }
  for (const c of cands) { if (orders.length >= max) break; if (usedFrom.has(c.from) || usedTo.has(c.t)) continue; usedFrom.add(c.from); usedTo.add(c.t); orders.push({ type: 'push', from: c.from, dir: c.dir, frac: c.frac }); }
  const r = checkOrders(g, pi, orders); plan.orders = typeof r === 'string' ? [] : r;
  if (!plan.strike && Math.random() < 0.35) { let best = -1, bs = 0; g.cells.forEach((c, i) => { if (c.o < 0 || c.o === pi || isCap(g, i) >= 0) return; const adj = [0, 1, 2, 3].some(d => { const t = nb(g, i, d); return t >= 0 && g.cells[t].o === pi && S[t] > 0; }); if (!adj) return; const id = ideal(g, pi, i); if (me.coins < strikeCost(id.n) + 3 || !(id.share > PF.SPECIES[c.t].ms * N0[i] * 1.1)) return; if (S[i] > bs) { bs = S[i]; best = i; } });
    if (best >= 0) { const id = ideal(g, pi, best); me.coins -= strikeCost(id.n); plan.strike = { cell: best, state: 'ready', value: id.value, share: id.share, n: id.n, k: id.k, until: 0 }; } }
  plan.ready = true;
}

module.exports = { allCounts, pressAll, newGame, act, resolve, view, botPlan, allSupply, budget, ideal, score, strikeCost, nb, tilesOf, DIRS };
