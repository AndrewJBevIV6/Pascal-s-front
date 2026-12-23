// Cancellation: the explicit form of a binomial coefficient as cards of prime tiles. Strike a prime above with the same prime below
// until nothing is left below; what stays above is the coefficient. Used by the explicit strike in the game and as a solitaire.
(function () {
  const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  // opts: { n, k, seconds (0 for none), onDone(leftPrimes, ms), onFail() }
  window.Cancellation = function (host, opts) {
    const ex = PF.explicit(opts.n, opts.k), el = h('div', 'cancel'), t0 = Date.now(); let pick = null, done = false, timer = 0;
    const head = h('div', 'cn-head'); head.innerHTML = '<span class="cn-binom"><span>' + ex.n + '</span><span>' + ex.k + '</span></span> <span class="cn-eq">=</span> <span class="cn-word">' + ex.n + '! over ' + ex.k + '! ' + (ex.n - ex.k) + '!, with the ' + (ex.n - ex.k) + '! already struck</span>';
    const clock = h('div', 'cn-clock'), rowsEl = h('div', 'cn-frac'), top = h('div', 'cn-row'), bar = h('div', 'cn-bar'), bot = h('div', 'cn-row'), foot = h('div', 'cn-foot');
    const tiles = { top: [], bot: [] };
    const card = (num, side) => { const c = h('div', 'cn-card'), nEl = h('div', 'cn-num', String(num)), ps = h('div', 'cn-primes'); c.append(nEl, ps);
      PF.factor(num).forEach(p => { const b = h('button', 'cn-prime', String(p)); b.type = 'button'; const t = { p, el: b, side, gone: false, card: c }; tiles[side].push(t); b.addEventListener('click', () => tap(t)); ps.append(b); }); return c; };
    ex.num.forEach(v => top.append(card(v, 'top'))); if (ex.den.length) ex.den.forEach(v => bot.append(card(v, 'bot'))); else bot.append(h('div', 'cn-one', '1'));
    rowsEl.append(top, bar, bot); el.append(head, clock, rowsEl, foot); host.replaceChildren(el);
    const left = () => tiles.top.filter(t => !t.gone).map(t => t.p), remaining = () => tiles.bot.filter(t => !t.gone).length;
    const say = s => { foot.textContent = s; };
    function strike(a, b) { [a, b].forEach(t => { t.gone = true; t.el.classList.add('gone'); t.el.classList.remove('pick'); t.el.disabled = true; }); [a.card, b.card].forEach(c => { const side = tiles.top.some(t => t.card === c) ? tiles.top : tiles.bot, live = side.filter(t => t.card === c && !t.gone); c.querySelector('.cn-num').textContent = String(live.reduce((x, t) => x * t.p, 1)); if (!live.length) c.classList.add('spent'); }); pick = null; if (!remaining()) finish(); }
    function tap(t) { if (done || t.gone) return; if (!pick) { pick = t; t.el.classList.add('pick'); return; } if (pick === t) { pick = null; t.el.classList.remove('pick'); return; }
      if (pick.side === t.side) { pick.el.classList.remove('pick'); pick = t; t.el.classList.add('pick'); return; }
      if (pick.p === t.p) strike(pick, t); else { const a = pick; a.el.classList.remove('pick'); pick = null; [a.el, t.el].forEach(e => { e.classList.add('no'); setTimeout(() => e.classList.remove('no'), 300); }); say('Those are different primes.'); } }
    function finish() { done = true; clearInterval(timer); const l = left(), v = l.reduce((a, b) => a * b, 1); el.classList.add('won'); say(''); const r = h('div', 'cn-result'); r.innerHTML = 'What is left above: <b>' + (l.length ? l.join(' · ') : '1') + '</b> = <b class="cn-val">' + v.toLocaleString('en-US') + '</b>'; foot.append(r); if (opts.onDone) opts.onDone(l, Date.now() - t0); }
    if (opts.seconds) { const tickc = () => { const s = Math.max(0, opts.seconds - (Date.now() - t0) / 1000); clock.textContent = s.toFixed(0) + ' s'; clock.classList.toggle('low', s < 8); if (s <= 0 && !done) { done = true; clearInterval(timer); el.classList.add('lost'); say('Out of time.'); if (opts.onFail) opts.onFail(); } }; timer = setInterval(tickc, 200); tickc(); }
    say(ex.den.length ? 'Tap a prime above, then the same prime below, to strike the pair.' : ''); if (!remaining()) setTimeout(finish, 0);
    return { stop() { done = true; clearInterval(timer); } };
  };
})();
