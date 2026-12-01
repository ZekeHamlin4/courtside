/* Courtside: plays and drills — model, animation, editor, viewer, print. */
(function () {
  const { h, s, uid } = CS;
  const HOOP = CS.COURT.HOOP;
  const STEP_MS = 1600;
  const GAP_MS = 350;

  /* ---------- model ---------- */
  const SPOTS = [[250, 330], [80, 225], [420, 225], [38, 45], [462, 45]];

  CS.newPlay = (kind = 'play') => {
    const players = [];
    SPOTS.forEach(([x, y], i) => players.push({ id: 'o' + (i + 1), label: String(i + 1), team: 'o', x, y }));
    SPOTS.forEach(([x, y], i) =>
      players.push({ id: 'x' + (i + 1), label: String(i + 1), team: 'x', x: Math.round(x + (HOOP.x - x) * 0.2), y: Math.round(y + (HOOP.y - y) * 0.2) }));
    return {
      id: uid(), kind, name: kind === 'drill' ? 'New drill' : 'New play', notes: '', defense: false,
      players, ball: 'o1', phases: [{ note: '', actions: [] }], updated: Date.now(),
    };
  };

  CS.activePlayers = (play) => play.players.filter((p) => p.team === 'o' || play.defense);

  const clonePos = (pos) => Object.fromEntries(Object.entries(pos).map(([k, v]) => [k, { x: v.x, y: v.y }]));

  /* positions + ball holder at the start of step `idx` */
  CS.stepStart = (play, idx) => {
    const pos = {};
    play.players.forEach((p) => (pos[p.id] = { x: p.x, y: p.y }));
    let holder = play.ball;
    for (let i = 0; i < idx && i < play.phases.length; i++) holder = applyStep(pos, holder, play.phases[i]);
    return { pos, holder };
  };
  function applyStep(pos, holder, ph) {
    let nh = holder;
    for (const a of ph.actions) {
      if (a.type === 'pass') nh = a.to;
      else pos[a.p] = { x: a.x, y: a.y };
    }
    return nh;
  }
  CS.stepEnd = (play, idx) => CS.stepStart(play, idx + 1);

  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const ballOffset = (p) => ({ x: p.x + 13, y: p.y - 13 });

  /* frame at time t (0..1) inside step idx */
  CS.frameAt = (play, idx, t) => {
    const { pos: start, holder } = CS.stepStart(play, idx);
    const ph = play.phases[idx];
    const e = ease(Math.max(0, Math.min(1, t)));
    const pos = clonePos(start);
    let pass = null;
    for (const a of ph.actions) {
      if (a.type === 'pass') pass = a;
      else pos[a.p] = CS.curveAt(start[a.p], a, e);
    }
    let ballPos, ballLift = 0;
    if (pass && pos[pass.from] && pos[pass.to]) {
      // the pass leaves in the second half of the step so cuts happen first
      const pt = Math.max(0, Math.min(1, (t - 0.35) / 0.6));
      ballPos = lerp(ballOffset(pos[pass.from]), ballOffset(pos[pass.to]), ease(pt));
      ballLift = Math.sin(Math.PI * ease(pt)) * 0.9;
    } else if (holder && pos[holder]) ballPos = ballOffset(pos[holder]);
    // faint paths of this step stay on the floor while players move, so it's clear where everyone is going
    const fade = t < 0.85 ? 0.32 : Math.max(0, 0.32 * (1 - (t - 0.85) / 0.15));
    return { pos, ballPos, ballLift, actions: ph.actions, start, end: CS.stepEnd(play, idx).pos, actionOpts: { opacity: fade } };
  };

  /* Animate steps [from..to]; calls onStep(idx) and onDone(). Returns stop(). */
  CS.animate = (svg, play, from, to, { onStep, onDone, speed = 1 } = {}) => {
    let idx = from, t0 = null, raf = 0, stopped = false;
    const dur = STEP_MS / speed, gap = GAP_MS / speed;
    onStep && onStep(idx);
    const tick = (now) => {
      if (stopped) return;
      if (t0 === null) t0 = now;
      const el = now - t0;
      const f = CS.frameAt(play, idx, el / dur);
      CS.drawScene(svg, play, f);
      if (el >= dur + gap) {
        if (idx >= to) {
          stopped = true;
          onDone && onDone();
          return;
        }
        idx++;
        t0 = now;
        onStep && onStep(idx);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
    };
  };

  /* earlier steps of a play, for drawing faintly behind the current one */
  CS.ghostsBefore = (play, idx) => play.phases.slice(0, idx).map((ph, i) => ({
    actions: ph.actions, start: CS.stepStart(play, i).pos, end: CS.stepEnd(play, i).pos,
  }));

  /* static diagram of a step (arrows + start positions) */
  CS.drawStep = (svg, play, idx, extra = {}) => {
    const st = CS.stepStart(play, idx);
    const end = CS.stepEnd(play, idx).pos;
    CS.drawScene(svg, play, {
      pos: st.pos, start: st.pos, end,
      actions: play.phases[idx] ? play.phases[idx].actions : [],
      ballPos: st.holder && st.pos[st.holder] ? ballOffset(st.pos[st.holder]) : null,
      ...extra,
    });
  };

  /* ---------- reusable animated player (watch mode, shared links, practice run) ----------
     Positions: 0..N-1 = "about to run step i" (arrows shown), N = the finished play. */
  CS.PlayPlayer = (play, opts = {}) => {
    const N = play.phases.length;
    const svg = CS.newCourtSvg(opts.big ? 'big' : '');
    let idx = 0, stop = null, speed = opts.speed || 1, loop = !!opts.loop, loopTimer = 0, autoTimer = 0, dead = false;
    const note = h('div', { class: 'step-note' });
    const label = h('div', { class: 'step-label' });
    const dots = h('div', { class: 'step-dots' });
    const playBtn = h('button', { class: 'btn primary play-btn', 'aria-label': 'Play' });

    const setLabel = (i, moving) => {
      label.textContent = i >= N ? 'Finished' : 'Step ' + (i + 1) + ' of ' + N + (moving ? '' : '');
      note.textContent = i >= N ? (play.notes ? '' : '') : play.phases[i].note || '';
      dots.replaceChildren(...play.phases.map((_, k) =>
        h('button', { class: 'dot' + (k < i ? ' done' : k === i ? ' on' : ''), 'aria-label': 'Go to step ' + (k + 1), onclick: () => { halt(); idx = k; show(); } })));
    };
    const show = () => {
      CS.drawStep(svg, play, idx);
      setLabel(idx);
      playBtn.textContent = idx >= N ? '↻ Replay' : '▶ Play';
    };
    const halt = () => {
      clearTimeout(loopTimer);
      if (stop) { stop(); stop = null; }
      show();
    };
    const run = (from, to) => {
      if (dead) return;
      clearTimeout(loopTimer);
      if (stop) stop();
      playBtn.textContent = '❚❚ Pause';
      stop = CS.animate(svg, play, from, to, {
        speed,
        onStep: (i) => { idx = i; setLabel(i, true); },
        onDone: () => {
          stop = null;
          idx = to + 1;
          show();
          if (loop && to === N - 1) loopTimer = setTimeout(() => { idx = 0; run(0, N - 1); }, 1200);
        },
      });
    };
    playBtn.onclick = () => {
      if (stop) { // pause: stay on the step that was running
        halt();
        return;
      }
      run(idx >= N ? 0 : idx, N - 1);
    };
    const prev = () => { halt(); idx = Math.max(0, idx - 1); show(); };
    const next = () => { if (stop) halt(); if (idx < N) run(idx, idx); };

    const speeds = [0.5, 1, 1.5];
    const speedBtn = h('button', { class: 'btn ghost speed', 'aria-label': 'Speed', onclick: () => {
      speed = speeds[(speeds.indexOf(speed) + 1) % speeds.length];
      speedBtn.textContent = speed + '×';
    } }, speed + '×');
    const loopBtn = h('button', { class: 'btn ghost' + (loop ? ' on' : ''), 'aria-pressed': String(loop), title: 'Repeat', onclick: () => {
      loop = !loop;
      loopBtn.classList.toggle('on', loop);
      loopBtn.setAttribute('aria-pressed', String(loop));
    } }, 'Repeat');

    const el = h('div', { class: 'play-player' + (opts.big ? ' big' : '') },
      svg,
      h('div', { class: 'player-info' }, label, dots),
      note,
      h('div', { class: 'player-controls' },
        h('button', { class: 'btn ghost', onclick: () => { halt(); idx = 0; show(); }, 'aria-label': 'Back to start', title: 'Back to start' }, '⏮'),
        h('button', { class: 'btn', onclick: prev, 'aria-label': 'Previous step' }, '◀'),
        playBtn,
        h('button', { class: 'btn', onclick: next, 'aria-label': 'Next step' }, '▶'),
        speedBtn,
        loopBtn));
    show();
    el.pause = () => { clearTimeout(autoTimer); clearTimeout(loopTimer); if (stop) halt(); };
    el.destroy = () => {
      dead = true;
      clearTimeout(loopTimer);
      clearTimeout(autoTimer);
      if (stop) { stop(); stop = null; }
    };
    el.keys = (e) => {
      if (e.target.closest && e.target.closest('input,textarea,select')) return;
      if (e.key === ' ') { e.preventDefault(); playBtn.click(); }
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') prev();
    };
    if (opts.autoplay) autoTimer = setTimeout(() => !stop && idx === 0 && run(0, N - 1), 500);
    return el;
  };

  /* ---------- list ---------- */
  function welcomeView(view) {
    const demo = CS.playFromTemplate(CS.TEMPLATES.find((t) => t.id === 'giveandgo'));
    const player = CS.PlayPlayer(demo, { autoplay: true, loop: true });
    player.classList.add('hero-player');
    CS.onLeave(() => player.destroy());
    const create = () => {
      const p = CS.newPlay('play');
      p.name = 'Play 1';
      CS.state.plays.push(p);
      CS.save();
      location.hash = '#/plays/' + p.id;
    };
    view.append(h('section', { class: 'hero' },
      h('div', { class: 'hero-text' },
        h('h1', {}, 'Draw a play in seconds.'),
        h('p', { class: 'hero-sub' }, 'Drag players to cut, dribble and pass. Press play and watch it run, step by step. Send it to your team as a link or a video.'),
        h('div', { class: 'row gap wrap' },
          h('button', { class: 'btn primary big', onclick: create }, '+ Draw a play'),
          h('button', { class: 'btn big', onclick: () => CS.showTemplates() }, 'Starter plays')),
        h('ul', { class: 'hero-points' },
          h('li', {}, 'Works on your phone, tablet or computer'),
          h('li', {}, 'Nothing to install, no account needed'),
          h('li', {}, 'Your plays save automatically on this device'))),
      h('div', { class: 'hero-court' }, player)));
  }

  function listView(view) {
    if (!CS.state.plays.length) return welcomeView(view);
    let filter = 'all', q = '';
    const grid = h('div', { class: 'cards' });
    const draw = () => {
      grid.replaceChildren();
      const items = CS.state.plays
        .filter((p) => (filter === 'all' || p.kind === filter) && p.name.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => b.updated - a.updated);
      if (!items.length) grid.append(CS.state.plays.length
        ? h('p', { class: 'empty' }, 'Nothing matches.')
        : CS.emptyState('Your playbook is empty', 'Draw your first play: drag players, add cuts and passes, then watch it run.',
          h('div', { class: 'row gap wrap center' },
            h('button', { class: 'btn primary', onclick: () => create('play') }, '+ Draw a play'),
            h('button', { class: 'btn', onclick: () => CS.showTemplates() }, 'Start from a starter play'))));
      items.forEach((p) => {
        const svg = CS.newCourtSvg('thumb');
        CS.drawStep(svg, p, 0);
        grid.append(h('a', { class: 'card play-card', href: '#/plays/' + p.id },
          svg,
          h('div', { class: 'card-title' }, p.name),
          h('div', { class: 'muted small' }, (p.kind === 'drill' ? 'Drill' : 'Play') + ' · ' + p.phases.length + ' step' + (p.phases.length === 1 ? '' : 's'))));
      });
    };
    const create = (kind) => {
      const p = CS.newPlay(kind);
      const n = CS.state.plays.filter((q) => q.kind === kind).length + 1;
      p.name = (kind === 'drill' ? 'Drill ' : 'Play ') + n;
      CS.state.plays.push(p);
      CS.save();
      location.hash = '#/plays/' + p.id;
    };
    const tabs = h('div', { class: 'seg' },
      ...[['all', 'All'], ['play', 'Plays'], ['drill', 'Drills']].map(([k, l]) =>
        h('button', { class: 'seg-btn' + (k === filter ? ' on' : ''), onclick: (e) => {
          filter = k;
          tabs.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('on'));
          e.target.classList.add('on');
          draw();
        } }, l)));
    view.append(
      h('div', { class: 'page-head' },
        h('div', {}, h('h1', {}, 'Plays & Drills'), h('p', { class: 'sub' }, 'Draw it, animate it, send it to the team.')),
        h('div', { class: 'row gap' },
          h('button', { class: 'btn primary', onclick: () => create('play') }, '+ New play'),
          h('button', { class: 'btn', onclick: () => CS.showTemplates() }, 'Starter plays'),
          h('button', { class: 'btn', onclick: () => create('drill') }, '+ New drill'))),
      h('div', { class: 'row wrap gap toolbar' }, tabs,
        h('input', { type: 'search', placeholder: 'Search…', oninput: (e) => { q = e.target.value; draw(); } })),
      grid);
    draw();
  }

  /* ---------- editor ---------- */
  const TOOLS = [
    ['auto', 'Smart', 'Drag the ball handler to a teammate to pass, or to open floor to dribble. Drag anyone else to cut'],
    ['cut', 'Cut', 'Cut: move a player without the ball'],
    ['dribble', 'Dribble', 'Dribble: the player with the ball'],
    ['pass', 'Pass', 'Pass: from the player with the ball to a teammate'],
    ['screen', 'Screen', 'Screen: move a player to set a screen'],
  ];

  function editorView(view, id) {
    const play = CS.find('plays', id);
    if (!play) return notFound(view);
    let sel = 'setup'; // 'setup' or step index
    let tool = 'auto';
    let drag = null;
    let stopAnim = null;

    const touch = () => {
      play.updated = Date.now();
      CS.save();
    };
    const svg = CS.newCourtSvg('editor');
    const stepsBar = h('div', { class: 'steps' });
    const toolBar = h('div', { class: 'row wrap gap tools' });
    const hint = h('p', { class: 'hint' });
    const noteBox = h('textarea', { rows: 2, placeholder: 'What should players read on this step?', oninput: (e) => {
      if (sel !== 'setup') { play.phases[sel].note = e.target.value; touch(); }
    } });
    const noteWrap = h('label', { class: 'field' }, h('span', {}, 'Step note'), noteBox);

    function redraw(preview) {
      if (sel === 'setup') {
        const st = CS.stepStart(play, 0);
        CS.drawScene(svg, play, { pos: st.pos, ballPos: st.holder ? ballOffset(st.pos[st.holder]) : null });
      } else {
        CS.drawStep(svg, play, sel, { handles: true, preview, selected: (drag && drag.kind === 'new' && drag.player) || pending, ghosts: CS.ghostsBefore(play, sel), coach: coachFor() });
      }
    }

    function drawSteps() {
      stepsBar.replaceChildren(
        h('button', { class: 'step-btn' + (sel === 'setup' ? ' on' : ''), onclick: () => select('setup') }, 'Start'),
        ...play.phases.map((ph, i) =>
          h('button', { class: 'step-btn' + (sel === i ? ' on' : ''), onclick: () => select(i) }, 'Step ' + (i + 1))),
        h('button', { class: 'step-btn add', onclick: () => addStep() }, '+ Step'));
    }

    function drawTools() {
      toolBar.replaceChildren();
      if (sel === 'setup') {
        hint.textContent = 'Drag players to their starting spots. Tap a player to give them the ball. Then tap Step 1 to draw cuts and passes.';
        toolBar.append(courtPicker(), h('label', { class: 'check' },
          h('input', { type: 'checkbox', checked: play.defense, onchange: (e) => { play.defense = e.target.checked; touch(); redraw(); } }),
          ' Show defense'), lineupPicker());
        noteWrap.style.display = 'none';
        return;
      }
      noteWrap.style.display = '';
      noteBox.value = play.phases[sel].note || '';
      pending = null;
      stepHint();
      toolBar.append(
        h('div', { class: 'seg' }, ...TOOLS.map(([k, l]) =>
          h('button', { class: 'seg-btn' + (tool === k ? ' on' : ''), onclick: () => { tool = k; drawTools(); } }, l))),
        h('button', { class: 'btn', onclick: () => { play.phases[sel].actions.pop(); touch(); redraw(); drawSteps(); refreshBar(); } }, '↶ Undo'),
        h('details', { class: 'menu step-menu' },
          h('summary', { class: 'btn', 'aria-label': 'Step options' }, '⋯'),
          h('div', { class: 'menu-list' },
            h('button', { class: 'menu-item', onclick: () => { play.phases[sel].actions = []; touch(); drawTools(); redraw(); drawSteps(); refreshBar(); } }, 'Clear this step'),
            h('button', { class: 'menu-item', onclick: () => {
              play.phases.splice(sel + 1, 0, { note: '', actions: [] });
              touch();
              select(sel + 1);
              CS.toast('Step ' + (sel + 1) + ' added');
            } }, 'Insert a step after this one'),
            play.phases.length < 2 ? null : h('button', { class: 'menu-item danger', onclick: () => {
              if (!CS.confirm('Delete step ' + (sel + 1) + '?')) return;
              play.phases.splice(sel, 1);
              touch();
              select(Math.min(sel, play.phases.length - 1));
            } }, 'Delete this step'))));
    }

    /* Start tab: half court or full court */
    function courtPicker() {
      const setCourt = (kind) => {
        if ((play.court || 'half') === kind) return;
        if (kind === 'half') {
          const H = CS.COURT.H;
          const off = play.players.some((p) => p.y > H - 8) || play.phases.some((ph) => ph.actions.some((a) => a.y > H - 8));
          if (off && !CS.confirm('Some players or moves are in the other half. Switching to half court moves them to the half-court line. Continue?')) return;
          play.players.forEach((p) => (p.y = Math.min(p.y, H - 16)));
          play.phases.forEach((ph) => ph.actions.forEach((a) => { if (a.y != null) a.y = Math.min(a.y, H - 16); }));
        }
        play.court = kind;
        touch();
        drawTools();
        redraw();
      };
      return h('div', { class: 'seg', role: 'group', 'aria-label': 'Court' },
        h('button', { class: 'seg-btn' + (CS.isFull(play) ? '' : ' on'), onclick: () => setCourt('half') }, 'Half court'),
        h('button', { class: 'seg-btn' + (CS.isFull(play) ? ' on' : ''), onclick: () => setCourt('full') }, 'Full court'));
    }

    /* Start tab: put real players (number + name) on spots 1-5 */
    function lineupPicker() {
      const roster = CS.state.roster;
      const named = play.players.filter((p) => p.team === 'o' && p.rosterId).length;
      const wrap = h('details', { class: 'lineup', open: lineupOpen, ontoggle: (e) => (lineupOpen = e.target.open) },
        h('summary', { class: 'lineup-title' }, 'Who\'s on the jerseys', h('span', { class: 'muted small' }, named ? ' · ' + named + ' of 5 set' : ' · tap to pick players')));
      if (!roster.length) {
        wrap.append(h('p', { class: 'muted small' }, 'Add players on the ', h('a', { href: '#/team/roster' }, 'Team page'), ' to put their numbers and names on the jerseys.'));
        return wrap;
      }
      const spots = play.players.filter((p) => p.team === 'o');
      const row = h('div', { class: 'lineup-row' });
      spots.forEach((p) => {
        const taken = new Set(spots.filter((q) => q !== p && q.rosterId).map((q) => q.rosterId));
        row.append(h('label', { class: 'lineup-spot' },
          h('span', { class: 'lineup-num' }, p.label),
          h('select', { 'aria-label': 'Player for spot ' + p.label, onchange: (e) => {
            const r = roster.find((x) => x.id === e.target.value);
            if (r) { p.rosterId = r.id; p.num = r.number; p.name = r.name; }
            else { delete p.rosterId; delete p.num; delete p.name; }
            lineupOpen = true; // keep the list open while picking
            touch();
            redraw();
            drawTools();
          } },
            h('option', { value: '' }, 'Spot ' + p.label),
            ...roster.map((r) => h('option', { value: r.id, selected: p.rosterId === r.id, disabled: taken.has(r.id) }, CS.playerLabel(r))))));
      });
      wrap.append(row);
      return wrap;
    }

    // keep jerseys in step with roster edits (renamed players, new numbers)
    play.players.forEach((p) => {
      if (!p.rosterId) return;
      const r = CS.state.roster.find((x) => x.id === p.rosterId);
      if (r) { p.num = r.number; p.name = r.name; }
    });

    function select(v) {
      sel = v;
      halt();
      refreshBar();
      drawSteps();
      drawTools();
      redraw();
    }

    /* pointer interaction: drag a player, or tap a player then tap where they go */
    let pending = null; // player picked by a tap, waiting for the second tap
    let lineupOpen = false;

    // r: how close counts. Generous for picking a player up, tighter for "dropped on a teammate"
    const playerAt = (pt, positions, except, r = 40) => {
      let best = null, bd = r;
      CS.activePlayers(play).forEach((p) => {
        if (p.id === except) return;
        const d = Math.hypot(positions[p.id].x - pt.x, positions[p.id].y - pt.y);
        if (d < bd) { bd = d; best = p.id; }
      });
      return best;
    };
    const label = (pid) => (pid.startsWith('x') ? 'X' : '') + play.players.find((p) => p.id === pid).label;

    function stepHint() {
      if (sel === 'setup') return;
      if (pending) {
        const holder = CS.stepStart(play, sel).holder;
        hint.textContent = tool === 'pass'
          ? 'Now tap the teammate who catches the pass.'
          : tool === 'auto' && pending === holder
            ? 'Now tap a teammate to pass, or open floor to dribble. Tap ' + label(pending) + ' again to cancel.'
            : 'Now tap where ' + label(pending) + ' goes. Tap ' + label(pending) + ' again to cancel.';
      } else {
        hint.textContent = (sel === 0 && !play.phases[0].actions.length && tool === 'auto'
          ? 'Drag the player with the ball to a teammate to pass, or anywhere to dribble. Drag anyone else to cut. (Start sets where players begin.)'
          : TOOLS.find((t) => t[0] === tool)[2] + (tool === 'auto' ? '.' : '. Drag, or tap the player then the spot.')) +
          (play.phases[sel].actions.some((a) => a.type !== 'pass') ? ' Drag the white dot on a line to curve it.' : '');
      }
    }

    /* Smart tool: work out what a gesture means */
    function teammateNear(from, pt) {
      const st = CS.stepStart(play, sel);
      const end = CS.stepEnd(play, sel).pos;
      const to = playerAt(pt, end, from, 28) || playerAt(pt, st.pos, from, 28);
      return to && to.startsWith('o') ? to : null;
    }
    function resolve(pid, pt) {
      if (tool !== 'auto') return tool;
      const st = CS.stepStart(play, sel);
      if (pid === st.holder) return pt && teammateNear(pid, pt) ? 'pass' : 'dribble';
      return 'cut';
    }

    const firstTime = () => !(CS.state.tips && CS.state.tips.drew);
    function drew() {
      if (navigator.vibrate) navigator.vibrate(12);
      if (firstTime()) { CS.state.tips = Object.assign({}, CS.state.tips, { drew: true }); CS.save(); }
    }
    const coachFor = () => {
      if (!firstTime() || sel === 'setup' || play.phases[sel].actions.length || drag || pending) return null;
      return CS.stepStart(play, sel).holder;
    };

    function addMove(pid, pt, type = tool) {
      const from = CS.stepStart(play, sel).pos[pid];
      if (Math.hypot(pt.x - from.x, pt.y - from.y) <= 20) return false;
      play.phases[sel].actions = play.phases[sel].actions.filter((a) => a.type === 'pass' || a.p !== pid);
      play.phases[sel].actions.push({ type, p: pid, x: Math.round(pt.x), y: Math.round(pt.y) });
      touch();
      drew();
      return true;
    }
    function addPass(from, pt) {
      const st = CS.stepStart(play, sel);
      const end = CS.stepEnd(play, sel).pos;
      const to = playerAt(pt, end, from) || playerAt(pt, st.pos, from);
      if (!to || !to.startsWith('o')) {
        CS.toast('Pass to a teammate (a numbered circle)');
        return false;
      }
      play.phases[sel].actions = play.phases[sel].actions.filter((a) => a.type !== 'pass');
      play.phases[sel].actions.push({ type: 'pass', from, to });
      touch();
      drew();
      return true;
    }

    function redrawStep(preview, pointer, target) {
      const st = CS.stepStart(play, sel);
      const end = CS.stepEnd(play, sel).pos;
      if (pointer) end.__ptr = pointer;
      CS.drawScene(svg, play, { pos: st.pos, start: st.pos, end, actions: play.phases[sel].actions, preview, target,
        ballPos: st.holder ? ballOffset(st.pos[st.holder]) : null, handles: true,
        selected: (drag && drag.kind === 'new' && drag.player) || pending, ghosts: CS.ghostsBefore(play, sel) });
    }

    svg.addEventListener('pointerdown', (e) => {
      if (stopAnim || drag) return;
      const pt = CS.svgPoint(svg, e);
      const handle = e.target.closest && e.target.closest('[data-handle]');
      if (sel === 'setup') {
        const pid = playerAt(pt, CS.stepStart(play, 0).pos);
        if (!pid) return;
        drag = { kind: 'setup', player: pid, start: pt, moved: false };
      } else if (e.target.closest && e.target.closest('[data-bend]') && !pending) {
        drag = { kind: 'bend', i: Number(e.target.closest('[data-bend]').getAttribute('data-bend')) };
      } else if (handle && !pending) {
        drag = { kind: 'handle', i: Number(handle.getAttribute('data-handle')) };
      } else {
        const st = CS.stepStart(play, sel);
        const pid = playerAt(pt, st.pos);
        if (pending) {
          // second tap finishes what the first tap started
          const from = pending;
          if (pid === from) { pending = null; stepHint(); redraw(); return; }
          const type = resolve(from, pt);
          if (type === 'pass') {
            if (addPass(from, pt)) pending = null;
            drawSteps(); stepHint(); redraw();
            e.preventDefault();
            return;
          }
          pending = null;
          if (!pid) {
            addMove(from, pt, type);
            drawSteps(); stepHint(); redraw();
            e.preventDefault();
            return;
          }
          // tapped a different player: start over with them (below)
        }
        if (!pid) return;
        if ((tool === 'dribble' || tool === 'pass') && pid !== st.holder) { // Smart never refuses
          CS.toast(st.holder
            ? 'Only player ' + label(st.holder) + ' has the ball right now. Start the ' + tool + ' from them.'
            : 'Nobody has the ball. Go to the Start tab and tap a player to give it to them.');
          return;
        }
        drag = { kind: 'new', player: pid, start: pt, moved: false };
      }
      svg.setPointerCapture(e.pointerId);
      e.preventDefault();
    });

    svg.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const pt = CS.svgPoint(svg, e);
      if (drag.start && Math.hypot(pt.x - drag.start.x, pt.y - drag.start.y) > 6) drag.moved = true;
      if (drag.kind === 'setup') {
        if (!drag.moved) return;
        const p = play.players.find((q) => q.id === drag.player);
        p.x = Math.round(pt.x);
        p.y = Math.round(pt.y);
        redraw();
      } else if (drag.kind === 'handle') {
        const a = play.phases[sel].actions[drag.i];
        a.x = Math.round(pt.x);
        a.y = Math.round(pt.y);
        redraw();
      } else if (drag.kind === 'bend') {
        const a = play.phases[sel].actions[drag.i];
        CS.setBend(CS.stepStart(play, sel).pos[a.p], a, pt);
        redraw();
      } else if (drag.moved) {
        drag.pt = pt;
        const type = resolve(drag.player, pt);
        if (type === 'pass') {
          const mate = teammateNear(drag.player, pt);
          redrawStep({ type: 'pass', from: drag.player, to: mate || '__ptr' }, pt, mate);
        } else redrawStep({ type, p: drag.player, x: pt.x, y: pt.y });
      }
    });

    svg.addEventListener('pointerup', () => {
      if (!drag) return;
      const d = drag;
      drag = null;
      if (d.kind === 'setup') {
        if (!d.moved && d.player.startsWith('o')) play.ball = play.ball === d.player ? null : d.player;
        touch();
      } else if (d.kind === 'handle' || d.kind === 'bend') {
        touch();
      } else if (!d.moved) {
        pending = d.player; // a tap: wait for the second tap
      } else {
        const type = resolve(d.player, d.pt);
        if (type === 'pass') addPass(d.player, d.pt);
        else addMove(d.player, d.pt, type);
        drawSteps();
        refreshBar();
      }
      stepHint();
      redraw();
    });

    // the browser took over the touch (e.g. scrolling): throw the drag away instead of finishing it
    svg.addEventListener('pointercancel', () => {
      if (!drag) return;
      drag = null;
      redraw();
    });

    // iPhone Safari ignores touch-action, so stop the page from scrolling while a piece is being moved
    const holdPage = (e) => { if (drag || pending) e.preventDefault(); };
    svg.addEventListener('touchstart', holdPage, { passive: false });
    svg.addEventListener('touchmove', holdPage, { passive: false });

    /* play-back and step controls right under the court */
    const playBtn = h('button', { class: 'btn primary', onclick: () => {
      if (stopAnim) return halt();
      pending = null;
      playBtn.textContent = '❚❚ Stop';
      stopAnim = CS.animate(svg, play, 0, play.phases.length - 1, {
        onStep: (i) => {
          hint.textContent = 'Step ' + (i + 1) + ' of ' + play.phases.length + (play.phases[i].note ? ': ' + play.phases[i].note : '');
          stepsBar.querySelectorAll('.step-btn').forEach((btn, k) => btn.classList.toggle('playing', k === i + 1));
        },
        onDone: () => halt(),
      });
    } }, '▶ Play');
    const backBtn = h('button', { class: 'btn', onclick: () => select(sel === 'setup' || sel === 0 ? 'setup' : sel - 1) }, '◀ Back');
    const nextBtn = h('button', { class: 'btn', onclick: () => {
      if (sel === 'setup') select(0);
      else if (sel < play.phases.length - 1) select(sel + 1);
      else addStep();
    } });
    function addStep() {
      play.phases.push({ note: '', actions: [] });
      touch();
      select(play.phases.length - 1);
      CS.toast('Step ' + play.phases.length + ': players start where step ' + (play.phases.length - 1) + ' ended');
    }
    function refreshBar() {
      backBtn.disabled = sel === 'setup';
      nextBtn.textContent = sel === 'setup' ? 'Step 1 ▶' : sel < play.phases.length - 1 ? 'Step ' + (sel + 2) + ' ▶' : '+ Next step';
      nextBtn.classList.toggle('primary-soft', sel !== 'setup' && sel === play.phases.length - 1 && play.phases[sel].actions.length > 0);
    }
    function halt() {
      if (stopAnim) stopAnim();
      stopAnim = null;
      playBtn.textContent = '▶ Play';
      stepsBar.querySelectorAll('.playing').forEach((btn) => btn.classList.remove('playing'));
      drawTools();
      redraw();
    }
    CS.onLeave(() => stopAnim && stopAnim());

    const more = h('details', { class: 'menu' },
      h('summary', { class: 'btn' }, 'More ▾'),
      h('div', { class: 'menu-list' },
        h('button', { class: 'menu-item', onclick: () => { more.open = false; CS.videoDialog(play); } }, 'Save as video'),
        h('a', { class: 'menu-item', href: '#/plays/' + play.id + '/print' }, 'Print / save as PDF'),
        h('button', { class: 'menu-item', onclick: () => {
          const c = JSON.parse(JSON.stringify(play));
          c.id = uid();
          c.name += ' (copy)';
          c.updated = Date.now();
          CS.state.plays.push(c);
          CS.save();
          location.hash = '#/plays/' + c.id;
        } }, 'Duplicate'),
        h('button', { class: 'menu-item danger', onclick: () => {
          if (!CS.confirm('Delete "' + play.name + '"?')) return;
          CS.remove('plays', play.id);
          location.hash = '#/plays';
        } }, 'Delete play')));
    const closeMenu = (e) => { if (more.open && !more.contains(e.target)) more.open = false; };
    document.addEventListener('click', closeMenu);
    CS.onLeave(() => document.removeEventListener('click', closeMenu));

    view.append(
      h('div', { class: 'page-head' },
        h('a', { href: '#/plays', class: 'back' }, '← Plays'),
        h('div', { class: 'row gap' },
          h('a', { class: 'btn primary', href: '#/plays/' + play.id + '/watch' }, '▶ Watch'),
          h('button', { class: 'btn', onclick: () => sharePlay(play) }, 'Share'),
          more)),
      h('div', { class: 'row wrap gap' },
        h('input', { class: 'title-input', value: play.name, placeholder: 'Name this play', 'aria-label': 'Play name', onfocus: (e) => e.target.select(), oninput: (e) => { play.name = e.target.value; touch(); } }),
        h('select', { 'aria-label': 'Type', onchange: (e) => { play.kind = e.target.value; touch(); } },
          h('option', { value: 'play', selected: play.kind === 'play' }, 'Play'),
          h('option', { value: 'drill', selected: play.kind === 'drill' }, 'Drill'))),
      stepsBar,
      toolBar,
      h('div', { class: 'court-wrap' }, svg),
      h('div', { class: 'court-bar' }, backBtn, playBtn, nextBtn),
      hint,
      noteWrap,
      h('label', { class: 'field' }, h('span', {}, 'Notes for the whole play'),
        h('textarea', { rows: 3, value: play.notes, oninput: (e) => { play.notes = e.target.value; touch(); } })),
      h('details', { class: 'legend' }, h('summary', {}, 'How to draw'),
        h('ul', {},
          h('li', {}, 'Start tab: drag players into place. Tap a player to give them the ball.'),
          h('li', {}, 'Steps: with Smart on, just drag. The player with the ball dribbles to open floor or passes when you drop on a teammate; anyone else cuts. Use Screen for screens. Tapping works too: tap the player, then the spot.'),
          h('li', {}, 'Everything in one step happens together, and passes happen after the cuts. Tap + Next step to keep going: players start where the last step ended.'),
          h('li', {}, 'Each player can make one move per step. Drawing a new one replaces the old one.'))));
    select(0);
  }

  function sharePlay(play) {
    const data = { ...play };
    delete data.id;
    const url = location.href.split('#')[0] + '#/view/' + CS.encode(data);
    CS.modal('Share "' + play.name + '"',
      h('p', {}, 'Anyone with this link can watch the play and save a copy. They don\'t need an account.'),
      h('input', { class: 'wide', value: url, readonly: true, onfocus: (e) => e.target.select() }),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn primary', onclick: () => CS.copy(url) }, 'Copy link'),
        navigator.share && h('button', { class: 'btn', onclick: () => navigator.share({ title: play.name, url }).catch(() => {}) }, 'Share…')),
      h('p', { class: 'muted small' }, 'The play is stored inside the link itself, so later edits won\'t change a link you already sent.'));
  }

  /* ---------- shared-link viewer ---------- */
  function watchView(view, id) {
    const play = CS.find('plays', id);
    if (!play) return notFound(view);
    document.body.classList.add('watching');
    const player = CS.PlayPlayer(play, { big: true, autoplay: true });
    document.addEventListener('keydown', player.keys);
    CS.onLeave(() => {
      document.body.classList.remove('watching');
      document.removeEventListener('keydown', player.keys);
      player.destroy();
    });
    view.append(h('div', { class: 'watch' },
      h('div', { class: 'watch-head' },
        h('h1', {}, play.name),
        h('div', { class: 'row gap' },
          h('button', { class: 'btn', onclick: () => { player.pause(); CS.videoDialog(play); } }, 'Save video'),
          h('a', { class: 'btn', href: '#/plays/' + id }, '✕ Close'))),
      player,
      play.notes ? h('p', { class: 'watch-notes pre' }, play.notes) : ''));
  }

  function sharedView(view, code) {
    let play;
    try {
      play = CS.decode(code);
      if (!play.players || !play.phases) throw new Error('bad');
    } catch (e) {
      view.append(h('p', { class: 'empty' }, 'This link looks broken. Ask for it again.'));
      return;
    }
    const player = CS.PlayPlayer(play, { big: true, autoplay: true });
    document.addEventListener('keydown', player.keys);
    CS.onLeave(() => { document.removeEventListener('keydown', player.keys); player.destroy(); });
    view.append(
      h('div', { class: 'page-head' },
        h('h1', {}, play.name || 'Shared play'),
        h('button', { class: 'btn primary', onclick: () => {
          const c = { ...JSON.parse(JSON.stringify(play)), id: uid(), updated: Date.now() };
          CS.state.plays.push(c);
          CS.save();
          CS.toast('Saved to your plays');
          location.hash = '#/plays/' + c.id;
        } }, 'Save to my plays')),
      player,
      play.notes ? h('div', { class: 'panel' }, h('h3', {}, 'Notes'), h('p', { class: 'pre' }, play.notes)) : '');
  }

  /* ---------- print ---------- */
  function printView(view, id) {
    const play = CS.find('plays', id);
    if (!play) return notFound(view);
    const steps = h('div', { class: 'print-grid' });
    play.phases.forEach((ph, i) => {
      const svg = CS.newCourtSvg();
      CS.drawStep(svg, play, i);
      steps.append(h('div', { class: 'print-step' }, h('div', { class: 'print-step-title' }, 'Step ' + (i + 1)), svg,
        ph.note && h('p', {}, ph.note)));
    });
    view.append(
      h('div', { class: 'page-head no-print' },
        h('a', { href: '#/plays/' + id, class: 'back' }, '← Back to editor'),
        h('button', { class: 'btn primary', onclick: () => window.print() }, 'Print or save as PDF')),
      h('h1', {}, play.name),
      play.notes && h('p', { class: 'pre' }, play.notes),
      steps);
  }

  function notFound(view) {
    view.append(h('p', { class: 'empty' }, 'That play no longer exists. ', h('a', { href: '#/plays' }, 'Back to plays')));
  }

  CS.route(/^\/plays$/, listView, 'plays');
  CS.route(/^\/plays\/([\w-]+)$/, editorView, 'plays');
  CS.route(/^\/plays\/([\w-]+)\/print$/, printView, 'plays');
  CS.route(/^\/plays\/([\w-]+)\/watch$/, watchView, 'plays');
  CS.route(/^\/view\/([\w-]+)$/, sharedView, 'plays');
})();
