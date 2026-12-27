// Shows one page at a time. The part of the address after # says which, so swiping back works.
import { backup } from './backup.js';
import { protect, startLock } from './lock.js';
import { writingPlace } from './place.js';
import { settingsList, wear } from './settings.js';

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

const list = settingsList('app', { after: [protect, backup] });
page('settings').append(list.element);
add('home', page('home'), 'app', () => {});
add('settings', page('settings'), 'app', list.show);

for (const [name, title] of Object.entries(PLACES)) {
  const { main, show, hide } = writingPlace(name, title);
  document.body.append(main);
  add(name, main, name, show, hide);
}

let current;

function show() {
  const [name, ...inside] = location.hash.slice(1).split('/'); // inside: what is open in a writing place
  current?.hide();
  current = pages[name] ?? pages.home;
  wear(current.place);
  for (const { main } of Object.values(pages)) main.hidden = main !== current.main;
  current.main.scrollTop = 0;
  current.show(...inside);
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
startLock(() => wear(current.place));
