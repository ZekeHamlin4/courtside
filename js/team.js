/* Courtside: roster, team calendar and attendance. */
(function () {
  const { h, uid } = CS;
  const TYPES = { practice: 'Practice', game: 'Game', other: 'Event' };

  function tabs(active) {
    return h('div', { class: 'seg' },
      ...[['roster', 'Roster'], ['calendar', 'Calendar'], ['attendance', 'Attendance']].map(([k, l]) =>
        h('a', { class: 'seg-btn' + (k === active ? ' on' : ''), href: '#/team/' + k }, l)));
  }

  function head(view, active) {
    view.append(h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, CS.state.teamName || 'Team'), h('p', { class: 'sub' }, 'Roster, schedule and who showed up.')), tabs(active)));
  }

  /* ---------- roster ---------- */
  function rosterView(view) {
    head(view, 'roster');
    const list = h('div', { class: 'list' });
    const draw = () => {
      list.replaceChildren();
      if (!CS.state.roster.length) list.append(CS.emptyState('No players yet', 'Add your roster to use it in rotations, the calendar and attendance.'));
      [...CS.state.roster]
        .sort((a, b) => (Number(a.number) || 999) - (Number(b.number) || 999) || a.name.localeCompare(b.name))
        .forEach((p) => list.append(h('div', { class: 'list-item' },
          h('div', { class: 'row gap grow' },
            h('input', { class: 'num-input', value: p.number, placeholder: '#', 'aria-label': 'Number', oninput: (e) => { p.number = e.target.value; CS.save(); } }),
            h('input', { class: 'grow', value: p.name, 'aria-label': 'Name', oninput: (e) => { p.name = e.target.value; CS.save(); } })),
          h('button', { class: 'btn ghost', 'aria-label': 'Remove ' + p.name, onclick: () => {
            if (!CS.confirm('Remove ' + p.name + ' from the roster?')) return;
            CS.remove('roster', p.id);
            draw();
          } }, '✕'))));
    };
    const num = h('input', { class: 'num-input', placeholder: '#', 'aria-label': 'Number' });
    const name = h('input', { class: 'grow', placeholder: 'Player name', 'aria-label': 'Player name', required: true });
    view.append(
      h('form', { class: 'row gap panel', onsubmit: (e) => {
        e.preventDefault();
        if (!name.value.trim()) return;
        CS.state.roster.push({ id: uid(), name: name.value.trim(), number: num.value.trim() });
        CS.save();
        name.value = '';
        num.value = '';
        name.focus();
        draw();
      } }, num, name, h('button', { class: 'btn primary' }, 'Add player')),
      list);
    draw();
  }

  /* ---------- calendar ---------- */
  function calendarView(view) {
    head(view, 'calendar');
    const today = CS.today();
    const evs = [...CS.state.events].sort((a, b) => ((a.date || '') + (a.time || '')).localeCompare((b.date || '') + (b.time || '')));
    const upcoming = evs.filter((e) => e.date >= today);
    const past = evs.filter((e) => e.date < today).reverse();

    const type = h('select', { 'aria-label': 'Type' }, ...Object.entries(TYPES).map(([k, l]) => h('option', { value: k }, l)));
    const title = h('input', { placeholder: 'Title (e.g. vs Eagles)', 'aria-label': 'Title' });
    const date = h('input', { type: 'date', value: today, required: true, 'aria-label': 'Date' });
    const time = h('input', { type: 'time', 'aria-label': 'Time' });
    const loc = h('input', { placeholder: 'Location', 'aria-label': 'Location' });

    const item = (e) => h('a', { class: 'list-item', href: '#/team/event/' + e.id },
      dateBadge(e),
      h('div', { class: 'grow' }, h('div', { class: 'card-title' }, e.title || TYPES[e.type]),
        h('div', { class: 'muted small' }, [TYPES[e.type], e.time && CS.fmtTime(e.time), e.location].filter(Boolean).join(' · '))),
      h('span', { class: 'muted small' }, countGoing(e)));

    view.append(
      h('form', { class: 'panel row wrap gap', onsubmit: (ev) => {
        ev.preventDefault();
        CS.state.events.push({ id: uid(), type: type.value, title: title.value.trim(), date: date.value, time: time.value,
          location: loc.value.trim(), rsvp: {}, attended: {}, practiceId: null });
        CS.save();
        CS.render();
      } }, type, title, date, time, loc, h('button', { class: 'btn primary' }, 'Add to calendar')),
      h('h3', {}, 'Upcoming'),
      h('div', { class: 'list' }, upcoming.length ? upcoming.map(item) : h('p', { class: 'empty' }, 'Nothing scheduled.')),
      past.length ? h('h3', {}, 'Past') : '',
      h('div', { class: 'list' }, past.map(item)));
  }

  function dateBadge(e) {
    const d = new Date((e.date || '') + 'T12:00:00');
    if (isNaN(d)) return h('div', { class: 'date-badge ' + e.type }, h('span', { class: 'db-mon' }, 'Date'), h('span', { class: 'db-day' }, '–'), h('span', { class: 'db-wd' }, 'not set'));
    return h('div', { class: 'date-badge ' + e.type },
      h('span', { class: 'db-mon' }, d.toLocaleDateString(undefined, { month: 'short' })),
      h('span', { class: 'db-day' }, String(d.getDate())),
      h('span', { class: 'db-wd' }, d.toLocaleDateString(undefined, { weekday: 'short' })));
  }

  function countGoing(e) {
    const vals = Object.values(e.rsvp || {});
    const yes = vals.filter((v) => v === 'yes').length;
    return vals.length ? yes + ' going' : '';
  }

  /* ---------- event detail ---------- */
  function eventView(view, id) {
    const e = CS.find('events', id);
    if (!e) return view.append(h('p', { class: 'empty' }, 'Event not found. ', h('a', { href: '#/team/calendar' }, 'Back')));
    e.rsvp ||= {};
    e.attended ||= {};
    const save = () => CS.save();
    const rows = h('div', { class: 'list' });
    const draw = () => {
      rows.replaceChildren();
      if (!CS.state.roster.length) rows.append(h('p', { class: 'empty' }, 'Add players on the Roster tab first.'));
      CS.state.roster.forEach((p) => {
        const r = e.rsvp[p.id];
        rows.append(h('div', { class: 'list-item' },
          h('div', { class: 'grow' }, CS.playerLabel(p)),
          h('div', { class: 'seg small-seg', role: 'group', 'aria-label': 'Coming?' },
            ...[['yes', 'Going'], ['maybe', 'Maybe'], ['no', 'Out']].map(([k, l]) =>
              h('button', { class: 'seg-btn ' + k + (r === k ? ' on' : ''), onclick: () => { if (r === k) delete e.rsvp[p.id]; else e.rsvp[p.id] = k; save(); draw(); } }, l))),
          h('label', { class: 'check' },
            h('input', { type: 'checkbox', checked: !!e.attended[p.id], onchange: (ev) => { e.attended[p.id] = ev.target.checked; e.attendanceTaken = true; save(); } }),
            ' Came')));
      });
    };
    view.append(
      h('div', { class: 'page-head' },
        h('a', { href: '#/team/calendar', class: 'back' }, '← Calendar'),
        h('button', { class: 'btn danger-ghost', onclick: () => {
          if (!CS.confirm('Delete this event?')) return;
          CS.remove('events', e.id);
          location.hash = '#/team/calendar';
        } }, 'Delete')),
      h('div', { class: 'row wrap gap' },
        h('select', { 'aria-label': 'Type', onchange: (ev) => { e.type = ev.target.value; save(); } },
          ...Object.entries(TYPES).map(([k, l]) => h('option', { value: k, selected: e.type === k }, l))),
        h('input', { class: 'title-input', value: e.title, placeholder: 'Title', 'aria-label': 'Title', oninput: (ev) => { e.title = ev.target.value; save(); } })),
      h('div', { class: 'row wrap gap' },
        h('input', { type: 'date', value: e.date, 'aria-label': 'Date', onchange: (ev) => { e.date = ev.target.value; save(); } }),
        h('input', { type: 'time', value: e.time || '', 'aria-label': 'Time', onchange: (ev) => { e.time = ev.target.value; save(); } }),
        h('input', { value: e.location || '', placeholder: 'Location', 'aria-label': 'Location', oninput: (ev) => { e.location = ev.target.value; save(); } })),
      h('div', { class: 'row wrap gap' },
        h('select', { 'aria-label': 'Practice plan', onchange: (ev) => { e.practiceId = ev.target.value || null; save(); CS.render(); } },
          h('option', { value: '' }, '— link a practice plan —'),
          ...CS.state.practices.map((p) => h('option', { value: p.id, selected: e.practiceId === p.id }, p.title + (p.date ? ' (' + CS.fmtDate(p.date) + ')' : '')))),
        e.practiceId && CS.find('practices', e.practiceId) && h('a', { class: 'btn', href: '#/practice/' + e.practiceId }, 'Open practice plan')),
      h('h3', {}, 'Who\'s coming, and who came'),
      rows);
    draw();
  }

  /* ---------- attendance report ---------- */
  function attendanceView(view) {
    head(view, 'attendance');
    const taken = CS.state.events.filter((e) => e.attendanceTaken && e.date <= CS.today());
    if (!taken.length || !CS.state.roster.length) {
      view.append(h('p', { class: 'empty' }, 'Tick "Came" for players on past calendar events to see attendance here.'));
      return;
    }
    const rows = CS.state.roster.map((p) => {
      const came = taken.filter((e) => e.attended && e.attended[p.id]).length;
      return { p, came, pct: Math.round((came / taken.length) * 100) };
    }).sort((a, b) => b.pct - a.pct);
    view.append(
      h('p', { class: 'muted' }, 'Based on ' + taken.length + ' event' + (taken.length === 1 ? '' : 's') + ' with attendance taken.'),
      h('table', { class: 'table' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Player'), h('th', {}, 'Came'), h('th', {}, ''))),
        h('tbody', {}, ...rows.map(({ p, came, pct }) => h('tr', {},
          h('td', {}, CS.playerLabel(p)),
          h('td', {}, came + ' / ' + taken.length),
          h('td', { class: 'mins' }, h('div', { class: 'bar' }, h('div', { class: 'bar-fill' + (pct < 70 ? ' warn' : ''), style: { width: pct + '%' } })), h('span', {}, pct + '%')))))));
  }

  CS.route(/^\/team$/, rosterView, 'team');
  CS.route(/^\/team\/roster$/, rosterView, 'team');
  CS.route(/^\/team\/calendar$/, calendarView, 'team');
  CS.route(/^\/team\/attendance$/, attendanceView, 'team');
  CS.route(/^\/team\/event\/([\w-]+)$/, eventView, 'team');
})();
