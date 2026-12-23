// end-to-end over HTTP: two accounts, a room, a trade, an explicit strike, forced rounds to the end
const PF = require('../shared'); const B = 'http://localhost:3111';
const mk = () => { let ck = ''; return async (p, body) => { const r = await fetch(B + p, body === undefined ? { headers: { cookie: ck } } : { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: ck }, body: JSON.stringify(body) }); const sc = r.headers.get('set-cookie'); if (sc) ck = sc.split(';')[0]; const j = await r.json().catch(() => ({})); return { s: r.status, j }; }; };
const state = async (c, code) => { const r = await fetch(B + '/api/rooms/' + code + '/events', { headers: { cookie: c.ck } }); };
(async () => {
  const A = mk(), Bb = mk(), s = Math.floor(Math.random() * 1e6), ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok  ', m); };
  ok((await A('/api/signup', { username: 'x' + s, password: 'short' })).s === 400, 'short password refused');
  ok((await A('/api/signup', { username: 'x' + s, password: 'longenough' })).s === 200, 'sign up');
  ok((await Bb('/api/signup', { username: 'X' + s, password: 'longenough' })).s === 409, 'same name in another case refused');
  ok((await Bb('/api/signup', { username: 'y' + s, password: 'longenough' })).s === 200, 'second sign up');
  ok((await mk()('/api/login', { username: 'x' + s, password: 'wrong!!' })).s === 401, 'wrong password refused');
  ok((await mk()('/api/rooms', {})).s === 401, 'rooms need a sign-in');
  const code = (await A('/api/rooms', {})).j.code; ok(/^[A-Z]{4}$/.test(code), 'room ' + code);
  ok((await Bb('/api/rooms/' + code + '/join', {})).s === 200, 'join');
  const act = (c, m) => c('/api/rooms/' + code + '/act', m);
  ok((await act(Bb, { type: 'start' })).s === 400, 'only the host starts');
  await act(A, { type: 'settings', size: 7, rounds: 12, timer: 0 }); ok((await act(A, { type: 'start' })).s === 200, 'start');
  // read one snapshot off the event stream
  const snap = async c => { const ctl = new AbortController(); let ck; await c('/api/me').then(() => {}); const r = await c.raw(ctl); const rd = r.body.getReader(); let buf = ''; for (;;) { const { value } = await rd.read(); buf += Buffer.from(value).toString(); const m = /data: (.*)\n\n/.exec(buf); if (m) { ctl.abort(); return JSON.parse(m[1]); } } };
  const withRaw = c => { c.raw = async ctl => { const r0 = await c('/api/me'); return fetch(B + '/api/rooms/' + code + '/events', { headers: { cookie: c.cookie() }, signal: ctl.signal }); }; return c; };
  // (cookies are closed over; rebuild small clients that expose them)
  const mk2 = async (name) => { let ck = ''; const r = await fetch(B + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, password: 'longenough' }) }); ck = r.headers.get('set-cookie').split(';')[0]; const get = async () => { const ctl = new AbortController(), rr = await fetch(B + '/api/rooms/' + code + '/events', { headers: { cookie: ck }, signal: ctl.signal }), rd = rr.body.getReader(); let buf = ''; for (;;) { const { value } = await rd.read(); buf += Buffer.from(value).toString(); const m = /data: (.*)\n\n/.exec(buf); if (m) { ctl.abort(); return JSON.parse(m[1]); } } }; const post = async m => { const q = await fetch(B + '/api/rooms/' + code + '/act', { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: ck }, body: JSON.stringify(m) }); return { s: q.status, j: await q.json() }; }; return { get, post }; };
  const a = await mk2('x' + s), b = await mk2('y' + s); let st = await a.get(); ok(st.game && st.game.me === 0 && st.game.plan.orders.length === 0, 'snapshot for player 0'); ok((await b.get()).game.me === 1, 'snapshot for player 1');
  ok((await a.post({ type: 'orders', orders: [{ type: 'push', from: 0, dir: 0, frac: 0.5 }, { type: 'push', from: 0, dir: 1, frac: 0.5 }] })).s === 200, 'orders accepted');
  ok((await a.post({ type: 'orders', orders: [{ type: 'push', from: 0, dir: 0, frac: 1 }, { type: 'push', from: 0, dir: 1, frac: 0.5 }] })).s === 400, 'more than the tile holds refused');
  ok((await a.post({ type: 'orders', orders: [{ type: 'push', from: 48, dir: 2, frac: 1 }] })).s === 400, 'pushing from another player\'s tile refused');
  ok((await b.post({ type: 'offer', to: 'x' + s, giveCoins: 2, wantCoins: 0 })).s === 200, 'offer'); st = await a.get(); ok(st.game.offers.length === 1, 'offer seen'); ok((await a.post({ type: 'answer', id: st.game.offers[0].id, accept: true })).s === 200, 'accept'); st = await a.get(); ok(st.game.players[0].coins === 7 && st.game.players[1].coins === 3, 'coins moved 2');
  // an explicit strike on view tile (2,2) of player 0: C(4,2) = 6 = 2 * 3
  const cell = 2 * 7 + 2; ok((await a.post({ type: 'strikeStart', cell })).s === 200, 'strike started'); st = await a.get(); ok(st.game.plan.strike.state === 'pending' && st.game.plan.strike.value === 6 && st.game.players[0].coins === 3, 'strike pending, 4 coins paid');
  ok((await a.post({ type: 'strikeDone', left: [3, 2] })).s === 200, 'strike answer sent'); st = await a.get(); ok(st.game.plan.strike.state === 'ready', 'right answer makes it ready');
  await a.post({ type: 'ready', ready: true }); st = await a.get(); ok(st.game.round === 1, 'waits for the other player'); await b.post({ type: 'ready', ready: true }); await new Promise(r => setTimeout(r, 500)); st = await a.get(); ok(st.game.round === 2, 'both ready resolves the round');
  const ev = st.game.last.log.find(e => e.k === 'strike'); ok(ev && ev.res === 'break', 'strike of 37.5 broke the neutral tile'); ok(st.game.o[cell] === -1, 'struck tile had no supply path and went back to no one'); ok(st.game.o[1] === 0 && st.game.o[7] === 0 && Math.abs(st.game.S[1] - 50) < 1e-9, 'pushes took both root tiles, each holding 50');
  for (let i = 0; i < 12 && !st.game.over; i++) { await a.post({ type: 'force' }); await new Promise(r => setTimeout(r, 150)); st = await a.get(); }
  ok(st.game.over && st.game.over.by === 'score', 'game ends by score after 12 rounds: ' + JSON.stringify(st.game.over.scores));
  const me = await (await fetch(B + '/api/leaders')).json(); ok(me.leaders.some(l => l.name === 'x' + s || l.name === 'y' + s), 'win recorded on the leaderboard');
})();
