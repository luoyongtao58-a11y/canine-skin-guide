(() => {
  const pages = new Map([...document.querySelectorAll('[data-page]')].map(page => [page.dataset.page, page]));
  const mobileMenu = document.querySelector('.mobile-nav');
  const mobileStage = document.querySelector('#mobile-stage');
  const navLinks = document.querySelectorAll('.rail nav a, .mobile-nav nav a, .flow-shortcut');
  const title = document.title;
  let active;

  function showPage(moveFocus = false) {
    const requested = location.hash.slice(1);
    const selected = requested === 'algorithm' ? 'flow' : pages.has(requested) ? requested : 'grading';
    if (requested === 'algorithm') history.replaceState(null, '', '#flow');
    if (selected === active) return;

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

    if (moveFocus) {
      window.scrollTo(0, 0);
      page.querySelector('h1').focus({preventScroll:true});
    }
  }

  document.querySelector('.skip').addEventListener('click', event => {
    event.preventDefault();
    pages.get(active).querySelector('h1').focus();
  });
  mobileMenu.querySelector('nav').addEventListener('click', event => {
    const link = event.target.closest('a[aria-current="page"]');
    if (!link) return;
    mobileMenu.open = false;
    mobileMenu.querySelector('summary').focus();
  });
  showPage();
  window.addEventListener('hashchange', () => showPage(true));
})();
