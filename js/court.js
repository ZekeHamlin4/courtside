/* Courtside: half-court drawing and play scene rendering.
   Coordinates: 1 unit = 0.1 ft. Baseline at y=0, hoop at top, half-court line at y=470. */
(function () {
  const { s } = CS;
  const W = 500, H = 470;
  const HOOP = { x: 250, y: 52.5 };
  CS.COURT = { W, H, HOOP };
  /* Full court = the normal half court on top, plus the same half turned around below it (y 470-940). */
  CS.isFull = (play) => play && play.court === 'full';
  CS.courtHeight = (play) => (CS.isFull(play) ? H * 2 : H);

  /* Team logo: eight-point compass star with an "O" in the middle, drawn as vectors.
     Centered on (cx, cy); r is the length of the long points. */
  CS.logoGroup = (cx, cy, r, mono) => {
    const g = s('g', { class: 'team-logo', transform: `translate(${cx},${cy}) scale(${r / 50})` });
    const pt = (ang, rad) => [Math.cos(ang) * rad, Math.sin(ang) * rad];
    const light = mono || '#66ccff', dark = mono || '#3399ff';
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      const tip = pt(a, i % 2 ? 36 : 50);
      const left = pt(a - Math.PI / 8, 22);
      const right = pt(a + Math.PI / 8, 22);
      g.append(
        s('polygon', { points: [[0, 0], tip, left].map((p) => p.join(',')).join(' '), fill: light, opacity: mono ? 0.75 : 1 }),
        s('polygon', { points: [[0, 0], tip, right].map((p) => p.join(',')).join(' '), fill: dark }));
    }
    g.append(
      s('circle', { r: 19, fill: mono ? 'none' : '#fff', stroke: mono || '#9fd5ff', 'stroke-width': 3 }),
      s('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', y: 1, fill: mono || '#0b2a55', 'font-size': 30, 'font-weight': 700,
        'font-family': 'Georgia, "Times New Roman", serif' }, 'O'));
    return g;
  };

  /* Court drawing is built once and cloned for every frame. */
  let courtTemplate = null, fullTemplate = null;
  function courtLines(full) {
    if (full) {
      if (!fullTemplate) {
        const half = courtLines(false);
        const other = courtLines(false);
        other.setAttribute('transform', `translate(${W},${H * 2}) rotate(180)`);
        fullTemplate = s('g', { class: 'court full' }, half, other);
      }
      return fullTemplate.cloneNode(true);
    }
    if (courtTemplate) return courtTemplate.cloneNode(true);
    const LINE = '#fbf6ee';
    const line = { fill: 'none', stroke: LINE, 'stroke-width': 3, 'stroke-linecap': 'round' };
    const g = s('g', { class: 'court' });
    // maple boards: narrow vertical planks with slightly different tones and staggered seams
    const tones = ['#e2b47c', '#dcab72', '#e6ba84', '#d9a76c', '#e0b079', '#dfae75'];
    for (let i = 0; i < 25; i++) {
      const x = i * 20;
      g.append(s('rect', { x, y: 0, width: 20, height: H, fill: tones[(i * 7) % tones.length] }));
      const seam = 60 + ((i * 137) % 300);
      g.append(s('line', { x1: x + 0.5, y1: seam, x2: x + 19.5, y2: seam, stroke: 'rgba(90,50,15,0.12)', 'stroke-width': 1 }));
      g.append(s('line', { x1: x, y1: 0, x2: x, y2: H, stroke: 'rgba(90,50,15,0.10)', 'stroke-width': 1 }));
    }
    // soft gym-light sheen without gradients (no ids needed)
    g.append(s('ellipse', { cx: 250, cy: 250, rx: 260, ry: 200, fill: 'rgba(255,245,225,0.16)' }));
    g.append(
      // painted key
      s('rect', { x: 170, y: 0, width: 160, height: 190, fill: 'var(--court-paint, #0d3b7a)', opacity: 0.94 }),
      s('rect', { x: 170, y: 0, width: 160, height: 190, ...line }),
      // lane hash marks
      ...[70, 100, 130, 160].flatMap((y) => [
        s('line', { x1: 160, y1: y, x2: 170, y2: y, stroke: LINE, 'stroke-width': 3 }),
        s('line', { x1: 330, y1: y, x2: 340, y2: y, stroke: LINE, 'stroke-width': 3 }),
      ]),
      // free-throw circle (top half solid, bottom half dashed)
      s('path', { d: 'M190 190 A60 60 0 0 0 310 190', ...line }),
      s('path', { d: 'M190 190 A60 60 0 0 1 310 190', ...line, 'stroke-dasharray': '10 9' }),
      // three-point line
      s('path', { d: 'M30 0 L30 142 A237.5 237.5 0 0 0 470 142 L470 0', ...line }),
      // restricted area
      s('path', { d: 'M210 52.5 A40 40 0 0 0 290 52.5', ...line, 'stroke-width': 2 }),
      // center circle with painted logo disc
      s('path', { d: 'M190 470 A60 60 0 0 1 310 470 Z', fill: 'var(--court-paint, #0d3b7a)', opacity: 0.94 }),
      s('path', { d: 'M190 470 A60 60 0 0 1 310 470', ...line }),
      // sidelines
      s('rect', { x: 1.5, y: 1.5, width: W - 3, height: H - 3, ...line, 'stroke-width': 4 }),
      // backboard, rim and net
      s('line', { x1: 220, y1: 40, x2: 280, y2: 40, stroke: '#fff', 'stroke-width': 5, 'stroke-linecap': 'round' }),
      s('line', { x1: 250, y1: 40, x2: 250, y2: 45, stroke: '#fff', 'stroke-width': 3 }),
      s('circle', { cx: HOOP.x, cy: HOOP.y + 1.5, r: 8, fill: 'rgba(0,0,0,0.18)' }),
      s('circle', { cx: HOOP.x, cy: HOOP.y, r: 7.5, fill: 'rgba(255,255,255,0.35)', stroke: '#ff5a1f', 'stroke-width': 3 })
    );
    // team logo painted in the key, below the basket (on top of the lane lines)
    g.append(CS.logoGroup(250, 124, 42));
    courtTemplate = g;
    return g.cloneNode(true);
  }

  const shorten = (a, b, d0, d1) => {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    return {
      a: { x: a.x + ux * d0, y: a.y + uy * d0 },
      b: { x: b.x - ux * d1, y: b.y - uy * d1 },
      ux, uy, len,
    };
  };

  function arrowHead(b, ux, uy, color) {
    const L = 11, Wd = 6;
    const px = -uy, py = ux;
    const pts = [
      [b.x, b.y],
      [b.x - ux * L + px * Wd, b.y - uy * L + py * Wd],
      [b.x - ux * L - px * Wd, b.y - uy * L - py * Wd],
    ];
    return s('polygon', { points: pts.map((p) => p.join(',')).join(' '), fill: color });
  }

  /* Draw one action as an arrow. start = positions at the start of the step, end = positions at the end. */
  function drawAction(a, start, end, opts = {}) {
    const color = opts.color || '#16181d';
    const g = s('g', { class: 'action', opacity: opts.opacity ?? 1 });
    if (a.type === 'pass') {
      const from = start[a.from], to = end[a.to] || start[a.to];
      if (!from || !to) return g;
      const { a: p0, b: p1, ux, uy } = shorten(from, to, 16, 18);
      g.append(
        s('line', { x1: p0.x, y1: p0.y, x2: p1.x - ux * 8, y2: p1.y - uy * 8, stroke: color, 'stroke-width': 3, 'stroke-dasharray': '9 7' }),
        arrowHead(p1, ux, uy, color)
      );
      return g;
    }
    const from = start[a.p];
    if (!from) return g;
    const path = trimPath(samplePath(from, a), 16, a.type === 'cut' ? 8 : 0);
    if (!path) return g;
    const last = path[path.length - 1], prev = path[path.length - 2];
    const dl = Math.hypot(last.x - prev.x, last.y - prev.y) || 1;
    const ux = (last.x - prev.x) / dl, uy = (last.y - prev.y) / dl;
    const pts = (list) => list.map((p) => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ');
    if (a.type === 'screen') {
      const px = -uy, py = ux;
      g.append(
        s('polyline', { points: pts(path), fill: 'none', stroke: color, 'stroke-width': 3, 'stroke-linejoin': 'round' }),
        s('line', { x1: last.x + px * 12, y1: last.y + py * 12, x2: last.x - px * 12, y2: last.y - py * 12, stroke: color, 'stroke-width': 4 }));
    } else if (a.type === 'dribble') {
      // zig-zag that follows the (possibly curved) path, ending in a straight bit before the arrow head
      const zig = trimPath(path, 0, 14) || path;
      const out = [zig[0]];
      let dist = 0, nextMark = 6, side = 1;
      for (let i = 1; i < zig.length; i++) {
        const p0 = zig[i - 1], p1 = zig[i];
        const seg = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        while (seg > 0 && dist + seg >= nextMark) {
          const t = (nextMark - dist) / seg;
          const tx = (p1.x - p0.x) / seg, ty = (p1.y - p0.y) / seg;
          out.push({ x: p0.x + (p1.x - p0.x) * t - ty * 7 * side, y: p0.y + (p1.y - p0.y) * t + tx * 7 * side });
          side = -side;
          nextMark += 12;
        }
        dist += seg;
      }
      out.push(zig[zig.length - 1], last);
      g.append(
        s('polyline', { points: pts(out), fill: 'none', stroke: color, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }),
        arrowHead(last, ux, uy, color));
    } else {
      const tip = { x: last.x + ux * 8, y: last.y + uy * 8 };
      g.append(
        s('polyline', { points: pts(path), fill: 'none', stroke: color, 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
        arrowHead(tip, ux, uy, color));
    }
    return g;
  }

  /* ---------- curved moves ----------
     A move may have a bend point (cx, cy): the path is a smooth curve from the player to (x, y). */
  const control = (from, a) => (a.cx != null ? { x: a.cx, y: a.cy } : { x: (from.x + a.x) / 2, y: (from.y + a.y) / 2 });
  CS.curveAt = (from, a, t) => {
    const c = control(from, a), u = 1 - t;
    return { x: u * u * from.x + 2 * u * t * c.x + t * t * a.x, y: u * u * from.y + 2 * u * t * c.y + t * t * a.y };
  };
  /* the point the bend handle sits on (middle of the curve) */
  CS.curveMid = (from, a) => CS.curveAt(from, a, 0.5);
  /* set the bend so the curve passes through point m; straight again if m is close to the middle of the line */
  CS.setBend = (from, a, m) => {
    const mid = { x: (from.x + a.x) / 2, y: (from.y + a.y) / 2 };
    if (Math.hypot(m.x - mid.x, m.y - mid.y) < 8) { delete a.cx; delete a.cy; return; }
    a.cx = Math.round(2 * m.x - mid.x);
    a.cy = Math.round(2 * m.y - mid.y);
  };
  function samplePath(from, a) {
    const n = a.cx != null ? 40 : 2;
    const out = [];
    for (let i = 0; i <= n; i++) out.push(CS.curveAt(from, a, i / n));
    if (n === 2) out.splice(1, 1);
    return out;
  }
  /* cut d0 units off the start and d1 off the end of a polyline; null if nothing is left */
  function trimPath(path, d0, d1) {
    const lens = [0];
    for (let i = 1; i < path.length; i++) lens.push(lens[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
    const total = lens[lens.length - 1];
    if (total - d0 - d1 < 4) return null;
    const at = (d) => {
      let i = 1;
      while (i < path.length - 1 && lens[i] < d) i++;
      const seg = lens[i] - lens[i - 1] || 1, t = (d - lens[i - 1]) / seg;
      return { i, p: { x: path[i - 1].x + (path[i].x - path[i - 1].x) * t, y: path[i - 1].y + (path[i].y - path[i - 1].y) * t } };
    };
    const A = at(d0), B = at(total - d1);
    return [A.p, ...path.slice(A.i, B.i), B.p];
  }

  /* what goes on the jersey: the player's real number if one is picked, otherwise the spot number */
  const jersey = (p) => (p.num !== undefined && p.num !== null && String(p.num).trim() !== '' ? String(p.num).trim().slice(0, 3) : p.label);
  const shortName = (n) => { const first = String(n).trim().split(/\s+/)[0]; return first.length > 10 ? first.slice(0, 9) + '…' : first; };

  function drawPlayer(p, pos, opts = {}) {
    const g = s('g', { class: 'player' + (opts.selected ? ' selected' : ''), 'data-id': p.id, transform: `translate(${pos.x},${pos.y})` });
    if (opts.selected) g.append(s('circle', { r: 22, fill: 'rgba(255,200,40,0.35)', stroke: '#ffc928', 'stroke-width': 2.5 }));
    g.append(s('ellipse', { cx: 1.5, cy: 5, rx: 15, ry: 13, fill: 'rgba(40,20,5,0.28)' }));
    if (p.team === 'o') {
      g.append(
        s('circle', { r: 16, fill: 'var(--court-jersey, #0b2a55)', stroke: '#fff', 'stroke-width': 2.5 }),
        s('path', { d: 'M-11 -6 A13 13 0 0 1 6 -12', fill: 'none', stroke: 'rgba(255,255,255,0.28)', 'stroke-width': 3, 'stroke-linecap': 'round' }),
        s('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', y: 1, fill: '#fff', 'font-weight': 700, 'font-family': 'var(--font-display)',
          'font-size': String(jersey(p)).length > 2 ? 13 : 18 }, jersey(p))
      );
      if (p.name) {
        const name = shortName(p.name);
        const w = name.length * 6.4 + 12;
        g.append(s('g', { class: 'name-tag' },
          s('rect', { x: -w / 2, y: 19, width: w, height: 16, rx: 8, fill: 'var(--court-jersey, #0b2a55)', stroke: '#fff', 'stroke-width': 1.2 }),
          s('text', { y: 27.5, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: '#fff', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-display)' }, name)));
      }
    } else {
      g.append(
        s('circle', { r: 16, fill: 'rgba(255,255,255,0.92)', stroke: '#c62a2a', 'stroke-width': 2.5 }),
        s('path', { d: 'M-6 -6 L6 6 M6 -6 L-6 6', stroke: '#c62a2a', 'stroke-width': 3.5, 'stroke-linecap': 'round' }),
        s('text', { x: 12, y: -11, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: '#fff', stroke: '#c62a2a', 'stroke-width': 3, 'paint-order': 'stroke', 'font-size': 11, 'font-weight': 800, 'font-family': 'var(--font-display)' }, p.label)
      );
    }
    return g;
  }

  function drawBall(pos, lift = 0) {
    // lift (0..1) makes a pass look like it travels through the air: bigger ball, shadow further below
    return s('g', { transform: `translate(${pos.x},${pos.y}) scale(${1 + lift * 0.4})`, 'pointer-events': 'none' },
      s('circle', { r: 8 - lift * 2, cy: 2 + lift * 9, fill: `rgba(40,20,5,${0.3 - lift * 0.12})` }),
      s('circle', { r: 8, fill: '#f47a20', stroke: '#5a2a08', 'stroke-width': 1.4 }),
      s('path', { d: 'M-8 0 H8 M0 -8 V8 M-5.5 -5.8 Q-1.5 0 -5.5 5.8 M5.5 -5.8 Q1.5 0 5.5 5.8', fill: 'none', stroke: '#5a2a08', 'stroke-width': 1 }));
  }

  /* scene = { pos, ballPos, actions, start, end, handles } */
  CS.drawScene = (svg, play, scene) => {
    const full = CS.isFull(play);
    const vb = `0 0 ${W} ${full ? H * 2 : H}`;
    if (svg.getAttribute('viewBox') !== vb) {
      svg.setAttribute('viewBox', vb);
      svg.classList.toggle('full', full);
      svg.setAttribute('aria-label', full ? 'Basketball full court' : 'Basketball half court');
    }
    svg.replaceChildren();
    svg.append(courtLines(full));
    const players = CS.activePlayers(play);
    if (scene.ghosts && scene.ghosts.length) {
      // earlier steps, faint, so the whole play can be seen taking shape
      const g = s('g', { class: 'ghosts', opacity: 0.28 });
      scene.ghosts.forEach((gh) => gh.actions.forEach((a) => g.append(drawAction(a, gh.start, gh.end))));
      svg.append(g);
    }
    if (scene.actions && scene.start) {
      const g = s('g');
      scene.actions.forEach((a) => g.append(drawAction(a, scene.start, scene.end || scene.start, scene.actionOpts)));
      if (scene.preview) g.append(drawAction(scene.preview, scene.start, scene.end || scene.start, { color: '#3399ff' }));
      svg.append(g);
    }
    if (scene.handles) {
      scene.actions.forEach((a, i) => {
        if (a.type === 'pass') return;
        const from = scene.start[a.p];
        if (from && Math.hypot(a.x - from.x, a.y - from.y) > 45) {
          const m = CS.curveMid(from, a);
          // big invisible circle around each dot so it is easy to grab with a finger
          svg.append(s('g', { class: 'handle bend', 'data-bend': i },
            s('circle', { cx: m.x, cy: m.y, r: 24, fill: 'rgba(0,0,0,0)' }),
            s('circle', { cx: m.x, cy: m.y, r: 8, fill: '#fff', stroke: '#3399ff', 'stroke-width': 2.5 })));
        }
        svg.append(s('g', { class: 'handle', 'data-handle': i },
          s('circle', { cx: a.x, cy: a.y, r: 24, fill: 'rgba(0,0,0,0)' }),
          s('circle', { cx: a.x, cy: a.y, r: 10, fill: 'rgba(51,153,255,0.25)', stroke: '#3399ff', 'stroke-width': 2 })));
      });
    }
    const pg = s('g');
    players.forEach((p) => pg.append(drawPlayer(p, scene.pos[p.id], { selected: scene.selected === p.id })));
    svg.append(pg);
    if (scene.target && scene.pos[scene.target]) {
      // the teammate who will catch the pass being dragged
      const t = scene.pos[scene.target];
      svg.append(s('circle', { class: 'target-ring', cx: t.x, cy: t.y, r: 24, fill: 'rgba(102,204,255,0.25)', stroke: '#66ccff', 'stroke-width': 3, 'pointer-events': 'none' }));
    }
    if (scene.ballPos) {
      svg.append(drawBall(scene.ballPos, scene.ballLift || 0));
    }
    if (scene.coach && scene.pos[scene.coach]) {
      // first-time nudge: "drag me" on the player with the ball
      const c = scene.pos[scene.coach];
      const below = c.y < 120;
      const by = below ? c.y + 32 : c.y - 54;
      svg.append(s('g', { class: 'coach', 'pointer-events': 'none' },
        s('circle', { class: 'coach-ring', cx: c.x, cy: c.y, r: 22, fill: 'none', stroke: '#66ccff', 'stroke-width': 3 }),
        s('rect', { x: c.x - 50, y: by, width: 100, height: 24, rx: 12, fill: '#3399ff' }),
        s('text', { x: c.x, y: by + 12.5, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: '#fff', 'font-size': 14, 'font-weight': 700, 'font-family': 'var(--font-display)' }, 'Drag me')));
    }
  };

  CS.newCourtSvg = (cls) =>
    s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'court-svg ' + (cls || ''), role: 'img', 'aria-label': 'Basketball half court' });

  CS.svgPoint = (svg, evt) => {
    const pt = svg.createSVGPoint();
    pt.x = evt.clientX;
    pt.y = evt.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    const height = svg.viewBox.baseVal.height || H;
    return { x: Math.max(8, Math.min(W - 8, p.x)), y: Math.max(8, Math.min(height - 8, p.y)) };
  };
})();
