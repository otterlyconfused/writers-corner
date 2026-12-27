// Shows one page at a time. The part of the address after # says which, so swiping back works.
import { backup } from './backup.js';
import './keyboard.js';
import { protect, startLock } from './lock.js';
import { rise, travel } from './motion.js';
import { writingPlace } from './place.js';
import { settingsList, wear } from './settings.js';

// The writing places. Each has its own look, and so can every page in it, changed with the Page Settings button.
const PLACES = {
  journaling: 'Journaling',
  'rant-space': 'Rant Space',
  'writing-projects': 'Writing Projects',
  'writing-notes': 'Writing Notes',
};

const pages = {};
const add = (name, main, show, look = () => 'app', hide = () => {}) => {
  pages[name] = { main, look, show, hide };
};
const page = (name) => document.querySelector(`main[data-page="${name}"]`);

const list = settingsList(() => 'app', { after: [protect, backup] });
page('settings').append(list.element);
add('home', page('home'), () => {});
add('settings', page('settings'), list.show);

for (const [name, title] of Object.entries(PLACES)) {
  const { main, show, hide, look } = writingPlace(name, title);
  document.body.append(main);
  add(name, main, show, look, hide);
}

let current;

function show() {
  const [name, ...inside] = location.hash.slice(1).split('/'); // inside: what is open in a writing place
  current?.hide();
  current = pages[name] ?? pages.home;
  wear(current.look());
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
// They can also slide it up later, with the buttons at the top, to get to the line being typed.
view.addEventListener('scroll', () => {
  if (view.scale === 1 && (view.offsetTop > 0 || scrollY > 0)) scrollTo(0, 0);
});

// The side a page comes from. Back is somewhere that was just visited, or less deep inside.
const visited = [location.hash || '#home'];
const depth = (hash) => (hash === '#home' ? 0 : hash.split('/').length);
function sideOf(hash) {
  const isBack = visited.includes(hash) || depth(hash) < depth(visited.at(-1));
  if (visited.includes(hash)) visited.length = visited.lastIndexOf(hash) + 1;
  else if (isBack) visited.splice(0, visited.length, hash);
  else visited.push(hash);
  return isBack ? -1 : 1;
}

let isMoved = false; // swiping back already moves the page
addEventListener('popstate', (event) => {
  isMoved = event.hasUAVisualTransition === true;
});
addEventListener('hashchange', () => {
  const side = sideOf(location.hash || '#home');
  if (isMoved) show();
  else {
    travel(current.main, side, () => {
      show();
      return current.main;
    });
  }
  isMoved = false;
});
show();
startLock(() => {
  wear(current.look());
  rise(current.main);
});
rise(current.main);
document.addEventListener('touchstart', () => {}, { passive: true }); // or iPhones don't show that something is pressed
