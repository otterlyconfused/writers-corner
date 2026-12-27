// Shows one page at a time. The part of the address after # says which, so swiping back works.
import { el } from './dom.js';
import { openMenu } from './menu.js';
import { settingsList, wear } from './settings.js';

// The writing pages. Each has its own look, changed with its Page Settings button. There is nowhere to write yet.
const PLACES = {
  journaling: 'Journaling',
  'rant-space': 'Rant Space',
  'writing-projects': 'Writing Projects',
  'writing-notes': 'Writing Notes',
};

const pages = {};
const add = (name, main, place, show) => {
  pages[name] = { main, place, show };
};
const page = (name) => document.querySelector(`main[data-page="${name}"]`);

const list = settingsList('app');
page('settings').append(list.element);
add('home', page('home'), 'app', () => openMenu(false));
add('settings', page('settings'), 'app', list.show);

for (const [name, title] of Object.entries(PLACES)) {
  const { element, show } = settingsList(name);
  element.id = `${name}-settings`;
  const button = el('button', { type: 'button', class: 'glass', 'aria-controls': element.id }, 'Page Settings');
  const open = (isOpen) => {
    if (isOpen) show();
    element.hidden = !isOpen;
    button.setAttribute('aria-expanded', String(isOpen));
  };
  button.addEventListener('click', () => open(element.hidden));
  const main = el('main', { 'data-page': name, class: 'page', hidden: '' },
    el('div', { class: 'flex items-center justify-between' }, page('settings').querySelector('a').cloneNode(true), button),
    el('h1', { class: 'mt-2.5 mb-5 text-[1.5em] leading-tight' }, title),
    element);
  document.body.append(main);
  add(name, main, name, () => open(false));
}

function show() {
  const current = pages[location.hash.slice(1)] ?? pages.home;
  wear(current.place);
  current.show();
  for (const { main } of Object.values(pages)) main.hidden = main !== current.main;
  current.main.scrollTop = 0;
}

addEventListener('hashchange', show);
show();
