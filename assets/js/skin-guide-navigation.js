(() => {
  const pages = new Map([...document.querySelectorAll('[data-page]')].map(page => [page.dataset.page, page]));
  const mobileMenu = document.querySelector('.mobile-nav');
  const mobileStage = document.querySelector('#mobile-stage');
  const navLinks = document.querySelectorAll('.rail nav a, .mobile-nav nav a, .flow-shortcut');
  const title = document.title;
  let active;

  function focusPageStart(page) {
    mobileMenu.open = false;
    window.scrollTo(0, 0);
    page.querySelector('h1').focus({preventScroll:true});
  }

  function showPage(moveFocus = false) {
    const requested = location.hash.slice(1);
    const selected = requested === 'algorithm' ? 'flow' : pages.has(requested) ? requested : 'grading';
    if (requested === 'algorithm') history.replaceState(null, '', '#flow');
    if (selected === active) {
      if (moveFocus && requested === selected) focusPageStart(pages.get(active));
      return;
    }

    pages.get(active)?.querySelector('dialog[open]')?.close();
    const page = pages.get(selected);
    for (const [key, candidate] of pages) candidate.hidden = key !== selected;
    active = selected;
    mobileMenu.open = false;
    mobileStage.textContent = page.dataset.label;
    document.title = `${page.dataset.label} · ${title}`;

    for (const link of navLinks) {
      if (link.hash === `#${selected}`) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }

    if (moveFocus) focusPageStart(page);
  }

  document.querySelector('.skip').addEventListener('click', event => {
    event.preventDefault();
    pages.get(active).querySelector('h1').focus();
  });
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const href = event.target.closest('a[href]')?.getAttribute('href');
    if (href !== location.hash || href !== `#${active}`) return;
    event.preventDefault();
    focusPageStart(pages.get(active));
  });
  showPage();
  window.addEventListener('hashchange', () => showPage(true));
})();
