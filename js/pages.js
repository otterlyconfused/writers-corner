// Shows one page at a time. The part of the address after # says which, so swiping back works.
import { backup } from './backup.js';
import { el } from './dom.js';
import { openMenu } from './menu.js';
import { settingsList, wear } from './settings.js';
import { writingSpace } from './writing.js';

// The writing pages. Each has its own look, changed with its Page Settings button.
const PLACES = {
  journaling: 'Journaling',
  'rant-space': 'Rant Space',
  'writing-projects': 'Writing Projects',
  'writing-notes': 'Writing Notes',
};

const pages = {};
const add = (name, main, place, show, hide = () => {}) => {
  pages[name] = { main, place, show, hide };
};
const page = (name) => document.querySelector(`main[data-page="${name}"]`);

const list = settingsList('app', { after: [backup] });
page('settings').append(list.element);
add('home', page('home'), 'app', () => openMenu(false));
add('settings', page('settings'), 'app', list.show);

for (const [name, title] of Object.entries(PLACES)) {
  const main = el('main', { 'data-page': name, class: 'page flex flex-col', hidden: '' });
  const writing = writingSpace(name, main);
  const { element, show } = settingsList(name, { before: [writing.typing], changed: writing.refit });
  element.id = `${name}-settings`;
  const button = el('button', { type: 'button', class: 'glass', 'aria-controls': element.id }, 'Page Settings');
  const open = (isOpen) => {
    if (isOpen) show();
    element.hidden = !isOpen;
    button.setAttribute('aria-expanded', String(isOpen));
  };
  button.addEventListener('click', () => open(element.hidden));
  main.append(
    el('div', { class: 'flex items-center justify-between' }, page('settings').querySelector('a').cloneNode(true), button),
    el('h1', { class: 'mt-2.5 mb-5 text-[1.5em] leading-tight' }, title),
    element,
    ...writing.nodes,
  );
  document.body.append(main);
  add(name, main, name, () => {
    open(false);
    writing.show();
  }, writing.hide);
}

let current;

function show() {
  current?.hide();
  current = pages[location.hash.slice(1)] ?? pages.home;
  wear(current.place);
  for (const { main } of Object.values(pages)) main.hidden = main !== current.main;
  current.show();
  current.main.scrollTop = 0;
}

// iPhones slide the whole screen up when the keyboard opens, and the background with it. Fitting the page into the
// space above the keyboard keeps the background still, and the last lines in reach.
const view = window.visualViewport;
function fitView() {
  document.body.style.setProperty('--view', view.height < innerHeight - 100 ? `${view.height}px` : '');
  scrollTo(0, 0);
}
view.addEventListener('resize', fitView);

addEventListener('hashchange', show);
show();
