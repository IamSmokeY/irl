'use strict';
const $ = (selector) => document.querySelector(selector);
if (['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)) $('.cv').href = '/resume.pdf';
const reduced = matchMedia('(prefers-reduced-motion:reduce)');
const menu = $('#menu');
const nav = $('#nav');
const options = $('.options');
const mobile = matchMedia('(max-width:1000px)');
function menuOpen(isOpen) {
  menu.setAttribute('aria-expanded', String(isOpen));
  nav.classList.toggle('open', isOpen);
}
function arrangeNav() {
  menuOpen(false);
  if (mobile.matches) options.after(nav);
  else options.before(nav);
}
arrangeNav();
mobile.addEventListener('change', arrangeNav);
menu.addEventListener('click', () => menuOpen(!nav.classList.contains('open')));
document.addEventListener('click', (e) => {
  if (!menu.contains(e.target)) menuOpen(false);
});
document.addEventListener('focusin', (e) => {
  if (!nav.contains(e.target) && e.target !== menu) menuOpen(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && nav.classList.contains('open')) {
    menuOpen(false);
    menu.focus();
  }
});
$('.mast').classList.add('enhanced');

const head = $('.site-head'),
  hero = $('#home'),
  scenePrint = $('.print');
const links = [...nav.querySelectorAll('a')];
const chapters = links.map((a) => $(a.dataset.section || a.hash));
const marker = $('.current-label'),
  reading = $('.reading'),
  skills = $('#skills');
let framePending = false,
  current = -2;
head.classList.add('pinned');
function followPage() {
  framePending = false;
  const y = Math.max(0, window.scrollY);
  const distance = document.documentElement.scrollHeight - innerHeight;
  const progress = distance > 0 ? Math.min(1, y / distance) : 0;
  const line = mobile.matches ? 90 : 106;
  const tops = chapters.map((el) => el.getBoundingClientRect().top);
  let active = -1;
  tops.forEach((top, i) => {
    if (top <= line) active = i;
  });
  if (distance - y <= 2) {
    const requested = chapters.findIndex((section) => '#' + section.id === location.hash);
    // Several short sections can share the same final scroll position.
    active = requested >= 0 && tops[requested] >= head.offsetHeight - 2 ? requested : chapters.length - 1;
  }
  const showingSkills = mobile.matches && active === 0 && skills.getBoundingClientRect().top <= line;
  const mode = document.documentElement.dataset.theme;
  const dark = mode ? mode === 'dark' : active >= 0 && chapters[active].classList.contains('dark');
  head.classList.toggle('compact', y > 36);
  head.classList.toggle('on-dark', dark);

  if (active !== current) {
    current = active;
    links.forEach((a, i) => {
      if (i === active) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
  }
  const label = showingSkills ? 'Skills' : links[active]?.textContent.trim() || '';
  if (marker.textContent !== label) marker.textContent = label;
  reading.style.transform = 'scaleX(' + progress + ')';
  const drift = reduced.matches || hero.classList.contains('still') ? 0 : Math.min(y, innerHeight) * 0.085;
  scenePrint.style.transform = drift ? 'translateY(' + drift + 'px)' : '';
}
function queuePage() {
  if (!framePending) {
    framePending = true;
    requestAnimationFrame(followPage);
  }
}
addEventListener('scroll', queuePage, { passive: true });
addEventListener('resize', queuePage);
addEventListener('pageshow', queuePage);
addEventListener('hashchange', queuePage);
reduced.addEventListener('change', queuePage);
if ('ResizeObserver' in window) new ResizeObserver(queuePage).observe(document.body);
new MutationObserver(queuePage).observe(hero, { attributes: true, attributeFilter: ['data-sky', 'class'] });
followPage();

// Animate distant anchor jumps without intercepting native history or scrolling.
if (document.startViewTransition) {
  const root = document.documentElement;
  document.addEventListener('click', (e) => {
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      reduced.matches
    )
      return;
    const link = e.target.closest('a[href^="#"]');
    if (!link || link.target || link.classList.contains('skip')) return;
    const target = document.getElementById(link.hash.slice(1));
    if (!target || !target.hasAttribute('tabindex')) return;
    const offset = target.getBoundingClientRect().top - head.offsetHeight;
    const delta = Math.min(root.scrollHeight - innerHeight - scrollY, Math.max(-scrollY, offset));
    if (Math.abs(delta) < innerHeight * 1.45) return;
    e.preventDefault();
    root.dataset.jump = delta > 0 ? 'forward' : 'back';
    const transition = document.startViewTransition(() => {
      if (location.hash !== link.hash) location.hash = link.hash;
      target.scrollIntoView({ behavior: 'instant', block: 'start' });
      target.focus({ preventScroll: true });
      followPage();
    });
    transition.finished.finally(() => {
      delete root.dataset.jump;
    });
  });
}

const copy = $('#copy'),
  copyLabel = copy.querySelector('span'),
  email = $('.foot a span'),
  copyStatus = $('#copy-status');
let resetCopy;
copy.hidden = false;
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(email.textContent.trim());
    copyLabel.textContent = 'Copied';
    copyStatus.textContent = 'Email address copied.';
  } catch {
    const range = document.createRange(),
      selection = window.getSelection();
    range.selectNodeContents(email);
    selection?.removeAllRanges();
    selection?.addRange(range);
    const selected = selection?.toString() === email.textContent;
    copyLabel.textContent = selected ? 'Selected · Copy manually' : 'Select email manually';
    copyStatus.textContent = selected
      ? 'Email address selected. Use your device’s copy command.'
      : 'Copy unavailable. Select the email address manually.';
  }
  copy.dataset.feedback = copyLabel.textContent;
  clearTimeout(resetCopy);
  resetCopy = setTimeout(() => {
    delete copy.dataset.feedback;
    copyLabel.textContent = 'Copy email';
    copyStatus.textContent = '';
  }, 2500);
});

const book = $('.memory-art video');
if ('IntersectionObserver' in window) {
  book.controls = false;
  book.tabIndex = 0;
  book.setAttribute('role', 'button');
  const description = book.getAttribute('aria-label');
  let bookVisible = false,
    playBook = !reduced.matches;
  function buttonState() {
    const action = book.paused ? 'Play' : 'Pause';
    book.setAttribute('aria-label', action + ' ' + description);
  }
  function updateBook() {
    if (document.hidden || !bookVisible || !playBook) {
      book.pause();
      return;
    }
    if (book.paused) book.play().catch(buttonState);
  }
  book.addEventListener('click', () => {
    bookVisible = true;
    playBook = book.paused;
    updateBook();
  });
  book.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (!e.repeat) book.click();
  });
  book.addEventListener('play', buttonState);
  book.addEventListener('pause', buttonState);
  function showPoster() {
    book.hidden = true;
    $('.memory-art img').hidden = false;
  }
  book.addEventListener('error', showPoster);
  if (book.error) showPoster();
  else buttonState();
  const prepareBook = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      if (!reduced.matches && !navigator.connection?.saveData) book.preload = 'auto';
      prepareBook.disconnect();
    },
    { rootMargin: '900px 0px' },
  );
  prepareBook.observe(book);
  new IntersectionObserver(
    ([entry]) => {
      if (entry.intersectionRatio >= 0.35) bookVisible = true;
      if (!entry.isIntersecting) bookVisible = false;
      updateBook();
    },
    { threshold: [0, 0.35] },
  ).observe(book);
  reduced.addEventListener('change', () => {
    playBook = !reduced.matches;
    updateBook();
  });
  document.addEventListener('visibilitychange', updateBook);
}

const stages = document.querySelector('.stages');
if (stages) {
  const controls = [...stages.querySelectorAll('button')];
  const panels = controls.map((control) => document.getElementById(control.getAttribute('aria-controls')));
  function activate(index, focus = false) {
    controls.forEach((control, i) => {
      const active = index === i;
      control.setAttribute('aria-selected', String(active));
      control.tabIndex = active ? 0 : -1;
      panels[i].hidden = !active;
    });
    if (focus) controls[index].focus({ preventScroll: true });
  }
  controls.forEach((control, i) => {
    control.setAttribute('role', 'tab');
    panels[i].setAttribute('role', 'tabpanel');
    panels[i].setAttribute('aria-labelledby', control.id);
    panels[i].tabIndex = 0;
    control.addEventListener('click', () => activate(i));
    control.addEventListener('keydown', (e) => {
      const size = controls.length;
      const next = { ArrowLeft: (i + size - 1) % size, ArrowRight: (i + 1) % size, Home: 0, End: size - 1 }[
        e.key
      ];
      if (!Number.isInteger(next)) return;
      e.preventDefault();
      activate(next, true);
    });
  });
  stages.setAttribute('role', 'tablist');
  activate(0);
  stages.hidden = false;
}
