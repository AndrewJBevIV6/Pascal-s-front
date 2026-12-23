// Pascal's Front: one small Node program with no dependencies. Accounts, rooms, and the game clock.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const G = require('./game'), PF = require('./shared');
const PORT = process.env.PORT || 3000, DATA = process.env.DATA_DIR || path.join(__dirname, 'data'), PUB = path.join(__dirname, 'public');
fs.mkdirSync(DATA, { recursive: true });
const load = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch (e) { return d; } };
const users = load('users.json', {}), sessions = load('sessions.json', {});
let dirty = false; const save = () => { dirty = true; };
setInterval(() => { if (!dirty) return; dirty = false; for (const [f, v] of [['users.json', users], ['sessions.json', sessions]]) { const p = path.join(DATA, f); fs.writeFile(p + '.tmp', JSON.stringify(v), e => { if (!e) fs.rename(p + '.tmp', p, () => {}); }); } }, 1500);

const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
const send = (res, code, obj, headers) => { const b = JSON.stringify(obj); res.writeHead(code, Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, headers || {})); res.end(b); };
const body = req => new Promise((ok, no) => { let b = ''; req.on('data', d => { b += d; if (b.length > 20000) { no(new Error('too large')); req.destroy(); } }); req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch (e) { no(e); } }); });
const cookie = req => { const m = /(?:^|;\s*)pf_s=([a-f0-9]+)/.exec(req.headers.cookie || ''); return m ? m[1] : null; };
const who = req => { const t = cookie(req), s = t && sessions[t]; return s && users[s.u] ? s.u : null; };
const setCookie = (req, tok) => 'pf_s=' + tok + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + (tok ? 60 * 60 * 24 * 90 : 0) + (req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '');
const tries = {}; const throttled = ip => { const now = Date.now(), t = (tries[ip] = (tries[ip] || []).filter(x => now - x < 60000)); t.push(now); return t.length > 20; };

// ---- rooms ----
const rooms = new Map();
const code = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; let c; do c = Array.from({ length: 4 }, () => A[crypto.randomInt(A.length)]).join(''); while (rooms.has(c)); return c; };
const BOTS = ['Blaise', 'Jakob', 'Isaac', 'Emmy', 'Abraham', 'Sophie'];
function roomView(r, u) {
  const pi = r.game ? r.game.players.findIndex(p => p.id === u) : -1;
  return { code: r.code, host: r.host, you: u, settings: r.settings, members: r.members.map(m => ({ id: m.id, name: m.name, bot: m.bot, on: m.bot || (r.streams.get(m.id) || new Set()).size > 0 })), deadline: r.deadline, now: Date.now(), game: r.game ? G.view(r.game, pi) : null };
}
function push(r) { for (const [u, set] of r.streams) { const msg = 'data: ' + JSON.stringify(roomView(r, u)) + '\n\n'; for (const res of set) res.write(msg); } r.touched = Date.now(); }
function arm(r, extra) { clearTimeout(r.timer); r.deadline = 0; if (!r.game || r.game.over) return; const t = r.settings.timer; if (t > 0) { r.deadline = Date.now() + (t + (extra || 0)) * 1000; r.timer = setTimeout(() => finish(r), (t + (extra || 0)) * 1000 + 400); } }
function finish(r) {
  const g = r.game; if (!g || g.over) return; clearTimeout(r.timer);
  g.players.forEach((p, i) => { if (p.bot && p.alive) G.botPlan(g, i); });
  const log = G.resolve(g);
  if (g.over) { r.deadline = 0; g.players.forEach((p, i) => { const us = users[p.id]; if (us && !p.bot) { us.games = (us.games || 0) + 1; if (g.over.winner === i) us.wins = (us.wins || 0) + 1; } }); save(); }
  else arm(r, Math.min(20, 2 + log.filter(e => e.k === 'push' || e.k === 'strike').length * 1.1));
  push(r);
}
const allReady = r => r.game.players.every((p, i) => p.bot || !p.alive || r.game.plans[i].ready);
function roomAct(r, u, m) {
  const isHost = r.host === u, g = r.game;
  if (m.type === 'settings' && isHost && !g) { if ([7, 9, 11].includes(m.size)) r.settings.size = m.size; if ([12, 18, 24, 36].includes(m.rounds)) r.settings.rounds = m.rounds; if ([0, 30, 45, 60, 90, 120].includes(m.timer)) r.settings.timer = m.timer; return null; }
  if (m.type === 'addBot' && isHost && !g) { if (r.members.length >= 4) return 'four players at most'; const name = BOTS.find(b => !r.members.some(x => x.name === b)); r.members.push({ id: 'bot:' + name, name, bot: true }); return null; }
  if (m.type === 'kick' && isHost && !g) { r.members = r.members.filter(x => x.id !== m.id || x.id === r.host); return null; }
  if (m.type === 'leave' && !g) { r.members = r.members.filter(x => x.id !== u); if (r.host === u) { const h = r.members.find(x => !x.bot); if (h) r.host = h.id; else { rooms.delete(r.code); return null; } } return null; }
  if (m.type === 'start' && isHost && (!g || g.over)) { if (r.members.length < 2) return 'two players at least (add a bot to play alone)'; r.game = G.newGame(r.members, r.settings); arm(r, 15); return null; }
  if (m.type === 'lobby' && isHost && g && g.over) { r.game = null; r.deadline = 0; return null; }
  if (m.type === 'end' && isHost && g && !g.over) { g.maxRounds = g.round; return null; }
  if (m.type === 'force' && isHost && g && !g.over) { setTimeout(() => { if (r.game === g) finish(r); }, 50); return null; }
  if (!g) return 'the game has not started';
  const pi = g.players.findIndex(p => p.id === u); if (pi < 0) return 'you are watching this game';
  const e = G.act(g, pi, m); if (e) return e;
  if (m.type === 'ready' && allReady(r)) setTimeout(() => { if (r.game === g && !g.over && allReady(r)) finish(r); }, 250);
  return null;
}
setInterval(() => { const now = Date.now(); for (const r of rooms.values()) { if (now - r.touched > 6 * 3600e3) { clearTimeout(r.timer); for (const set of r.streams.values()) for (const res of set) res.end(); rooms.delete(r.code); } else for (const set of r.streams.values()) for (const res of set) res.write(': keep\n\n'); } }, 20000);

// ---- http ----
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2' };
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x'), p = url.pathname, u = who(req), ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0];
    if (p === '/api/me') return send(res, 200, u ? { user: u, name: users[u].name, games: users[u].games || 0, wins: users[u].wins || 0 } : { user: null });
    if (p === '/api/signup' || p === '/api/login') { if (req.method !== 'POST') return send(res, 405, {}); if (throttled(ip)) return send(res, 429, { error: 'Too many tries. Wait a minute.' });
      const b = await body(req), name = String(b.username || '').trim(), key = name.toLowerCase(), pw = String(b.password || '');
      if (p === '/api/signup') { if (!/^[\p{L}\p{N}_ .-]{2,20}$/u.test(name)) return send(res, 400, { error: 'A name takes 2 to 20 letters, digits, spaces, dots, dashes or underscores.' }); if (pw.length < 6 || pw.length > 200) return send(res, 400, { error: 'A password takes at least 6 characters.' }); if (users[key] || key.startsWith('bot:')) return send(res, 409, { error: 'That name is taken.' });
        const salt = crypto.randomBytes(16).toString('hex'); users[key] = { name, salt, hash: hash(pw, salt), created: Date.now(), games: 0, wins: 0 }; }
      else { const us = users[key]; if (!us || !crypto.timingSafeEqual(Buffer.from(hash(pw, us.salt), 'hex'), Buffer.from(us.hash, 'hex'))) return send(res, 401, { error: 'The name or the password is wrong.' }); }
      const tok = crypto.randomBytes(24).toString('hex'); sessions[tok] = { u: key, t: Date.now() }; save(); return send(res, 200, { user: key, name: users[key].name }, { 'Set-Cookie': setCookie(req, tok) }); }
    if (p === '/api/logout') { const t = cookie(req); if (t) { delete sessions[t]; save(); } return send(res, 200, {}, { 'Set-Cookie': setCookie(req, '') }); }
    if (p === '/api/leaders') return send(res, 200, { leaders: Object.values(users).filter(x => x.games).sort((a, b) => (b.wins || 0) - (a.wins || 0) || a.games - b.games).slice(0, 20).map(x => ({ name: x.name, wins: x.wins || 0, games: x.games })) });
    if (p.startsWith('/api/')) {
      if (!u) return send(res, 401, { error: 'Sign in first.' });
      if (p === '/api/rooms' && req.method === 'POST') { const c = code(), r = { code: c, host: u, members: [{ id: u, name: users[u].name, bot: false }], settings: { size: 9, rounds: 18, timer: 60 }, game: null, streams: new Map(), deadline: 0, timer: null, touched: Date.now() }; rooms.set(c, r); return send(res, 200, { code: c }); }
      const m = /^\/api\/rooms\/([A-Za-z]{4})\/(join|events|act)$/.exec(p), r = m && rooms.get(m[1].toUpperCase()); if (!m) return send(res, 404, { error: 'Not found.' }); if (!r) return send(res, 404, { error: 'There is no room with that code.' });
      if (m[2] === 'join') { if (!r.members.some(x => x.id === u)) { if (!r.game && r.members.length < 4) r.members.push({ id: u, name: users[u].name, bot: false }); else if (!r.game) return send(res, 409, { error: 'That room is full.' }); } push(r); return send(res, 200, { code: r.code }); }
      if (m[2] === 'events') { res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' }); if (!r.streams.has(u)) r.streams.set(u, new Set()); r.streams.get(u).add(res); req.on('close', () => { const s = r.streams.get(u); if (s) { s.delete(res); if (!s.size) r.streams.delete(u); } if (rooms.has(r.code)) push(r); }); push(r); return; }
      const b = await body(req), e = roomAct(r, u, b); if (e) return send(res, 400, { error: e }); if (rooms.has(r.code)) push(r); return send(res, 200, {});
    }
    // static files
    let f = p === '/' ? '/index.html' : p; if (f === '/shared.js') f = '/../shared.js'; const file = path.normalize(path.join(PUB, f)); if (!file.startsWith(__dirname)) return send(res, 403, {});
    fs.readFile(file, (err, data) => { if (err) { res.writeHead(404); return res.end('Not found'); } res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': /fonts\.css$/.test(file) ? 'public, max-age=604800' : 'no-cache' }); res.end(data); });
  } catch (e) { try { send(res, 400, { error: 'Bad request.' }); } catch (x) {} }
}).listen(PORT, () => console.log('Pascal\'s Front on port ' + PORT + ', data in ' + DATA));
