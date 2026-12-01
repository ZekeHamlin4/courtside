/* Courtside: tiny hash router. Pages register with CS.route(regex, handler, navKey). */
(function () {
  const routes = [];
  let leaveFns = [];

  CS.route = (re, fn, nav) => routes.push({ re, fn, nav });
  CS.onLeave = (fn) => leaveFns.push(fn);

  CS.render = () => {
    leaveFns.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
    leaveFns = [];
    document.querySelectorAll('.modal-wrap').forEach((m) => m.remove());
    const path = location.hash.replace(/^#/, '') || '/plays';
    const view = document.getElementById('view');
    view.replaceChildren();
    window.scrollTo(0, 0);
    for (const r of routes) {
      const m = path.match(r.re);
      if (!m) continue;
      document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.nav === r.nav));
      try {
        r.fn(view, ...m.slice(1));
      } catch (e) {
        console.error(e);
        view.append(CS.h('p', { class: 'empty' }, 'Something went wrong showing this page.'));
      }
      return;
    }
    location.replace('#/plays');
  };

  window.addEventListener('hashchange', CS.render);
})();
