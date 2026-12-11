// pocket-gate.js — بوّابة شاشة الجيب: تفتحها لما يكون مسجل دخول، وتقفلها على شاشة الدخول.
// القفل بيتحترم: لو المستخدم ضغط «المكتب» الشاشة مش بترجع تفتح لوحدها في نفس الجلسة.
(function () {
  const narrow = () => window.matchMedia('(max-width: 820px)').matches;
  const closed = () => { try { return sessionStorage.getItem('waad-pocket-closed') === '1'; } catch (e) { return false; } };

  // قفل الشاشة: بنسجّل إن المستخدم قفلها بنفسه، وبنشيل #/pocket من العنوان
  document.addEventListener('click', (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest('#pocket [data-close]') : null;
    if (!btn) return;
    try { sessionStorage.setItem('waad-pocket-closed', '1'); } catch (e) {}
    if (location.hash === '#/pocket') history.replaceState(null, '', location.pathname + location.search);
  }, true);

  function tick() {
    const auth = document.querySelector('#authScreen');
    const signedOut = !!(auth && !auth.hidden);
    const host = document.getElementById('pocket');
    if (host) {
      if (signedOut) {
        if (!host.hidden) host.hidden = true;
      } else if (host.hidden && (location.hash === '#/pocket' || (narrow() && !closed()))) {
        if (location.hash !== '#/pocket') location.hash = '#/pocket';
        else host.dispatchEvent(new HashChangeEvent('hashchange'));
      }
    }
    setTimeout(tick, 700);
  }
  setTimeout(tick, 800);
})();
