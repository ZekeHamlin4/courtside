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
      else pos[a.p] = lerp(start[a.p], { x: a.x, y: a.y }, e);
    }
    let ballPos;
    if (pass && pos[pass.from] && pos[pass.to]) {
      // the pass leaves in the second half of the step so cuts happen first
      const pt = Math.max(0, Math.min(1, (t - 0.35) / 0.6));
      ballPos = lerp(ballOffset(pos[pass.from]), ballOffset(pos[pass.to]), ease(pt));
    } else if (holder && pos[holder]) ballPos = ballOffset(pos[holder]);
    return { pos, ballPos };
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

  /* ---------- reusable animated player (viewer, practice run) ---------- */
  CS.PlayPlayer = (play, opts = {}) => {
    const svg = CS.newCourtSvg();
    let idx = 0, stop = null, speed = 1;
    const note = h('div', { class: 'step-note' });
    const label = h('span', { class: 'muted' });
    const playBtn = h('button', { class: 'btn primary', onclick: () => (stop ? halt() : run(0)) }, '▶ Play');
    const show = () => {
      CS.drawStep(svg, play, idx);
      note.textContent = play.phases[idx].note || '';
      label.textContent = `Step ${idx + 1} of ${play.phases.length}`;
    };
    const halt = () => {
      stop && stop();
      stop = null;
      playBtn.textContent = '▶ Play';
      show();
    };
    const run = (from) => {
      stop && stop();
      playBtn.textContent = '■ Stop';
      stop = CS.animate(svg, play, from, play.phases.length - 1, {
        speed,
        onStep: (i) => {
          idx = i;
          note.textContent = play.phases[i].note || '';
          label.textContent = `Step ${i + 1} of ${play.phases.length}`;
        },
        onDone: () => {
          stop = null;
          playBtn.textContent = '▶ Play';
        },
      });
    };
    const speedSel = h('select', { onchange: (e) => (speed = Number(e.target.value)), 'aria-label': 'Speed' },
      h('option', { value: '0.5' }, '0.5×'), h('option', { value: '1', selected: true }, '1×'), h('option', { value: '1.5' }, '1.5×'));
    const el = h('div', { class: 'play-player' },
      svg,
      h('div', { class: 'row wrap gap' },
        playBtn,
        h('button', { class: 'btn', onclick: () => { halt(); idx = Math.max(0, idx - 1); show(); } }, '◀ Step'),
        h('button', { class: 'btn', onclick: () => { halt(); idx = Math.min(play.phases.length - 1, idx + 1); show(); } }, 'Step ▶'),
        speedSel, label),
      note);
    show();
    el.destroy = () => stop && stop();
    return el;
  };

  /* ---------- list ---------- */
  function listView(view) {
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
          h('button', { class: 'btn primary', onclick: () => create('play') }, '+ Draw a play')));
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
          h('button', { class: 'btn', onclick: () => create('drill') }, '+ New drill'))),
      h('div', { class: 'row wrap gap toolbar' }, tabs,
        h('input', { type: 'search', placeholder: 'Search…', oninput: (e) => { q = e.target.value; draw(); } })),
      grid);
    draw();
  }

  /* ---------- editor ---------- */
  const TOOLS = [
    ['cut', 'Cut', 'Move a player without the ball'],
    ['dribble', 'Dribble', 'Player with the ball dribbles'],
    ['pass', 'Pass', 'Drag from the ball handler to a teammate'],
    ['screen', 'Screen', 'Move to set a screen'],
  ];

  function editorView(view, id) {
    const play = CS.find('plays', id);
    if (!play) return notFound(view);
    let sel = 'setup'; // 'setup' or step index
    let tool = 'cut';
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
        CS.drawStep(svg, play, sel, { handles: true, preview, selected: drag && drag.kind === 'new' ? drag.player : null });
      }
    }

    function drawSteps() {
      stepsBar.replaceChildren(
        h('button', { class: 'step-btn' + (sel === 'setup' ? ' on' : ''), onclick: () => select('setup') }, 'Start'),
        ...play.phases.map((ph, i) =>
          h('button', { class: 'step-btn' + (sel === i ? ' on' : ''), onclick: () => select(i) }, 'Step ' + (i + 1))),
        h('button', { class: 'step-btn add', onclick: () => {
          play.phases.push({ note: '', actions: [] });
          touch();
          select(play.phases.length - 1);
        } }, '+ Step'));
    }

    function drawTools() {
      toolBar.replaceChildren();
      if (sel === 'setup') {
        hint.textContent = 'Drag players to their starting spots. Tap an offensive player to give them the ball.';
        toolBar.append(h('label', { class: 'check' },
          h('input', { type: 'checkbox', checked: play.defense, onchange: (e) => { play.defense = e.target.checked; touch(); redraw(); } }),
          ' Show defense'));
        noteWrap.style.display = 'none';
        return;
      }
      noteWrap.style.display = '';
      noteBox.value = play.phases[sel].note || '';
      hint.textContent = TOOLS.find((t) => t[0] === tool)[2] + '. Drag the orange dots to adjust where a player ends up.';
      toolBar.append(
        h('div', { class: 'seg' }, ...TOOLS.map(([k, l]) =>
          h('button', { class: 'seg-btn' + (tool === k ? ' on' : ''), onclick: () => { tool = k; drawTools(); } }, l))),
        h('button', { class: 'btn', onclick: () => { play.phases[sel].actions.pop(); touch(); redraw(); drawSteps(); } }, '↶ Undo'),
        h('button', { class: 'btn', onclick: () => { play.phases[sel].actions = []; touch(); redraw(); drawSteps(); } }, 'Clear step'),
        ...(play.phases.length < 2 ? [] : [h('button', { class: 'btn danger-ghost', onclick: () => {
          if (!CS.confirm('Delete step ' + (sel + 1) + '?')) return;
          play.phases.splice(sel, 1);
          touch();
          select(Math.min(sel, play.phases.length - 1));
        } }, 'Delete step')]));
    }

    function select(v) {
      sel = v;
      halt();
      drawSteps();
      drawTools();
      redraw();
    }

    /* pointer interaction */
    const playerAt = (pt, positions, except) => {
      let best = null, bd = 30;
      CS.activePlayers(play).forEach((p) => {
        if (p.id === except) return;
        const d = Math.hypot(positions[p.id].x - pt.x, positions[p.id].y - pt.y);
        if (d < bd) { bd = d; best = p.id; }
      });
      return best;
    };

    svg.addEventListener('pointerdown', (e) => {
      if (stopAnim) return;
      const pt = CS.svgPoint(svg, e);
      const handle = e.target.closest && e.target.closest('[data-handle]');
      if (sel === 'setup') {
        const st = CS.stepStart(play, 0);
        const pid = playerAt(pt, st.pos);
        if (!pid) return;
        drag = { kind: 'setup', player: pid, start: pt, moved: false };
      } else if (handle) {
        drag = { kind: 'handle', i: Number(handle.getAttribute('data-handle')) };
      } else {
        const st = CS.stepStart(play, sel);
        const pid = playerAt(pt, st.pos);
        if (!pid) return;
        const isOff = pid.startsWith('o');
        if ((tool === 'dribble' || tool === 'pass') && pid !== st.holder) {
          CS.toast(st.holder ? 'Only the player with the ball can ' + tool : 'Nobody has the ball. Set it on the Start tab.');
          return;
        }
        if (tool === 'pass' && !isOff) return;
        drag = { kind: 'new', player: pid, holder: st.holder };
      }
      svg.setPointerCapture(e.pointerId);
      e.preventDefault();
    });

    svg.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const pt = CS.svgPoint(svg, e);
      if (drag.kind === 'setup') {
        if (Math.hypot(pt.x - drag.start.x, pt.y - drag.start.y) > 4) drag.moved = true;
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
      } else {
        drag.pt = pt;
        const preview = tool === 'pass'
          ? { type: 'pass', from: drag.player, to: '__ptr' }
          : { type: tool, p: drag.player, x: pt.x, y: pt.y };
        if (tool === 'pass') {
          // draw to pointer: temporarily inject pointer position
          const st = CS.stepStart(play, sel);
          const end = CS.stepEnd(play, sel).pos;
          end.__ptr = pt;
          CS.drawScene(svg, play, { pos: st.pos, start: st.pos, end, actions: play.phases[sel].actions, preview,
            ballPos: st.holder ? ballOffset(st.pos[st.holder]) : null, handles: true, selected: drag.player });
        } else redraw(preview);
      }
    });

    const endDrag = () => {
      if (!drag) return;
      const d = drag;
      drag = null;
      if (d.kind === 'setup') {
        if (!d.moved && d.player.startsWith('o')) {
          play.ball = play.ball === d.player ? null : d.player;
        }
        touch();
      } else if (d.kind === 'handle') {
        touch();
      } else if (d.pt) {
        const acts = play.phases[sel].actions;
        if (tool === 'pass') {
          const st = CS.stepStart(play, sel);
          const end = CS.stepEnd(play, sel).pos;
          const to = playerAt(d.pt, end, d.player) || playerAt(d.pt, st.pos, d.player);
          if (to && to.startsWith('o')) {
            play.phases[sel].actions = acts.filter((a) => a.type !== 'pass');
            play.phases[sel].actions.push({ type: 'pass', from: d.player, to });
            touch();
          } else CS.toast('Drop the pass on a teammate');
        } else {
          const st = CS.stepStart(play, sel);
          const from = st.pos[d.player];
          if (Math.hypot(d.pt.x - from.x, d.pt.y - from.y) > 20) {
            play.phases[sel].actions = acts.filter((a) => a.type === 'pass' || a.p !== d.player);
            play.phases[sel].actions.push({ type: tool, p: d.player, x: Math.round(d.pt.x), y: Math.round(d.pt.y) });
            touch();
          }
        }
        drawSteps();
      }
      redraw();
    };
    svg.addEventListener('pointerup', endDrag);
    svg.addEventListener('pointercancel', endDrag);

    /* animation */
    const animBtn = h('button', { class: 'btn primary', onclick: () => {
      if (stopAnim) return halt();
      animBtn.textContent = '■ Stop';
      const from = 0;
      stopAnim = CS.animate(svg, play, from, play.phases.length - 1, {
        onStep: (i) => { hint.textContent = 'Step ' + (i + 1) + (play.phases[i].note ? ': ' + play.phases[i].note : ''); },
        onDone: () => halt(),
      });
    } }, '▶ Animate');
    function halt() {
      if (stopAnim) stopAnim();
      stopAnim = null;
      animBtn.textContent = '▶ Animate';
      drawTools();
      redraw();
    }
    CS.onLeave(() => stopAnim && stopAnim());

    view.append(
      h('div', { class: 'page-head' },
        h('a', { href: '#/plays', class: 'back' }, '← Plays'),
        h('div', { class: 'row wrap gap' },
          animBtn,
          h('button', { class: 'btn', onclick: () => sharePlay(play) }, 'Share'),
          h('a', { class: 'btn', href: '#/plays/' + play.id + '/print' }, 'Print / PDF'),
          h('button', { class: 'btn', onclick: () => {
            const c = JSON.parse(JSON.stringify(play));
            c.id = uid();
            c.name += ' (copy)';
            c.updated = Date.now();
            CS.state.plays.push(c);
            CS.save();
            location.hash = '#/plays/' + c.id;
          } }, 'Duplicate'),
          h('button', { class: 'btn danger-ghost', onclick: () => {
            if (!CS.confirm('Delete "' + play.name + '"?')) return;
            CS.remove('plays', play.id);
            location.hash = '#/plays';
          } }, 'Delete'))),
      h('div', { class: 'row wrap gap' },
        h('input', { class: 'title-input', value: play.name, 'aria-label': 'Name', oninput: (e) => { play.name = e.target.value; touch(); } }),
        h('select', { 'aria-label': 'Type', onchange: (e) => { play.kind = e.target.value; touch(); } },
          h('option', { value: 'play', selected: play.kind === 'play' }, 'Play'),
          h('option', { value: 'drill', selected: play.kind === 'drill' }, 'Drill'))),
      stepsBar,
      toolBar,
      h('div', { class: 'court-wrap' }, svg),
      hint,
      noteWrap,
      h('label', { class: 'field' }, h('span', {}, 'Notes for the whole play'),
        h('textarea', { rows: 3, value: play.notes, oninput: (e) => { play.notes = e.target.value; touch(); } })),
      h('details', { class: 'legend' }, h('summary', {}, 'How to draw'),
        h('ul', {},
          h('li', {}, 'Start tab: drag players into place. Tap a player to give them the ball.'),
          h('li', {}, 'Steps: pick a tool, then drag from a player to where they go. Everything in one step happens at the same time.'),
          h('li', {}, 'Pass: drag from the player with the ball onto a teammate. Passes happen after the cuts in that step.'),
          h('li', {}, 'Each player can make one move per step. Drawing a new one replaces the old one.'))));
    select(play.phases[0].actions.length ? 0 : 'setup');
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
  function sharedView(view, code) {
    let play;
    try {
      play = CS.decode(code);
      if (!play.players || !play.phases) throw new Error('bad');
    } catch (e) {
      view.append(h('p', { class: 'empty' }, 'This link looks broken. Ask for it again.'));
      return;
    }
    const player = CS.PlayPlayer(play);
    CS.onLeave(() => player.destroy());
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
  CS.route(/^\/view\/([\w-]+)$/, sharedView, 'plays');
})();
