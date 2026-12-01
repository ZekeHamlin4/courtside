/* Courtside: starter plays. Each one becomes a normal, editable play when picked. */
(function () {
  const { h } = CS;
  const pass = (from, to) => ({ type: 'pass', from: 'o' + from, to: 'o' + to });
  const mv = (type, p, x, y, cx, cy) => Object.assign({ type, p: 'o' + p, x, y }, cx != null ? { cx, cy } : {});
  const cut = (...a) => mv('cut', ...a);
  const dribble = (...a) => mv('dribble', ...a);
  const screen = (...a) => mv('screen', ...a);

  CS.TEMPLATES = [
    {
      id: '5out', name: '5-Out: Pass and Cut',
      desc: 'Five players spaced outside. Pass, cut hard to the rim, and everyone fills the open spot.',
      spots: { 1: [250, 330], 2: [80, 225], 3: [420, 225], 4: [38, 45], 5: [462, 45] }, ball: 1,
      steps: [
        { note: '1 passes to 2 on the wing.', actions: [pass(1, 2)] },
        { note: '1 basket cuts. 3 and 5 rotate up to fill the empty spots.', actions: [cut(1, 230, 78, 290, 200), cut(3, 250, 330, 360, 320), cut(5, 420, 225)] },
        { note: '1 clears out to the open corner. 2 swings it back to the top.', actions: [cut(1, 462, 45, 330, 40), pass(2, 3)] },
      ],
    },
    {
      id: 'giveandgo', name: 'Give and Go',
      desc: 'The simplest two-player action: pass, cut to the rim, get it back for a layup.',
      spots: { 1: [250, 330], 2: [80, 225], 3: [420, 225], 4: [38, 45], 5: [462, 45] }, ball: 1,
      steps: [
        { note: '1 passes to 2 on the wing.', actions: [pass(1, 2)] },
        { note: '1 steps away, then cuts hard to the rim in front of the defender.', actions: [cut(1, 215, 85, 310, 220)] },
        { note: '2 hits 1 for the layup.', actions: [pass(2, 1)] },
      ],
    },
    {
      id: 'backdoor', name: 'Backdoor Cut',
      desc: 'When the wing is overplayed, cut behind the defender to the basket.',
      spots: { 1: [250, 330], 2: [80, 225], 3: [420, 225], 4: [38, 45], 5: [250, 200] }, ball: 1,
      steps: [
        { note: '2 walks the defender up the floor toward the ball.', actions: [cut(2, 115, 285)] },
        { note: '2 plants and cuts backdoor to the rim. 1 leads the pass to the basket.', actions: [cut(2, 215, 82, 110, 150), pass(1, 2)] },
      ],
    },
    {
      id: 'horns', name: 'Horns: Pick and Roll',
      desc: 'Bigs at both elbows, shooters in the corners. 5 sets the ball screen and rolls to the rim.',
      spots: { 1: [250, 345], 2: [38, 45], 3: [462, 45], 4: [180, 200], 5: [320, 200] }, ball: 1,
      steps: [
        { note: '5 steps up to set a ball screen for 1.', actions: [screen(5, 282, 322)] },
        { note: '1 drives right off the screen. 5 rolls to the rim, 4 pops to the top.', actions: [dribble(1, 370, 250, 335, 340), cut(5, 262, 88, 305, 190), cut(4, 215, 335)] },
        { note: '1 hits 5 rolling to the rim (or kicks to 3 in the corner).', actions: [pass(1, 5)] },
      ],
    },
    {
      id: 'downscreen', name: 'Down Screen for a Shooter',
      desc: '4 screens down for 2, who curls up to the wing for a catch-and-shoot.',
      spots: { 1: [250, 330], 2: [160, 75], 3: [420, 225], 4: [185, 205], 5: [340, 80] }, ball: 1,
      steps: [
        { note: '4 sets a down screen. 2 sets up the defender, then comes off it to the wing.', actions: [screen(4, 150, 122), cut(2, 85, 225, 70, 125)] },
        { note: '1 passes to 2 for the shot. 4 seals inside.', actions: [pass(1, 2), cut(4, 195, 82)] },
      ],
    },
    {
      id: 'fastbreak', name: 'Outlet and Fast Break', court: 'full',
      desc: 'Full court: rebound, outlet, fill the lanes and attack before the defense is set.',
      spots: { 1: [70, 790], 2: [40, 600], 3: [460, 600], 4: [330, 850], 5: [250, 875] }, ball: 5,
      steps: [
        { note: '5 grabs the rebound and outlets to 1.', actions: [pass(5, 1)] },
        { note: '1 pushes up the middle. 2 and 3 sprint the wide lanes, 4 and 5 run behind.', actions: [dribble(1, 250, 520, 150, 660), cut(2, 45, 250), cut(3, 455, 250), cut(4, 300, 600), cut(5, 200, 700)] },
        { note: '1 attacks the top of the key. Wings fill the corners, 4 runs to the rim.', actions: [dribble(1, 250, 335), cut(2, 40, 60), cut(3, 460, 60), cut(4, 262, 100, 330, 330), cut(5, 350, 360)] },
        { note: '1 hits 4 running to the rim, or kicks out to an open corner.', actions: [pass(1, 4)] },
      ],
    },
  ];

  CS.playFromTemplate = (t) => {
    const p = CS.newPlay('play');
    const hoop = CS.COURT.HOOP;
    p.name = t.name;
    p.notes = t.desc;
    p.court = t.court || 'half';
    p.ball = 'o' + t.ball;
    for (let i = 1; i <= 5; i++) {
      const [x, y] = t.spots[i];
      Object.assign(p.players.find((q) => q.id === 'o' + i), { x, y });
      // defender a step toward the basket from the player they guard
      Object.assign(p.players.find((q) => q.id === 'x' + i), { x: Math.round(x + (hoop.x - x) * 0.2), y: Math.round(y + (hoop.y - y) * 0.2) });
    }
    p.phases = JSON.parse(JSON.stringify(t.steps));
    return p;
  };

  CS.showTemplates = () => {
    const grid = h('div', { class: 'cards template-cards' });
    const close = CS.modal('Starter plays',
      h('p', { class: 'muted' }, 'Pick one to watch it run. It becomes your own copy that you can change any way you like.'),
      grid);
    CS.TEMPLATES.forEach((t) => {
      const preview = CS.playFromTemplate(t);
      const svg = CS.newCourtSvg('thumb');
      CS.drawStep(svg, preview, 0, { ghosts: [] });
      grid.append(h('button', { class: 'card template-card', onclick: () => {
        const p = CS.playFromTemplate(t);
        p.updated = Date.now();
        CS.state.plays.push(p);
        CS.save();
        close();
        location.hash = '#/plays/' + p.id + '/watch';
      } },
        svg,
        h('div', { class: 'card-title' }, t.name),
        h('div', { class: 'muted small' }, t.desc)));
    });
  };
})();
