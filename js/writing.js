// The space to write in on a page, straight onto the background, in one of two ways:
//   paragraphs: one text, from the top
//   anywhere: a tap on any empty spot starts a paragraph there
// Only plain text fields are used, and their words are never changed while someone types, so the keyboard's
// microphone, autocorrect and undo all work.
import { load, flush, save, writings } from './db.js';
import { dropDown, el } from './dom.js';
import { dayOf, localTime } from './time.js';

const EDGE = 24; // the space at the sides of the page
const RIGHT = 8; // words can go nearly to the right edge of the screen
const NARROWEST = 48; // room for a short word, when a paragraph is started right at the edge
const GAP = 8; // between paragraphs that would touch
const MODES = { paragraphs: 'Paragraphs', anywhere: 'Type Anywhere' };
const DATED = ['journaling', 'rant-space']; // the places where each page shows the day it was started
const growsByItself = CSS.supports('field-sizing', 'content');

const join = (spots) => spots.map(({ text }) => text).join('\n\n');

export function writingSpace(place, page) {
  const space = el('div', { class: 'space' });
  const problem = el('p', { role: 'alert', class: 'mb-4', hidden: '' });
  const isDated = DATED.includes(place);
  const date = el('p', { class: 'mb-4 text-muted', hidden: '' });
  const pagesList = el('div', { class: 'pb-4' });
  const pagesMenu = dropDown('Pages', pagesList);
  const modeButtons = Object.entries(MODES).map(([mode, name]) => el('button', {
    type: 'button', class: 'glass', on: { click: () => setMode(mode) },
  }, name));
  const typing = dropDown('Typing', el('div', { class: 'flex flex-wrap gap-x-2 gap-y-3.5 pt-2 pb-6.5' }, ...modeButtons));
  let writing; // the record that is open

  const boxes = () => [...space.querySelectorAll('textarea')]
    .sort((a, b) => a.offsetTop - b.offsetTop || a.offsetLeft - b.offsetLeft);

  function fit(box) {
    if (growsByItself) return;
    const { scrollTop } = page;
    box.style.height = 'auto';
    box.style.height = `${box.scrollHeight}px`;
    page.scrollTop = scrollTop;
  }

  // As a paragraph grows, anything in its way below moves down, so words never cover each other.
  function makeRoom() {
    const all = boxes();
    all.forEach((upper, i) => {
      const bottom = upper.offsetTop + upper.offsetHeight + GAP;
      for (const lower of all.slice(i + 1)) {
        const isBeside = lower.offsetLeft >= upper.offsetLeft + upper.offsetWidth || upper.offsetLeft >= lower.offsetLeft + lower.offsetWidth;
        if (!isBeside && lower.offsetTop < bottom) lower.style.top = `${bottom}px`;
      }
    });
    const lowest = Math.max(0, ...all.map((box) => box.offsetTop + box.offsetHeight));
    space.style.minHeight = `calc(${lowest}px + 50dvh)`; // there is always empty page left to tap
  }

  // Keeps what is on the page. A page nothing was ever written on isn't saved.
  function keep() {
    if (writing.mode === 'anywhere') {
      writing.spots = boxes().filter((box) => box.value.trim())
        .map((box) => ({ x: box.offsetLeft, y: box.offsetTop, text: box.value }));
      writing.text = join(writing.spots);
    } else {
      writing.text = space.querySelector('textarea').value;
    }
    const isNew = !writings.has(writing.id);
    if (isNew && !writing.text.trim()) return;
    if (isNew) writing.created = localTime(); // the day of the first words, even if the page was opened the day before
    save(writing);
    showDate();
  }

  function showDate() {
    date.hidden = !isDated;
    if (isDated) date.textContent = dayOf(writing.created);
  }

  function textBox(label, words) {
    const box = el('textarea', { 'aria-label': label, rows: 1, autocapitalize: 'sentences', spellcheck: 'true' });
    box.value = words;
    return box;
  }

  function addSpot(x, y, words = '') {
    const box = textBox('Paragraph', words);
    // It starts exactly where the tap was, all the way across the page.
    const left = Math.round(Math.max(RIGHT, Math.min(x, space.clientWidth - RIGHT - NARROWEST)));
    const room = space.clientWidth - left - (left > space.clientWidth / 2 ? RIGHT : EDGE);
    // Only as wide as its words where the phone can do that, so the empty space beside it can be tapped too.
    box.style.cssText = `left: ${left}px; top: ${Math.round(Math.max(0, y))}px; ${growsByItself ? 'max-width' : 'width'}: ${room}px`;
    box.addEventListener('input', () => {
      fit(box);
      makeRoom();
      keep();
    });
    box.addEventListener('blur', () => {
      if (box.value.trim()) return;
      box.remove();
      showHint();
    });
    space.append(box);
    fit(box);
    return box;
  }

  function showHint() {
    space.querySelector('p')?.remove();
    if (writing.mode === 'anywhere' && !boxes().length) space.append(el('p', {}, 'Tap anywhere to write'));
  }

  function draw() {
    showDate();
    space.replaceChildren();
    space.style.minHeight = '';
    space.dataset.mode = writing.mode;
    if (writing.mode === 'paragraphs') {
      const box = textBox('Write', writing.text);
      box.placeholder = 'Write';
      box.addEventListener('input', () => {
        fit(box);
        keep();
      });
      space.append(box);
      fit(box);
    } else if (join(writing.spots) === writing.text) {
      for (const { x, y, text } of writing.spots) addSpot(x, y, text);
      makeRoom();
    } else { // written or changed as paragraphs: they line up from the top
      let y = 0;
      for (const paragraph of writing.text.split(/\n{2,}/).filter((words) => words.trim())) {
        const box = addSpot(EDGE, y, paragraph);
        y += box.offsetHeight + EDGE;
      }
      makeRoom();
    }
    showHint();
    Object.keys(MODES).forEach((mode, i) => modeButtons[i].setAttribute('aria-pressed', String(mode === writing.mode)));
  }

  // Changing the way of typing keeps every word. The spots are kept too, in case it is changed back.
  function setMode(mode) {
    if (!writing || writing.mode === mode) return;
    writing.mode = mode;
    if (writings.has(writing.id)) save(writing);
    draw();
  }

  space.addEventListener('click', (event) => {
    if (writing?.mode !== 'anywhere' || event.target !== space) return;
    const { left, top } = space.getBoundingClientRect();
    const { fontSize } = getComputedStyle(space);
    space.querySelector('p')?.remove();
    const box = addSpot(event.clientX - left, event.clientY - top - parseFloat(fontSize) * 0.8); // the first line is at the finger
    makeRoom();
    box.focus({ preventScroll: true });
  });

  const here = () => [...writings.values()].filter((record) => record.place === place).sort((a, b) => b.changed - a.changed);

  // Only shown when there is more than one, which so far only happens after restoring a backup.
  function listPages() {
    const all = here().filter((record) => record.text.trim());
    pagesMenu.open(false);
    pagesMenu.nodes[0].hidden = all.length < 2;
    pagesList.replaceChildren(...all.map((record) => el('button', {
      type: 'button', class: 'menu-item',
      on: {
        click: () => {
          writing = record;
          pagesMenu.open(false);
          draw();
        },
      },
    }, el('span', { class: 'truncate' }, `${isDated ? `${dayOf(record.created)}: ` : ''}${record.text.trim().split('\n')[0]}`))));
  }

  function say(words) {
    problem.textContent = words;
    problem.hidden = !words;
  }

  // Call when the page is on the screen, because paragraphs have to be measured.
  async function show() {
    writing = undefined;
    space.replaceChildren();
    delete space.dataset.mode;
    date.hidden = true;
    pagesMenu.nodes[0].hidden = true;
    pagesMenu.open(false);
    try {
      await load();
    } catch (error) {
      console.error(error);
      say('Your writing could not be opened. Close the app fully and open it again.');
      return;
    }
    say('');
    if (page.hidden || writing) return;
    writing = here()[0] ?? { id: crypto.randomUUID(), place, created: localTime(), changed: 0, mode: 'paragraphs', text: '', spots: [] };
    listPages();
    draw();
  }

  // Call when the look changes: another font or size makes the writing taller or shorter.
  function refit() {
    if (page.hidden || !writing) return;
    boxes().forEach(fit);
    if (writing.mode === 'anywhere') makeRoom();
  }
  document.fonts.addEventListener('loadingdone', refit);

  addEventListener('saving', ({ detail: isSaved }) => {
    say(isSaved ? '' : 'This isn’t being saved. Copy your words somewhere safe before you close the app.');
  });

  return { nodes: [...pagesMenu.nodes, date, problem, space], typing, show, refit, hide: flush };
}
