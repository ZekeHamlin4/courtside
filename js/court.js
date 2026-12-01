/* Courtside: half-court drawing and play scene rendering.
   Coordinates: 1 unit = 0.1 ft. Baseline at y=0, hoop at top, half-court line at y=470. */
(function () {
  const { s } = CS;
  const W = 500, H = 470;
  const HOOP = { x: 250, y: 52.5 };
  CS.COURT = { W, H, HOOP };

  function courtLines() {
    const line = { fill: 'none', stroke: '#fff', 'stroke-width': 2.5 };
    return s('g', { class: 'court' },
      s('rect', { x: 0, y: 0, width: W, height: H, fill: '#e3b77a' }),
      s('rect', { x: 1.5, y: 1.5, width: W - 3, height: H - 3, ...line }),
      // paint
      s('rect', { x: 170, y: 0, width: 160, height: 190, fill: '#cf8e4a', stroke: '#fff', 'stroke-width': 2.5 }),
      // free-throw circle (top half solid, bottom half dashed)
      s('path', { d: 'M190 190 A60 60 0 0 0 310 190', ...line }),
      s('path', { d: 'M190 190 A60 60 0 0 1 310 190', ...line, 'stroke-dasharray': '8 8' }),
      // three-point line
      s('path', { d: 'M30 0 L30 142 A237.5 237.5 0 0 0 470 142 L470 0', ...line }),
      // restricted area
      s('path', { d: 'M210 52.5 A40 40 0 0 0 290 52.5', ...line }),
      // backboard and rim
      s('line', { x1: 220, y1: 40, x2: 280, y2: 40, stroke: '#fff', 'stroke-width': 4 }),
      s('circle', { cx: HOOP.x, cy: HOOP.y, r: 7.5, fill: 'none', stroke: '#e4572e', 'stroke-width': 3 }),
      // half-court circle
      s('path', { d: 'M190 470 A60 60 0 0 1 310 470', ...line })
    );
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
    const color = opts.color || '#1d2a44';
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
    const to = { x: a.x, y: a.y };
    const { a: p0, b: p1, ux, uy, len } = shorten(from, to, 16, 0);
    if (len < 18) return g;
    if (a.type === 'screen') {
      const px = -uy, py = ux;
      g.append(
        s('line', { x1: p0.x, y1: p0.y, x2: p1.x, y2: p1.y, stroke: color, 'stroke-width': 3 }),
        s('line', { x1: p1.x + px * 12, y1: p1.y + py * 12, x2: p1.x - px * 12, y2: p1.y - py * 12, stroke: color, 'stroke-width': 4 })
      );
    } else if (a.type === 'dribble') {
      const px = -uy, py = ux;
      const zLen = Math.max(0, Math.hypot(p1.x - p0.x, p1.y - p0.y) - 14);
      const n = Math.max(2, Math.floor(zLen / 12));
      const pts = [[p0.x, p0.y]];
      for (let i = 1; i < n; i++) {
        const t = (i / n) * zLen;
        const side = i % 2 ? 7 : -7;
        pts.push([p0.x + ux * t + px * side, p0.y + uy * t + py * side]);
      }
      pts.push([p0.x + ux * zLen, p0.y + uy * zLen]);
      g.append(
        s('polyline', { points: pts.map((p) => p.join(',')).join(' '), fill: 'none', stroke: color, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }),
        arrowHead(p1, ux, uy, color)
      );
    } else {
      g.append(
        s('line', { x1: p0.x, y1: p0.y, x2: p1.x - ux * 8, y2: p1.y - uy * 8, stroke: color, 'stroke-width': 3 }),
        arrowHead(p1, ux, uy, color)
      );
    }
    return g;
  }

  function drawPlayer(p, pos, opts = {}) {
    const g = s('g', { class: 'player' + (opts.selected ? ' selected' : ''), 'data-id': p.id, transform: `translate(${pos.x},${pos.y})` });
    if (p.team === 'o') {
      g.append(
        s('circle', { r: 15, fill: '#1d2a44', stroke: opts.selected ? '#ffd23f' : '#fff', 'stroke-width': opts.selected ? 4 : 2 }),
        s('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: '#fff', 'font-size': 16, 'font-weight': 700 }, p.label)
      );
    } else {
      g.append(
        s('circle', { r: 15, fill: 'rgba(255,255,255,0.01)', stroke: opts.selected ? '#ffd23f' : 'none', 'stroke-width': 3 }),
        s('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: '#b3261e', 'font-size': 20, 'font-weight': 800 }, 'X'),
        s('text', { x: 9, y: 11, 'text-anchor': 'middle', fill: '#b3261e', 'font-size': 10, 'font-weight': 700 }, p.label)
      );
    }
    return g;
  }

  /* scene = { pos, ballPos, actions, start, end, handles } */
  CS.drawScene = (svg, play, scene) => {
    svg.replaceChildren();
    svg.append(courtLines());
    const players = CS.activePlayers(play);
    if (scene.actions && scene.start) {
      const g = s('g');
      scene.actions.forEach((a) => g.append(drawAction(a, scene.start, scene.end || scene.start, scene.actionOpts)));
      if (scene.preview) g.append(drawAction(scene.preview, scene.start, scene.end || scene.start, { color: '#e4572e' }));
      svg.append(g);
    }
    if (scene.handles) {
      scene.actions.forEach((a, i) => {
        if (a.type === 'pass') return;
        svg.append(s('circle', { class: 'handle', 'data-handle': i, cx: a.x, cy: a.y, r: 9, fill: 'rgba(228,87,46,0.25)', stroke: '#e4572e', 'stroke-width': 2 }));
      });
    }
    const pg = s('g');
    players.forEach((p) => pg.append(drawPlayer(p, scene.pos[p.id], { selected: scene.selected === p.id })));
    svg.append(pg);
    if (scene.ballPos) {
      svg.append(s('circle', { cx: scene.ballPos.x, cy: scene.ballPos.y, r: 7.5, fill: '#f28c28', stroke: '#5a2e0c', 'stroke-width': 1.5, 'pointer-events': 'none' }));
    }
  };

  CS.newCourtSvg = (cls) =>
    s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'court-svg ' + (cls || ''), role: 'img', 'aria-label': 'Basketball half court' });

  CS.svgPoint = (svg, evt) => {
    const pt = svg.createSVGPoint();
    pt.x = evt.clientX;
    pt.y = evt.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x: Math.max(8, Math.min(W - 8, p.x)), y: Math.max(8, Math.min(H - 8, p.y)) };
  };
})();
