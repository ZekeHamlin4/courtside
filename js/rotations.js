/* Courtside: game rotations (planner) and live substitution manager. */
(function () {
  const { h, uid } = CS;

  const segCount = (r) => r.periods * r.splits;
  const segMin = (r) => r.periodMin / r.splits;
  const periodName = (r, i) => (r.periods === 2 ? 'H' : 'Q') + (i + 1);
  const segLabel = (r, i) => {
    const p = Math.floor(i / r.splits);
    const part = i % r.splits;
    return periodName(r, p) + (r.splits > 1 ? ' ' + 'abcd'[part] : '');
  };

  function ensureGrid(r) {
    const S = segCount(r);
    r.players = r.players.filter((id) => CS.state.roster.some((p) => p.id === id));
    r.players.forEach((id) => {
      const row = (r.grid[id] || []).slice(0, S);
      while (row.length < S) row.push(false);
      r.grid[id] = row;
    });
  }

  function evenMinutes(r) {
    const S = segCount(r), N = Math.min(r.onCourt, r.players.length);
    const total = {}, last = {};
    r.players.forEach((id) => { total[id] = 0; last[id] = false; r.grid[id] = Array(S).fill(false); });
    for (let seg = 0; seg < S; seg++) {
      const order = r.players
        .map((id, i) => ({ id, rot: (i - seg + r.players.length * S) % r.players.length }))
        .sort((a, b) => total[a.id] - total[b.id] || (last[a.id] ? 1 : 0) - (last[b.id] ? 1 : 0) || a.rot - b.rot);
      const on = new Set(order.slice(0, N).map((o) => o.id));
      r.players.forEach((id) => {
        r.grid[id][seg] = on.has(id);
        if (on.has(id)) total[id]++;
        last[id] = on.has(id);
      });
    }
  }

  const plannedLineup = (r, seg) => r.players.filter((id) => r.grid[id] && r.grid[id][seg]);

  /* ---------- list ---------- */
  function listView(view) {
    const list = h('div', { class: 'list' });
    const items = [...CS.state.rotations].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if (!items.length) list.append(CS.emptyState('No game plans yet', 'Plan who plays when, split minutes fairly, then run subs live from the bench.'));
    items.forEach((r) =>
      list.append(h('a', { class: 'list-item', href: '#/rotations/' + r.id },
        h('div', {}, h('div', { class: 'card-title' }, r.name), h('div', { class: 'muted small' },
          [r.date && CS.fmtDate(r.date), r.periods + ' × ' + r.periodMin + ' min', r.players.length + ' players'].filter(Boolean).join(' · '))),
        r.live && h('span', { class: 'pill' }, 'Game in progress'))));
    view.append(
      h('div', { class: 'page-head' },
        h('div', {}, h('h1', {}, 'Rotations'), h('p', { class: 'sub' }, 'Fair minutes, planned before tip-off.')),
        h('button', { class: 'btn primary', onclick: () => {
          const r = { id: uid(), name: 'New game', date: CS.today(), periods: 4, periodMin: 8, splits: 2, onCourt: 5,
            players: CS.state.roster.map((p) => p.id), grid: {}, live: null };
          ensureGrid(r);
          if (r.players.length >= r.onCourt) evenMinutes(r);
          CS.state.rotations.push(r);
          CS.save();
          location.hash = '#/rotations/' + r.id;
        } }, '+ New game plan')),
      list);
  }

  /* ---------- editor ---------- */
  function editorView(view, id) {
    const r = CS.find('rotations', id);
    if (!r) return view.append(h('p', { class: 'empty' }, 'Game plan not found. ', h('a', { href: '#/rotations' }, 'Back')));
    ensureGrid(r);
    const save = () => CS.save();
    const gridWrap = h('div', { class: 'grid-wrap' });
    const chips = h('div', { class: 'chips' });

    const num = (label, key, min, max, after) =>
      h('label', { class: 'field small-field' }, h('span', {}, label),
        h('input', { type: 'number', min, max, value: r[key], onchange: (e) => {
          const v = Math.max(min, Math.min(max, Number(e.target.value) || min));
          e.target.value = v;
          r[key] = v;
          ensureGrid(r);
          after && after();
          save();
          drawGrid();
        } }));

    function drawChips() {
      chips.replaceChildren();
      if (!CS.state.roster.length) {
        chips.append(h('span', { class: 'muted' }, 'No players yet. Add some below or on the Team page.'));
      }
      CS.state.roster.forEach((p) => {
        const on = r.players.includes(p.id);
        chips.append(h('button', { class: 'chip' + (on ? ' on' : ''), onclick: () => {
          r.players = on ? r.players.filter((x) => x !== p.id) : [...r.players, p.id];
          ensureGrid(r);
          save();
          drawChips();
          drawGrid();
        } }, CS.playerLabel(p)));
      });
      const input = h('input', { placeholder: 'Add player', 'aria-label': 'New player name' });
      chips.append(h('form', { class: 'row gap inline-form', onsubmit: (e) => {
        e.preventDefault();
        const name = input.value.trim();
        if (!name) return;
        const p = { id: uid(), name, number: '' };
        CS.state.roster.push(p);
        r.players.push(p.id);
        ensureGrid(r);
        save();
        drawChips();
        drawGrid();
      } }, input, h('button', { class: 'btn' }, 'Add')));
    }

    function drawGrid() {
      const S = segCount(r), sm = segMin(r);
      const totals = r.players.map((pid) => r.grid[pid].filter(Boolean).length * sm);
      const target = r.players.length ? (r.periods * r.periodMin * Math.min(r.onCourt, r.players.length)) / r.players.length : 0;
      const maxMin = r.periods * r.periodMin;
      const table = h('table', { class: 'rot-grid' },
        h('thead', {}, h('tr', {}, h('th', { class: 'sticky' }, 'Player'),
          ...Array.from({ length: S }, (_, i) => h('th', { class: i % r.splits === 0 ? 'period-start' : '' }, segLabel(r, i))),
          h('th', {}, 'Minutes'))),
        h('tbody', {}, ...r.players.map((pid, pi) =>
          h('tr', {}, h('td', { class: 'sticky name' }, CS.playerName(pid)),
            ...r.grid[pid].map((on, si) => h('td', { class: si % r.splits === 0 ? 'period-start' : '' },
              h('button', { class: 'cell' + (on ? ' on' : ''), 'aria-label': CS.playerName(pid) + ' ' + segLabel(r, si), 'aria-pressed': on ? 'true' : 'false',
                onclick: () => { r.grid[pid][si] = !on; save(); drawGrid(); } }))),
            h('td', { class: 'mins' },
              h('div', { class: 'bar' }, h('div', { class: 'bar-fill' + (Math.abs(totals[pi] - target) > sm + 0.01 ? ' warn' : ''), style: { width: Math.min(100, (totals[pi] / maxMin) * 100) + '%' } })),
              h('span', {}, CS.fmtMin(totals[pi])))))),
        h('tfoot', {}, h('tr', {}, h('td', { class: 'sticky' }, 'On court'),
          ...Array.from({ length: S }, (_, si) => {
            const n = plannedLineup(r, si).length;
            return h('td', { class: (si % r.splits === 0 ? 'period-start ' : '') + (n === r.onCourt ? 'ok' : 'bad') }, String(n));
          }),
          h('td', { class: 'muted small' }, 'fair share ≈ ' + CS.fmtMin(target)))));
      gridWrap.replaceChildren(r.players.length ? table : h('p', { class: 'empty' }, 'Pick the players available for this game.'));
    }

    view.append(
      h('div', { class: 'page-head no-print' },
        h('a', { href: '#/rotations', class: 'back' }, '← Rotations'),
        h('div', { class: 'row wrap gap' },
          h('a', { class: 'btn primary', href: '#/live/' + r.id }, r.live ? '▶ Resume live game' : '▶ Start live game'),
          h('button', { class: 'btn', onclick: () => window.print() }, 'Print'),
          h('button', { class: 'btn danger-ghost', onclick: () => {
            if (!CS.confirm('Delete this game plan?')) return;
            CS.remove('rotations', r.id);
            location.hash = '#/rotations';
          } }, 'Delete'))),
      h('div', { class: 'row wrap gap' },
        h('input', { class: 'title-input', value: r.name, 'aria-label': 'Game name', oninput: (e) => { r.name = e.target.value; save(); } }),
        h('input', { type: 'date', value: r.date || '', 'aria-label': 'Date', onchange: (e) => { r.date = e.target.value; save(); } })),
      h('div', { class: 'row wrap gap no-print' },
        h('label', { class: 'field small-field' }, h('span', {}, 'Format'),
          h('select', { onchange: (e) => { r.periods = Number(e.target.value); ensureGrid(r); save(); drawGrid(); } },
            h('option', { value: '4', selected: r.periods === 4 }, '4 quarters'),
            h('option', { value: '2', selected: r.periods === 2 }, '2 halves'))),
        num('Minutes per period', 'periodMin', 1, 30),
        num('Sub windows per period', 'splits', 1, 4),
        num('Players on court', 'onCourt', 1, 5)),
      h('h3', { class: 'no-print' }, 'Available players'),
      chips,
      h('div', { class: 'row wrap gap no-print' },
        h('button', { class: 'btn', onclick: () => {
          if (r.players.length < r.onCourt) return CS.toast('Need at least ' + r.onCourt + ' players');
          evenMinutes(r);
          save();
          drawGrid();
          CS.toast('Minutes split evenly');
        } }, '⚖ Even minutes'),
        h('button', { class: 'btn', onclick: () => { r.players.forEach((pid) => r.grid[pid].fill(false)); save(); drawGrid(); } }, 'Clear grid'),
        h('span', { class: 'muted small' }, 'Tap squares to put a player on or off the court.')),
      gridWrap);
    drawChips();
    drawGrid();
  }

  /* ---------- live game ---------- */
  function liveView(view, id) {
    const r = CS.find('rotations', id);
    if (!r) return view.append(h('p', { class: 'empty' }, 'Game plan not found.'));
    ensureGrid(r);
    if (r.players.length === 0) {
      view.append(h('p', { class: 'empty' }, 'Add players to this game plan first. ', h('a', { href: '#/rotations/' + r.id }, 'Back')));
      return;
    }
    const periodMs = r.periodMin * 60000, segMs = segMin(r) * 60000;
    const newLive = () => {
      const planned = plannedLineup(r, 0);
      const on = planned.length ? planned : r.players.slice(0, r.onCourt);
      const zero = Object.fromEntries(r.players.map((p) => [p, 0]));
      return { period: 0, remaining: periodMs, running: false, onCourt: on, played: { ...zero }, stint: { ...zero }, skipSeg: -1 };
    };
    if (!r.live) r.live = newLive();
    const L = r.live;
    r.players.forEach((p) => { L.played[p] ??= 0; L.stint[p] ??= 0; });
    L.onCourt = L.onCourt.filter((p) => r.players.includes(p));
    let selected = null, lastTick = performance.now(), lastSave = 0;

    const clock = h('div', { class: 'clock' });
    const periodLbl = h('div', { class: 'muted' });
    const startBtn = h('button', { class: 'btn primary big', onclick: () => { L.running = !L.running; lastTick = performance.now(); CS.save(); draw(); } });
    const banner = h('div');
    const onWrap = h('div', { class: 'tiles' });
    const benchWrap = h('div', { class: 'tiles' });

    const elapsed = () => L.period * periodMs + (periodMs - L.remaining);
    const curSeg = () => Math.min(segCount(r) - 1, Math.floor(elapsed() / segMs));

    function swap(outId, inId) {
      L.onCourt = L.onCourt.map((p) => (p === outId ? inId : p));
      L.stint[outId] = 0;
      L.stint[inId] = 0;
      selected = null;
      CS.save();
      draw();
    }

    function tile(pid, onCourt) {
      const st = L.stint[pid] || 0;
      let cls = 'tile';
      if (onCourt) cls += st < segMs ? ' fresh' : st < segMs * 1.5 ? ' tired' : ' gassed';
      if (selected === pid) cls += ' sel';
      return h('button', { class: cls, onclick: () => {
        if (!selected) { selected = pid; return draw(); }
        if (selected === pid) { selected = null; return draw(); }
        const selOn = L.onCourt.includes(selected);
        if (selOn === onCourt) { selected = pid; return draw(); }
        selOn ? swap(selected, pid) : swap(pid, selected);
      } },
        h('div', { class: 'tile-name' }, CS.playerName(pid)),
        h('div', { class: 'tile-sub' }, 'Played ' + CS.fmtClock(L.played[pid] || 0)),
        h('div', { class: 'tile-sub' }, (onCourt ? 'On for ' : 'Resting ') + CS.fmtClock(st)),
        onCourt ? h('div', { class: 'tile-bar' }, h('i', { style: { width: Math.min(100, (st / (segMs * 2)) * 100) + '%' } })) : null);
    }

    function draw() {
      clock.textContent = CS.fmtClock(Math.max(0, L.remaining));
      periodLbl.textContent = periodName(r, L.period) + ' · sub window ' + segLabel(r, curSeg());
      startBtn.textContent = L.running ? '❚❚ Pause' : L.remaining <= 0 ? 'Period over' : '▶ Start clock';
      startBtn.disabled = L.remaining <= 0;
      const seg = curSeg();
      const planned = plannedLineup(r, seg);
      const out = L.onCourt.filter((p) => !planned.includes(p));
      const inn = planned.filter((p) => !L.onCourt.includes(p));
      banner.replaceChildren();
      if (planned.length === L.onCourt.length && out.length && L.skipSeg !== seg) {
        banner.append(h('div', { class: 'sub-due' },
          h('strong', {}, 'Planned sub (' + segLabel(r, seg) + '): '),
          'Out: ' + out.map(CS.playerName).join(', ') + ' → In: ' + inn.map(CS.playerName).join(', '),
          h('div', { class: 'row gap' },
            h('button', { class: 'btn primary', onclick: () => {
              out.forEach((p) => (L.stint[p] = 0));
              inn.forEach((p) => (L.stint[p] = 0));
              L.onCourt = [...planned];
              CS.save();
              draw();
            } }, 'Make these subs'),
            h('button', { class: 'btn', onclick: () => { L.skipSeg = seg; CS.save(); draw(); } }, 'Skip'))));
      }
      onWrap.replaceChildren(...L.onCourt.map((p) => tile(p, true)));
      benchWrap.replaceChildren(...r.players.filter((p) => !L.onCourt.includes(p)).map((p) => tile(p, false)));
    }

    const timer = setInterval(() => {
      const now = performance.now();
      const dt = now - lastTick;
      lastTick = now;
      if (!L.running) return;
      const step = Math.min(dt, L.remaining);
      L.remaining -= step;
      L.onCourt.forEach((p) => (L.played[p] += step));
      r.players.forEach((p) => (L.stint[p] += step));
      if (L.remaining <= 0) {
        L.running = false;
        CS.toast('End of ' + periodName(r, L.period));
        CS.save();
      }
      if (now - lastSave > 3000) { CS.save(); lastSave = now; }
      draw();
    }, 250);
    CS.onLeave(() => { clearInterval(timer); CS.save(); });

    const adjust = (ms) => { L.remaining = Math.max(0, Math.min(periodMs, L.remaining + ms)); CS.save(); draw(); };

    view.append(
      h('div', { class: 'page-head' },
        h('a', { href: '#/rotations/' + r.id, class: 'back' }, '← ' + r.name),
        h('div', { class: 'row gap wrap' },
          h('button', { class: 'btn', onclick: () => {
            if (L.period >= r.periods - 1) return CS.toast('That was the last period');
            L.period++;
            L.remaining = periodMs;
            L.running = false;
            CS.save();
            draw();
          } }, 'Next period →'),
          h('button', { class: 'btn danger-ghost', onclick: () => {
            if (!CS.confirm('Reset the clock and all playing times?')) return;
            r.live = null;
            CS.save();
            CS.render();
          } }, 'Reset game'))),
      h('div', { class: 'clock-panel' }, periodLbl, clock,
        h('div', { class: 'row gap center' },
          h('button', { class: 'btn', onclick: () => adjust(10000) }, '+10s'),
          startBtn,
          h('button', { class: 'btn', onclick: () => adjust(-10000) }, '−10s'))),
      banner,
      h('h3', {}, 'On court'),
      h('p', { class: 'muted small' }, 'Tap a player on the court, then a player on the bench, to swap them. Green = fresh, yellow = getting tired, red = needs a rest.'),
      onWrap,
      h('h3', {}, 'Bench'),
      benchWrap);
    draw();
  }

  CS.route(/^\/rotations$/, listView, 'rotations');
  CS.route(/^\/rotations\/([\w-]+)$/, editorView, 'rotations');
  CS.route(/^\/live\/([\w-]+)$/, liveView, 'rotations');
})();
