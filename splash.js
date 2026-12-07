(() => {
  const root = document.documentElement;
  const splash = document.querySelector('#welcome');
  if (!splash || !root.classList.contains('splash-pending')) return;
  const enter = document.querySelector('#enterSite');
  const siblings = [...document.body.children].filter(el => el !== splash && !el.inert);
  siblings.forEach(el => { el.inert = true; });
  enter.focus({preventScroll:true});
  function finish() {
    clearTimeout(timer);
    root.classList.remove('splash-pending');
    siblings.forEach(el => { el.inert = false; });
    document.querySelector('.nav-link[aria-current]')?.focus({preventScroll:true});
    document.removeEventListener('keydown', onKey);
  }
  function onKey(event) {
    if (event.key === 'Escape') finish();
    if (event.key === 'Tab') { event.preventDefault(); enter.focus(); }
  }
  const timer = setTimeout(finish, 6000);
  enter.addEventListener('click', finish, { once:true });
  document.addEventListener('keydown', onKey);
})();
