/* Courtside: practice planner and live practice runner. */
(function () {
  const { h, uid } = CS;

  const totalMin = (pr) => pr.items.reduce((s, it) => s + (Number(it.minutes) || 0), 0);

  /* ---------- list ---------- */
  function listView(view) {
    const list = h('div', { class: 'list' });
    const items = [...CS.state.practices].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if (!items.length) list.append(CS.emptyState('No practices planned', 'Build a practice from timed blocks, then run it with a timer on the court.'));
    items.forEach((p) =>
      list.append(h('a', { class: 'list-item', href: '#/practice/' + p.id },
        h('div', {}, h('div', { class: 'card-title' }, p.title),
          h('div', { class: 'muted small' }, [p.date && CS.fmtDate(p.date), p.start && CS.fmtTime(p.start), totalMin(p) + ' min', p.items.length + ' blocks'].filter(Boolean).join(' · '))))));
    view.append(
      h('div', { class: 'page-head' },
        h('div', {}, h('h1', {}, 'Practice'), h('p', { class: 'sub' }, 'Plan the session, then run it block by block.')),
        h('button', { class: 'btn primary', onclick: () => {
          const p = { id: uid(), title: 'Practice', date: CS.today(), start: '17:00', items: [
            { id: uid(), title: 'Warm-up', minutes: 10, notes: '' },
          ] };
          CS.state.practices.push(p);
          CS.save();
          location.hash = '#/practice/' + p.id;
        } }, '+ New practice')),
      list);
  }

  /* ---------- editor ---------- */
  function editorView(view, id) {
    const pr = CS.find('practices', id);
    if (!pr) return view.append(h('p', { class: 'empty' }, 'Practice not found. ', h('a', { href: '#/practice' }, 'Back')));
    const save = () => CS.save();
    const itemsWrap = h('div', { class: 'blocks' });
    const totalLbl = h('span', { class: 'pill' });

    function playSelect(it) {
      return h('select', { 'aria-label': 'Attach play or drill', onchange: (e) => { it.playId = e.target.value || null; save(); draw(); } },
        h('option', { value: '' }, '— attach a play or drill —'),
        ...CS.state.plays.map((p) => h('option', { value: p.id, selected: it.playId === p.id }, (p.kind === 'drill' ? 'Drill: ' : 'Play: ') + p.name)));
    }

    function draw() {
      itemsWrap.replaceChildren();
      let t = 0;
      pr.items.forEach((it, i) => {
        const startLbl = pr.start ? CS.addMinutes(pr.start, t) : '+' + t + ' min';
        t += Number(it.minutes) || 0;
        const play = it.playId && CS.find('plays', it.playId);
        itemsWrap.append(h('div', { class: 'block' },
          h('div', { class: 'block-time' }, startLbl),
          h('div', { class: 'block-main' },
            h('div', { class: 'row gap wrap' },
              h('input', { class: 'grow', value: it.title, placeholder: 'Drill name', 'aria-label': 'Block title', oninput: (e) => { it.title = e.target.value; save(); } }),
              h('label', { class: 'row gap mins-input' },
                h('input', { type: 'number', min: 1, max: 180, value: it.minutes, 'aria-label': 'Minutes', onchange: (e) => { it.minutes = Math.max(1, Number(e.target.value) || 1); save(); draw(); } }), 'min')),
            h('textarea', { rows: 2, placeholder: 'Coaching points', value: it.notes || '', oninput: (e) => { it.notes = e.target.value; save(); } }),
            h('div', { class: 'row gap wrap' },
              playSelect(it),
              play && h('a', { href: '#/plays/' + play.id, class: 'small' }, 'open'),
              h('input', { class: 'grow', type: 'url', placeholder: 'Video link (YouTube, etc.)', value: it.video || '', oninput: (e) => { it.video = e.target.value; save(); } }))),
          h('div', { class: 'block-actions' },
            h('button', { class: 'btn ghost', 'aria-label': 'Move up', disabled: i === 0, onclick: () => { [pr.items[i - 1], pr.items[i]] = [pr.items[i], pr.items[i - 1]]; save(); draw(); } }, '↑'),
            h('button', { class: 'btn ghost', 'aria-label': 'Move down', disabled: i === pr.items.length - 1, onclick: () => { [pr.items[i + 1], pr.items[i]] = [pr.items[i], pr.items[i + 1]]; save(); draw(); } }, '↓'),
            h('button', { class: 'btn ghost', 'aria-label': 'Remove', onclick: () => { pr.items.splice(i, 1); save(); draw(); } }, '✕'))));
      });
      totalLbl.textContent = 'Total ' + t + ' min' + (pr.start ? ' · ends ' + CS.addMinutes(pr.start, t) : '');
    }

    const fromLib = h('select', { 'aria-label': 'Add from library', onchange: (e) => {
      const p = CS.find('plays', e.target.value);
      if (!p) return;
      pr.items.push({ id: uid(), title: p.name, minutes: 10, notes: '', playId: p.id });
      e.target.value = '';
      save();
      draw();
    } }, h('option', { value: '' }, '+ Add from my plays & drills…'),
      ...CS.state.plays.map((p) => h('option', { value: p.id }, (p.kind === 'drill' ? 'Drill: ' : 'Play: ') + p.name)));

    view.append(
      h('div', { class: 'page-head no-print' },
        h('a', { href: '#/practice', class: 'back' }, '← Practices'),
        h('div', { class: 'row gap wrap' },
          h('a', { class: 'btn primary', href: '#/practice/' + pr.id + '/run' }, '▶ Run practice'),
          h('button', { class: 'btn', onclick: () => window.print() }, 'Print'),
          h('button', { class: 'btn', onclick: () => {
            const c = JSON.parse(JSON.stringify(pr));
            c.id = uid();
            c.title += ' (copy)';
            c.date = CS.today();
            CS.state.practices.push(c);
            CS.save();
            location.hash = '#/practice/' + c.id;
          } }, 'Duplicate'),
          h('button', { class: 'btn danger-ghost', onclick: () => {
            if (!CS.confirm('Delete this practice plan?')) return;
            CS.remove('practices', pr.id);
            location.hash = '#/practice';
          } }, 'Delete'))),
      h('div', { class: 'row wrap gap' },
        h('input', { class: 'title-input', value: pr.title, 'aria-label': 'Practice title', oninput: (e) => { pr.title = e.target.value; save(); } }),
        h('input', { type: 'date', value: pr.date || '', 'aria-label': 'Date', onchange: (e) => { pr.date = e.target.value; save(); } }),
        h('input', { type: 'time', value: pr.start || '', 'aria-label': 'Start time', onchange: (e) => { pr.start = e.target.value; save(); draw(); } }),
        totalLbl),
      itemsWrap,
      h('div', { class: 'row gap wrap no-print' },
        h('button', { class: 'btn', onclick: () => { pr.items.push({ id: uid(), title: '', minutes: 10, notes: '' }); save(); draw(); } }, '+ Add block'),
        fromLib));
    draw();
  }

  /* ---------- run mode ---------- */
  let audioCtx = null;
  function beep() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.25].forEach((d) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.frequency.value = 880;
        g.gain.value = 0.15;
        o.connect(g).connect(audioCtx.destination);
        o.start(audioCtx.currentTime + d);
        o.stop(audioCtx.currentTime + d + 0.15);
      });
    } catch (e) { /* no audio */ }
    navigator.vibrate && navigator.vibrate([200, 100, 200]);
  }

  function runView(view, id) {
    const pr = CS.find('practices', id);
    if (!pr || !pr.items.length) return view.append(h('p', { class: 'empty' }, 'This practice has no blocks yet. ', h('a', { href: '#/practice/' + id }, 'Back')));
    const st = { idx: 0, itemElapsed: 0, itemStartTotal: 0, total: 0, running: false, extra: {}, beeped: false };
    let last = performance.now();
    let player = null;

    const plannedBefore = (i) => pr.items.slice(0, i).reduce((s, it) => s + it.minutes * 60000, 0);
    const itemMs = (i) => pr.items[i].minutes * 60000 + (st.extra[i] || 0);

    const title = h('h2', { class: 'run-title' });
    const timeEl = h('div', { class: 'clock' });
    const status = h('div', { class: 'run-status' });
    const progress = h('div', { class: 'bar big' }, h('div', { class: 'bar-fill' }));
    const notes = h('p', { class: 'pre' });
    const extras = h('div');
    const next = h('div', { class: 'muted' });
    const startBtn = h('button', { class: 'btn primary big', onclick: () => { st.running = !st.running; last = performance.now(); drawTick(); } });

    function go(i) {
      if (i < 0 || i >= pr.items.length) return;
      st.idx = i;
      st.itemElapsed = 0;
      st.itemStartTotal = st.total;
      st.beeped = false;
      drawItem();
      drawTick();
    }

    function drawItem() {
      const it = pr.items[st.idx];
      title.textContent = (st.idx + 1) + '. ' + (it.title || 'Untitled block');
      notes.textContent = it.notes || '';
      player && player.destroy();
      player = null;
      extras.replaceChildren();
      const play = it.playId && CS.find('plays', it.playId);
      if (play) {
        player = CS.PlayPlayer(play);
        extras.append(h('div', { class: 'run-play' }, h('div', { class: 'muted small' }, play.name), player));
      }
      if (it.video) {
        let safe = null;
        try { const u = new URL(it.video); if (u.protocol === 'https:' || u.protocol === 'http:') safe = u.href; } catch (e) { /* ignore */ }
        if (safe) extras.append(h('p', {}, h('a', { href: safe, target: '_blank', rel: 'noopener' }, '▶ Watch video')));
      }
      const n = pr.items[st.idx + 1];
      next.textContent = n ? 'Up next: ' + (n.title || 'Untitled') + ' (' + n.minutes + ' min)' : 'Last block';
    }

    function drawTick() {
      const left = itemMs(st.idx) - st.itemElapsed;
      timeEl.textContent = left >= 0 ? CS.fmtClock(left) : '+' + CS.fmtClock(-left);
      timeEl.classList.toggle('over', left < 0);
      progress.firstChild.style.width = Math.min(100, (st.itemElapsed / itemMs(st.idx)) * 100) + '%';
      const delay = st.itemStartTotal - plannedBefore(st.idx) + Math.max(0, st.itemElapsed - itemMs(st.idx));
      const secs = Math.round(delay / 1000);
      status.className = 'run-status ' + (secs > 30 ? 'behind' : secs < -30 ? 'ahead' : 'ok');
      status.textContent = Math.abs(secs) <= 30 ? 'On schedule' : CS.fmtClock(Math.abs(delay)) + (secs > 0 ? ' behind schedule' : ' ahead of schedule');
      startBtn.textContent = st.running ? '❚❚ Pause' : st.total === 0 ? '▶ Start practice' : '▶ Resume';
    }

    const timer = setInterval(() => {
      const now = performance.now();
      const dt = now - last;
      last = now;
      if (!st.running) return;
      st.itemElapsed += dt;
      st.total += dt;
      if (!st.beeped && st.itemElapsed >= itemMs(st.idx)) { st.beeped = true; beep(); }
      drawTick();
    }, 250);
    let wakeLock = null;
    if (navigator.wakeLock) navigator.wakeLock.request('screen').then((w) => (wakeLock = w)).catch(() => {});
    CS.onLeave(() => {
      clearInterval(timer);
      player && player.destroy();
      wakeLock && wakeLock.release().catch(() => {});
    });

    view.append(
      h('div', { class: 'page-head' },
        h('a', { href: '#/practice/' + pr.id, class: 'back' }, '← ' + pr.title),
        status),
      h('div', { class: 'clock-panel' }, title, timeEl, progress,
        h('div', { class: 'row gap center wrap' },
          h('button', { class: 'btn', onclick: () => go(st.idx - 1) }, '◀ Prev'),
          startBtn,
          h('button', { class: 'btn', onclick: () => go(st.idx + 1) }, 'Next ▶'),
          h('button', { class: 'btn', onclick: () => { st.extra[st.idx] = (st.extra[st.idx] || 0) + 60000; st.beeped = false; drawTick(); } }, '+1 min')),
        next),
      notes,
      extras);
    drawItem();
    drawTick();
  }

  CS.route(/^\/practice$/, listView, 'practice');
  CS.route(/^\/practice\/([\w-]+)$/, editorView, 'practice');
  CS.route(/^\/practice\/([\w-]+)\/run$/, runView, 'practice');
})();
