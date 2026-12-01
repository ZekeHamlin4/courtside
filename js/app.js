/* Courtside: settings page, backup/restore and app start. */
(function () {
  const { h } = CS;

  function settingsView(view) {
    const fileIn = h('input', { type: 'file', accept: 'application/json,.json', style: { display: 'none' }, onchange: async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (!data || !Array.isArray(data.plays)) throw new Error('bad');
        const close = CS.modal('Load backup',
          h('p', {}, 'Add what\'s in this file to your data, or replace your data with it?'),
          h('div', { class: 'row gap wrap' },
            h('button', { class: 'btn primary', onclick: () => {
              for (const key of ['roster', 'plays', 'rotations', 'practices', 'events']) {
                const have = new Set(CS.state[key].map((x) => x.id));
                (data[key] || []).forEach((x) => { if (!have.has(x.id)) CS.state[key].push(x); });
              }
              CS.save();
              close();
              CS.toast('Added from backup');
              CS.render();
            } }, 'Add to my data'),
            h('button', { class: 'btn danger-ghost', onclick: () => {
              if (!CS.confirm('Replace ALL your data with this file? This cannot be undone.')) return;
              CS.replaceState(data);
              close();
              CS.toast('Data replaced');
              CS.render();
            } }, 'Replace my data')));
      } catch (err) {
        CS.toast('That file is not a Courtside backup');
      }
      e.target.value = '';
    } });

    const counts = ['plays', 'rotations', 'practices', 'events', 'roster'].map((k) => CS.state[k].length + ' ' + (k === 'roster' ? 'players' : k)).join(' · ');

    view.append(
      h('div', { class: 'page-head' }, h('h1', {}, 'Settings')),
      CS.storageOk ? '' : h('div', { class: 'sub-due' }, 'This browser is blocking storage, so your data will be lost when you close the page. Use "Download backup" to keep it.'),
      h('label', { class: 'field' }, h('span', {}, 'Team name'),
        h('input', { value: CS.state.teamName, oninput: (e) => { CS.state.teamName = e.target.value; CS.save(); } })),
      h('div', { class: 'panel' },
        h('h3', {}, 'Your data'),
        h('p', { class: 'muted' }, counts),
        h('p', {}, 'Everything is saved in this browser on this device only. To move it to another device or give it to a friend, download a backup and open it there with "Load backup".'),
        h('div', { class: 'row gap wrap' },
          h('button', { class: 'btn primary', onclick: () => {
            const blob = new Blob([JSON.stringify(CS.state, null, 2)], { type: 'application/json' });
            const a = h('a', { href: URL.createObjectURL(blob), download: 'courtside-backup-' + CS.today() + '.json' });
            document.body.append(a);
            a.click();
            a.remove();
          } }, 'Download backup'),
          h('button', { class: 'btn', onclick: () => fileIn.click() }, 'Load backup'),
          fileIn)),
      h('div', { class: 'panel' },
        h('h3', {}, 'Start over'),
        h('button', { class: 'btn danger-ghost', onclick: () => {
          if (!CS.confirm('Delete ALL plays, rotations, practices, events and players on this device?')) return;
          CS.replaceState(CS.empty());
          CS.toast('Everything deleted');
          CS.render();
        } }, 'Delete everything')));
  }

  CS.route(/^\/settings$/, settingsView, 'settings');

  document.addEventListener('DOMContentLoaded', CS.render);

  // tapping anywhere else closes an open menu
  document.addEventListener('click', (e) => {
    document.querySelectorAll('details.menu[open]').forEach((m) => { if (!m.contains(e.target)) m.open = false; });
  });
})();
