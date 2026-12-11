// pocket-gate.js — بوّابة شاشة الجيب: تفتحها لما يكون مسجّل دخول، وتقفلها على شاشة الدخول.
(function () {
  const narrow = () => window.matchMedia('(max-width: 820px)').matches;
  function tick() {
    const auth = document.querySelector('#authScreen');
    const signedOut = !!(auth && !auth.hidden);
    const host = document.getElementById('pocket');
    if (host) {
      if (signedOut) {
        if (!host.hidden) host.hidden = true;
      } else if (host.hidden && (narrow() || location.hash === '#/pocket')) {
        if (location.hash !== '#/pocket') location.hash = '#/pocket';
        else host.dispatchEvent(new HashChangeEvent('hashchange'));
      }
    }
    setTimeout(tick, 700);
  }
  setTimeout(tick, 800);
})();
