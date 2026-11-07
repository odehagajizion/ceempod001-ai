// Mobile/tablet navigation toggle (progressive enhancement; the desktop nav needs no JS).
(function () {
  var btn = document.querySelector('.nav-menu');
  var nav = document.getElementById('site-nav');
  if (!btn || !nav) return;
  var use = btn.querySelector('use');
  var desktop = window.matchMedia('(min-width: 1024px)');

  function setOpen(open, returnFocus) {
    nav.classList.toggle('is-open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    if (use) use.setAttribute('href', open ? '#i-close' : '#i-menu');
    if (!open && returnFocus) btn.focus();
  }

  btn.addEventListener('click', function () {
    setOpen(!nav.classList.contains('is-open'));
  });
  nav.addEventListener('click', function (e) {
    if (e.target.closest('a')) setOpen(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && nav.classList.contains('is-open')) setOpen(false, true);
  });
  document.addEventListener('click', function (e) {
    if (nav.classList.contains('is-open') && !e.target.closest('.nav')) setOpen(false);
  });
  var onChange = function () { if (desktop.matches) setOpen(false); };
  if (desktop.addEventListener) desktop.addEventListener('change', onChange);
  else desktop.addListener(onChange);
})();
