// The space to write in on a page, straight onto the background, in one of two ways:
//   paragraphs: one text, from the top
//   anywhere: a tap on any empty spot starts a paragraph there
// Only plain text fields are used, and their words are never changed while someone types, so the keyboard's
// microphone, autocorrect and undo all work.
import { save, writings } from './db.js';
import { dropDown, el } from './dom.js';
import { dayOf, localTime } from './time.js';

const EDGE = 24; // the space at the sides of the page
const RIGHT = 8; // words can go nearly to the right edge of the screen
const NARROWEST = 48; // room for a short word, when a paragraph is started right at the edge
const GAP = 8; // between paragraphs that would touch
const MODES = { paragraphs: 'Paragraphs', anywhere: 'Type Anywhere' };
const growsByItself = CSS.supports('field-sizing', 'content');

const join = (spots) => spots.map(({ text }) => text).join('\n\n');
const areCurrent = ({ spots, text }) => spots?.length > 0 && join(spots) === text; // where paragraphs are still counts

// Changes a page's words from outside the page. Paragraphs stay where they were put, when the change is inside one.
export function changeText(record, text) {
  if (areCurrent(record)) {
    const old = record.text;
    const shorter = Math.min(old.length, text.length);
    let start = 0;
    while (start < shorter && old[start] === text[start]) start += 1;
    let end = 0; // counted from the end
    while (end < shorter - start && old.at(-1 - end) === text.at(-1 - end)) end += 1;
    let from = 0;
    for (const spot of record.spots) {
      const to = from + spot.text.length;
      if (start >= from && old.length - end <= to) {
        spot.text = text.slice(from, to + text.length - old.length);
        break;
      }
      from = to + 2; // the empty line between them
    }
  }
  record.text = text;
}

// Adds words at the end of a page, in a paragraph of their own if paragraphs were put in places.
export function addWords(record, words) {
  if (areCurrent(record)) {
    const lowest = Math.max(...record.spots.map(({ y }) => y));
    record.spots.push({ x: EDGE, y: lowest + 2 * EDGE, text: words }); // moves down by itself if there is no room
    record.text = join(record.spots);
  } else {
    record.text = [record.text, words].filter(Boolean).join('\n');
  }
}

// page: what scrolls. isDated: show the day it was started, under the title.
export function writingSpace(page, isDated) {
  const title = el('input', {
    'aria-label': 'Title', placeholder: 'Title', autocapitalize: 'words', enterkeyhint: 'next',
    class: 'mt-2.5 mb-5 block w-full shrink-0 bg-transparent text-[1.5em] leading-tight outline-none placeholder:text-muted',
    on: {
      input: () => {
        writing.title = title.value;
        keepRecord();
      },
      keydown: (event) => {
        if (event.key !== 'Enter' || event.isComposing) return;
        event.preventDefault();
        if (writing.mode === 'paragraphs') focus();
        else title.blur();
      },
    },
  });
  const date = el('p', { class: 'mb-4 text-muted' });
  const space = el('div', { class: 'space' });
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
    keepRecord();
  }

  function keepRecord() {
    const isNew = !writings.has(writing.id);
    if (isNew && !writing.text.trim() && !writing.title.trim()) return;
    if (isNew) writing.created = localTime(); // the day of the first words, even if the page was opened the day before
    save(writing);
    date.textContent = dayOf(writing.created);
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

  // Call when the page is on the screen, because paragraphs have to be measured.
  function open(record) {
    writing = record;
    writing.title ??= '';
    title.value = writing.title;
    date.textContent = dayOf(writing.created);
    show(true);
    draw();
  }

  function show(isShown) {
    title.hidden = !isShown;
    date.hidden = !isShown || !isDated;
    space.hidden = !isShown;
  }

  function close() {
    show(false);
    writing = undefined;
    space.replaceChildren();
    delete space.dataset.mode;
  }

  function focus() {
    if (writing.mode === 'paragraphs') space.querySelector('textarea').focus({ preventScroll: true });
  }

  // Call when the look changes: another font or size makes the writing taller or shorter.
  function refit() {
    if (page.hidden || !writing) return;
    boxes().forEach(fit);
    if (writing.mode === 'anywhere') makeRoom();
  }
  document.fonts.addEventListener('loadingdone', refit);

  return { title, nodes: [date, space], typing, open, close, focus, refit };
}
