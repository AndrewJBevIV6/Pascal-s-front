// The double pestle, after the friction exposition of the Curriculum Tree: two pestle-like bodies meeting face to face on an axis that
// leans top-forward, so the plane of the interface shows as an ellipse. Here it is a control and a replay figure: the push arrow lies in
// the plane of the interface, the halo behind is blue while traction holds and orange once it is broken, with a flash at the break.
(function () {
  const NS = 'http://www.w3.org/2000/svg'; let PN = 0;
  const S = (tag, at, txt) => { const e = document.createElementNS(NS, tag); for (const a in at || {}) e.setAttribute(a, at[a]); if (txt != null) e.textContent = txt; return e; };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), tone = (h, f) => 'rgb(' + rgb(h).map(c => Math.round(f < 0 ? c * (1 + f) : c + (255 - c) * f)).join(',') + ')';
  window.Pestle = function () {
    const id = 'pes' + (++PN), W = 320, H = 236, cx = 160, cy = 132, SC = 0.74, k = 0.38, vs = 0.925, R = 62 * SC, RI = 64, COLP = 'hsl(40 96% 44%)', COLS = 'hsl(215 58% 46%)', COLK = 'hsl(20 74% 47%)';
    const sc = P => P.map(p => [p[0] * SC, p[1] * SC]), PU = sc([[0, 62], [7, 62], [12, 59], [20, 47], [30, 34], [42, 25], [60, 20], [90, 18], [98, 20], [106, 25], [113, 24], [118, 18], [121, 9], [122, 0]]), PL = sc([[0, 62], [7, 62], [12, 59], [20, 47], [30, 34], [42, 26], [58, 22], [78, 21], [86, 24], [93, 26], [98, 22], [101, 12], [102, 0]]);
    const rad = (P, h) => { let i = 1; while (i < P.length - 1 && h > P[i][0]) i++; const p1 = P[i - 1], p2 = P[i], t = Math.max(0, Math.min(1, (h - p1[0]) / (p2[0] - p1[0]))), u = t * t * (3 - 2 * t); return p1[1] + (p2[1] - p1[1]) * u; };
    const svg = S('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'pestle' }), defs = S('defs'); svg.append(defs);
    const grad = gid => { const g = S('linearGradient', { id: gid, gradientUnits: 'userSpaceOnUse', x1: -R, x2: R, y1: 0, y2: 0 }), st = [0, 0.3, 0.56, 1].map(o => { const s = S('stop', { offset: o }); g.append(s); return s; }); defs.append(g); return c => [-0.42, 0.3, 0, -0.5].forEach((f, i) => st[i].setAttribute('stop-color', tone(c, f))); };
    const body = (P, dir, gid) => { const g = S('g'), Ht = P[P.length - 1][0], hs = []; for (let h = 0; h <= Ht; h += 1.5) hs.push(h); if (dir > 0) hs.reverse();
      hs.forEach(h => { const r = rad(P, h), dr = (rad(P, h + 1) - rad(P, Math.max(0, h - 1))) / 2, at = { cx: 0, cy: (dir * h * vs).toFixed(1), rx: r.toFixed(1), ry: (r * k).toFixed(1) }, sh = Math.max(0, Math.min(0.42, -dr * 0.3)); if (r < 0.6) return; g.append(S('ellipse', Object.assign({ fill: 'url(#' + gid + ')' }, at))); if (sh > 0.02) g.append(S('ellipse', Object.assign({ fill: dir < 0 ? '#fff' : '#000', opacity: (dir < 0 ? sh : sh * 0.8).toFixed(2) }, at))); });
      const rim = S('ellipse', { cx: 0, cy: 0, rx: R, ry: (R * k).toFixed(1), fill: dir > 0 ? '#fff' : 'none', 'fill-opacity': 0.2, stroke: 'rgb(40 30 15 / .5)', 'stroke-width': 1.1 }); if (dir > 0) g.append(rim); else g.insertBefore(rim, g.firstChild); return g; };
    const halo = (hid, col, op) => { const g = S('radialGradient', { id: id + hid }); [[0, op], [0.6, op * 0.55], [1, 0]].forEach(q => g.append(S('stop', { offset: q[0], 'stop-color': col, 'stop-opacity': q[1] }))); defs.append(g); return S('ellipse', { cx: cx, cy: cy - 12, rx: 156, ry: 112, fill: 'url(#' + id + hid + ')', opacity: 0, style: 'transition: opacity .25s' }); };
    const colU = grad(id + 'u'), colL = grad(id + 'l'), lower = body(PL, 1, id + 'l'), upper = body(PU, -1, id + 'u'), hS = halo('hs', COLS, 0.34), hK = halo('hk', COLK, 0.4), hF = halo('hf', 'hsl(46 100% 62%)', 0.9);
    const ring = S('g'), aP = S('path', { fill: COLP }), stT = S('text', { class: 'pesstate', x: 8, y: 18 }), marks = S('g'), spd = S('g', { opacity: 0 });
    [0, 1, 2].forEach(i => spd.append(S('line', { class: 'pesspeed' })));
    lower.setAttribute('transform', 'translate(' + cx + ',' + cy + ')'); upper.setAttribute('transform', 'translate(' + cx + ',' + cy + ')');
    svg.append(hS, hK, hF, lower, ring, aP, upper, spd, marks, stT);
    // an arrow in the plane of the interface, pointing inward, its tip at radius r0 and azimuth phi
    const arrow = (phi, r0, len, w, hw) => { const c = Math.cos(phi), s = Math.sin(phi), hd = Math.min(15, len * 0.62), P = (r, o) => (cx + r * c - o * s).toFixed(1) + ',' + (cy + (r * s + o * c) * k).toFixed(1); return 'M' + [P(r0 + len, w), P(r0 + hd, w), P(r0 + hd, hw), P(r0, 0), P(r0 + hd, -hw), P(r0 + hd, -w), P(r0 + len, -w)].join('L') + 'Z'; };
    const dirs = [0, 1, 2, 3].map(d => { const p = S('path', { class: 'pesring' }); ring.append(p); const phi = d * Math.PI / 2; p.setAttribute('d', arrow(phi + Math.PI, 52, 16, 3, 7)); return p; });
    const labs = [0, 1, 2, 3].map(d => { const phi = d * Math.PI / 2, x = cx + 132 * Math.cos(phi), y = cy + 150 * Math.sin(phi) * k + 4, t = S('text', { class: 'peslab', x: Math.max(40, Math.min(W - 40, x)).toFixed(0), y: y.toFixed(0), 'text-anchor': 'middle' }); marks.append(t); return t; });
    let lean = [0, 0], target = [0, 0], raf = 0, lastState = '';
    const tick = () => { raf = 0; lean[0] += (target[0] - lean[0]) * 0.18; lean[1] += (target[1] - lean[1]) * 0.18; upper.setAttribute('transform', 'translate(' + (cx + lean[0]).toFixed(1) + ',' + (cy + lean[1] * k).toFixed(1) + ')'); if (Math.hypot(target[0] - lean[0], target[1] - lean[1]) > 0.2) raf = requestAnimationFrame(tick); };
    const api = { el: svg, W, H, cx, cy, k,
      colors(top, bot) { colU(top || '#bdb5a6'); colL(bot || top || '#bdb5a6'); },
      // labels around the ring, one per direction (a string, or null to dim that direction)
      targets(list) { list.forEach((t, d) => { labs[d].textContent = t || ''; dirs[d].setAttribute('opacity', t == null ? 0.08 : 0.4); }); },
      // dir: which way the push goes (0 east, 1 south, 2 west, 3 north, in the plane); mag 0..1; state '', 's' holding, 'k' sliding
      push(dir, mag, state, lines) { const on = dir >= 0 && mag > 0, phi = dir * Math.PI / 2;
        if (on) { aP.setAttribute('d', arrow(phi + Math.PI, 30, 22 + 78 * mag, 4 + 3 * mag, 10 + 4 * mag)); aP.setAttribute('opacity', 0.55 + 0.45 * mag); aP.style.filter = 'drop-shadow(0 0 ' + (2 + 5 * mag).toFixed(1) + 'px ' + COLP + ')'; } else aP.setAttribute('opacity', 0);
        hS.setAttribute('opacity', state === 's' ? 1 : 0); hK.setAttribute('opacity', state === 'k' ? 1 : 0); if (state === 'k' && lastState !== 'k' && hF.animate) hF.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 560, easing: 'ease-out' }); lastState = state;
        target = state === 'k' && on ? [Math.cos(phi) * 26, Math.sin(phi) * 26] : [0, 0]; if (!raf) raf = requestAnimationFrame(tick);
        stT.replaceChildren.apply(stT, (lines || []).map((s, i) => S('tspan', { x: 8, dy: i ? 17 : 0 }, s))); stT.setAttribute('fill', state === 'k' ? COLK : state === 's' ? COLS : '#8a7d62');
        // the speed mark: three close lines of unequal lengths on the trailing side
        if (state === 'k' && on) { const b = phi + Math.PI, ux = Math.cos(b), uy = Math.sin(b) * k, dl = Math.hypot(ux, uy) || 1, x0 = cx + target[0] + (R + 12) * Math.cos(b), y0 = cy + (target[1] + (R + 12) * Math.sin(b)) * k - 44; [...spd.children].forEach((ln, i) => { const o = (i - 1) * 6.5, L = [20, 12, 16][i]; ln.setAttribute('x1', (x0 - uy / dl * o).toFixed(1)); ln.setAttribute('y1', (y0 + ux / dl * o).toFixed(1)); ln.setAttribute('x2', (x0 - uy / dl * o + ux / dl * L).toFixed(1)); ln.setAttribute('y2', (y0 + ux / dl * o + uy / dl * L).toFixed(1)); }); spd.setAttribute('opacity', 0.85); } else spd.setAttribute('opacity', 0); },
      // a pointer position on the figure, read as polar coordinates in the plane of the interface: which direction, how far out (0..1)
      read(ev) { const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * W - cx, y = ((ev.clientY - r.top) / r.height * H - cy) / k * 0.62, d = Math.hypot(x, y), a = Math.atan2(y, x); return { dir: ((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4, r: Math.min(1, d / 120) }; } };
    api.colors(); return api;
  };
})();
