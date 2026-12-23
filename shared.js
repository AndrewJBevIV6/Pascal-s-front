// Shared by the server and the page: the arithmetic of Pascal's plane, the friction species, the variable-table deeds.
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.PF = f(); })(typeof self !== 'undefined' ? self : this, function () {
  const binom = (n, k) => { if (k < 0 || k > n) return 0; k = Math.min(k, n - k); let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return Math.round(r); };
  const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31];
  // prime factorization as a list of primes with repetition, e.g. 12 -> [2, 2, 3]
  const factor = n => { const out = []; for (const p of PRIMES) while (n % p === 0 && n > 1) { out.push(p); n /= p; } if (n > 1) out.push(n); return out; };
  // the explicit form of C(n, k): numerator cards n .. n-k+1, denominator cards k .. 1 (k taken as the smaller class)
  const explicit = (n, k) => { k = Math.min(k, n - k); const num = [], den = []; for (let i = 0; i < k; i++) num.push(n - i); for (let i = k; i >= 2; i--) den.push(i); return { n, k, num, den, value: binom(n, k) }; };

  // Material interfaces, with representative coefficients (static, kinetic) as in the friction palette.
  const SPECIES = [
    { id: 'wood', name: 'wood on wood', ms: 0.4, mk: 0.2, col: '#b17b43', col2: '#c89a5e' },
    { id: 'steel', name: 'steel on steel', ms: 0.74, mk: 0.57, col: '#8f9cab', col2: '#a9b4c0' },
    { id: 'ice', name: 'ice on ice', ms: 0.1, mk: 0.03, col: '#c2dff2', col2: '#dceefa' },
    { id: 'glass', name: 'glass on glass', ms: 0.94, mk: 0.4, col: '#9fd0da', col2: '#bfe3ea' },
    { id: 'rubber', name: 'rubber on concrete', ms: 1.0, mk: 0.8, col: '#3a3a40', col2: '#a5a39a' }
  ];

  // The variable table as a cube: eight quantities at the corners, and each edge a relation through one of three scale factors.
  const DEEDS = {
    v: { sym: 'v', name: 'path velocity', kind: 'q' }, a: { sym: 'a', name: 'path acceleration', kind: 'q' },
    p: { sym: 'p', name: 'momentum', kind: 'q' }, F: { sym: 'F', name: 'force', kind: 'q' },
    w: { sym: 'ω', name: 'angular velocity', kind: 'q' }, al: { sym: 'α', name: 'angular acceleration', kind: 'q' },
    L: { sym: 'L', name: 'angular momentum', kind: 'q' }, tau: { sym: 'τ', name: 'torque', kind: 'q' },
    m: { sym: 'm · I', name: 'inertia factor', kind: 'f' }, t: { sym: 'Δt', name: 'time duration factor', kind: 'f' }, r: { sym: 'r', name: 'radius', kind: 'f' }
  };
  const RELATIONS = [
    ['p', 'v', 'm', 'p = m v'], ['F', 'a', 'm', 'F = m a'], ['L', 'w', 'm', 'L = I ω'], ['tau', 'al', 'm', 'τ = I α'],
    ['v', 'a', 't', 'Δv = a Δt'], ['p', 'F', 't', 'Δp = F Δt'], ['w', 'al', 't', 'Δω = α Δt'], ['L', 'tau', 't', 'ΔL = τ Δt'],
    ['v', 'w', 'r', 'v = ω r'], ['a', 'al', 'r', 'a = α r'], ['tau', 'F', 'r', 'τ = F r'], ['L', 'p', 'r', 'L = p r']
  ];
  // Known deeds determine others: any relation with two of its three in hand gives the third. Returns the determined set (not held).
  const determine = held => { const have = new Set(held), det = new Set(); let more = true; while (more) { more = false; for (const [x, y, z] of RELATIONS) { const tri = [x, y, z], miss = tri.filter(d => !have.has(d)); if (miss.length === 1) { have.add(miss[0]); det.add(miss[0]); more = true; } } } return det; };
  const complete = held => { const h = new Set(held); return RELATIONS.filter(r => h.has(r[0]) && h.has(r[1]) && h.has(r[2])); };

  // number of ways three dice give a sum: a triangular number, less the count that overshoots a die's range
  const diceWays = s => { let w = 0; for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) { const c = s - a - b; if (c >= 1 && c <= 6) w++; } return w; };
  const dicePay = s => Math.min(36, Math.floor(216 / Math.max(1, diceWays(s))));

  const CORNERS = [[0, 0, 1, 1], [1, 1, -1, -1], [1, 0, -1, 1], [0, 1, 1, -1]]; // which corner, and the forward directions from it
  const frame = (W, H, corner, x, y) => { const q = CORNERS[corner], cx = q[0] ? W - 1 : 0, cy = q[1] ? H - 1 : 0; return [Math.abs(x - cx), Math.abs(y - cy)]; };
  const COLORS = ['#c0392b', '#2c6fb7', '#2e8b57', '#b7791f'];
  const fmt = v => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
  return { binom, PRIMES, factor, explicit, SPECIES, DEEDS, RELATIONS, determine, complete, diceWays, dicePay, CORNERS, frame, COLORS, fmt };
});
