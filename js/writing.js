// The space to write in on a page, straight onto the background, in one of two ways:
//   paragraphs: one text, from the top
//   anywhere: a tap on any empty spot starts a paragraph there
// Only plain text fields are used, and their words are never changed while someone types, so the keyboard's
// microphone, autocorrect and undo all work.
import { save, writings } from './db.js';
import { el } from './dom.js';
import { endsWord, flowingField, hasRaised, partOf } from './flow.js';
import { photoLayer } from './photos.js';
import { wordStyle } from './settings.js';
import { dayOf, localTime } from './time.js';
import { wordsMenu } from './words.js';

const EDGE = 24; // the space at the sides of the page
const RIGHT = 8; // words can go nearly to the right edge of the screen
const NARROWEST = 48; // room for a short word, when a paragraph is started right at the edge
const INDENT = 1.5; // times the text size: how far in each paragraph starts, as in a book (--indent in css/tailwind.css)
const GAP = 8; // between paragraphs that would touch
const growsByItself = CSS.supports('field-sizing', 'content');

const join = (spots) => spots.map(({ text }) => text).join('\n\n');
const areCurrent = ({ spots, text }) => spots?.length > 0 && join(spots) === text; // where paragraphs are still counts

// Changes a page's words from outside the page. Paragraphs stay where they were put, when the change is inside one.
export function changeText(record, text) {
  const old = record.text;
  const shorter = Math.min(old.length, text.length);
  let start = 0;
  while (start < shorter && old[start] === text[start]) start += 1;
  let end = 0; // counted from the end
  while (end < shorter - start && old.at(-1 - end) === text.at(-1 - end)) end += 1;
  if (areCurrent(record)) {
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
  // Words with their own look keep it, wherever they are now.
  const back = old.length - end;
  const shift = text.length - old.length;
  // Words typed right before or after them don't take their look.
  const startOf = (at) => (at >= back ? at + shift : Math.min(at, start));
  const endOf = (at) => (at <= start ? at : at >= back ? at + shift : start);
  record.styles = (record.styles ?? []).map(({ from, to, look }) => ({ from: startOf(from), to: endOf(to), look })).filter(({ from, to }) => from < to);
  record.text = text;
}

// Puts another page's title, words and photos at the end of a page, in a paragraph of their own if paragraphs were put in
// places. Words keep their look, and photos go below the ones that are there.
export function addPage(record, { title, text, styles = [], photos = [] }) {
  const lowest = Math.max(roughHeight(record), ...(record.photos ?? []).map(({ y, h }) => y + h + GAP));
  if (photos.length) record.photos = [...(record.photos ?? []), ...photos.map((photo) => ({ ...photo, y: Math.round(photo.y + lowest) }))];
  const words = [title?.trim(), text].filter(Boolean).join('\n');
  if (!words) return;
  if (areCurrent(record)) {
    const last = Math.max(...record.spots.map(({ y }) => y));
    record.spots.push({ x: EDGE, y: last + 2 * EDGE, text: words }); // moves down by itself if there is no room
    record.text = join(record.spots);
  } else {
    record.text = [record.text, words].filter(Boolean).join('\n');
  }
  const start = record.text.length - text.length;
  record.styles = [...(record.styles ?? []), ...styles.map(({ from, to, look }) => ({ from: from + start, to: to + start, look }))];
}

// About how tall the words of a page are, when it isn't on the screen. Only used to put photos near their own words.
const roughHeight = ({ text }) => text.split('\n').reduce((lines, line) => lines + Math.max(1, Math.ceil(line.length / 40)), 0) * 29;

// page: what scrolls. isDated: show the day it was started, under the title. isAnywhere: its pages are typed on anywhere.
export function writingSpace(page, isDated, isAnywhere) {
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
  let writing; // the record that is open
  let isFlowing = false; // the page has photos or words with their own look, so it needs the text fields of js/flow.js
  let isMixed = false; // it has words with their own look

  const photos = photoLayer(space, page, {
    moving: goAround,
    changed: (list) => {
      writing.photos = list;
      if (isFlowing !== (isMixed || list.length > 0 || hasRaised(writing.text))) drawWords();
      goAround();
      if (writing.mode === 'anywhere') makeRoom();
      if (writing.text.trim()) keep(); // paragraphs may have moved
      else keepRecord();
    },
  });
  const problem = el('p', { role: 'status', class: 'mb-4', hidden: '' }, 'That photo couldn’t be added.');
  const picker = el('input', { type: 'file', accept: 'image/*', multiple: '', hidden: '' });
  const plus = el('button', { type: 'button', class: 'glass photo-plus', on: { click: () => picker.click() } }, 'Add Photo');
  const words = wordsMenu({ look: lookNow, selected: () => (latest ? latest.box.value.slice(latest.from, latest.to) : ''), choose, place: () => writing.place, hold: () => hold() });
  picker.addEventListener('change', async () => {
    const files = [...picker.files];
    const record = writing;
    picker.value = '';
    problem.hidden = true;
    for (const file of files) {
      try {
        await photos.add(file, () => Math.max(0, ...boxes().map(wordsEnd)), () => writing === record);
      } catch (error) {
        console.warn(error);
        problem.hidden = false;
        setTimeout(() => { problem.hidden = true; }, 5000);
      }
    }
  });

  // What was last selected, or where the cursor was: { box, from, to }, counted in letters.
  let latest;
  let held; // the same, from just before a tap on Page Settings, because the phone may let go of the words during the tap
  let nextLook = {}; // for what is typed next, until it is typed
  function seeSelection() {
    const box = writing && boxes().find((other) => other.contains(document.activeElement));
    if (!box) return;
    const range = box.selected ? box.selected() : { from: box.selectionStart, to: box.selectionEnd };
    if (!range) return;
    latest = { box, ...range };
    if (range.from < range.to) nextLook = {};
    words.update();
  }
  document.addEventListener('selectionchange', seeSelection);

  const typedIn = () => boxes().find((box) => box.contains(document.activeElement));
  // Words are only remembered as selected while Page Settings is open.
  function unselect() {
    if (latest) latest = { ...latest, from: latest.to };
  }
  space.addEventListener('focusout', unselect);

  function lookNow() {
    if (latest && !latest.box.isConnected) latest = undefined;
    const box = typedIn();
    if (box && latest?.from === latest?.to) return { ...(box.look?.() ?? {}), ...nextLook };
    return { ...(latest?.box.lookAt?.(latest.from, latest.to) ?? {}), ...nextLook };
  }

  // Gives the selected words another font, size or thickness, or the next ones, wherever they are typed.
  function choose(change) {
    latest = held ?? latest;
    held = undefined;
    if (latest && !latest.box.isConnected) latest = undefined;
    const isTyping = Boolean(latest && typedIn() === latest.box);
    const { from, to } = latest ?? {};
    if (!isFlowing) {
      isFlowing = true;
      if (boxes().length) makeFlowing();
    }
    isMixed = true;
    if (from < to) {
      latest = { box: latest.box, from, to };
      if (isTyping) focusOn(latest);
      latest.box.setLook(change, latest);
    } else if (isTyping) { // at the cursor, and the keyboard stays open
      focusOn({ box: latest.box, from, to });
      if (Object.keys(nextLook).length) nextLook = { ...nextLook, ...change };
      latest.box.setLook(change);
    } else nextLook = { ...nextLook, ...change };
    words.update();
  }

  // Makes sure the cursor is still there, because the text field may be a new one. A cursor that is there isn't moved, or a
  // look that was just picked for the next words would be lost.
  function focusOn({ box, from, to }) {
    if (typedIn() !== box) box.focus({ preventScroll: true });
    const now = box.selected();
    if (now?.from !== from || now.to !== to) box.select(from, to);
    latest = { box, from, to };
  }

  // The next words get their look where the writer taps to type them.
  space.addEventListener('click', ({ target }) => {
    const box = boxes().find((other) => other.contains(target));
    if (!box?.setLook || !Object.keys(nextLook).length) return;
    setTimeout(() => { // once the cursor is there
      const range = box.isConnected && box.selected();
      if (range && range.from === range.to) box.setLook(nextLook);
    }, 60);
  });
  space.addEventListener('input', ({ inputType }) => {
    if (inputType) nextLook = {}; // typed
  });

  // Page Settings: hold as it is touched, and letGo as it opens. The keyboard closes, and the words are remembered.
  function hold() {
    seeSelection(); // Safari doesn't always say when the selection changes
    held = latest && { ...latest };
  }
  function letGo() {
    if (!held) seeSelection();
    const selected = held ?? latest;
    held = undefined;
    if (space.contains(document.activeElement) || document.activeElement === title) document.activeElement.blur();
    latest = selected;
    if (writing) words.update();
  }

  // Changes every text field of the page to the kind that can have more than one look. Returns the one for box.
  function makeFlowing(box) {
    isFlowing = true;
    let result;
    for (const old of boxes()) {
      const made = writing.mode === 'anywhere' ? addSpot(old.offsetLeft, old.offsetTop, old.value) : addText(old.value, []);
      if (old === box) result = made;
      if (latest?.box === old) latest.box = made;
      if (held?.box === old) held.box = made;
      old.remove();
    }
    return result;
  }

  function goAround() {
    if (!isFlowing) return;
    const list = photos.list();
    for (const box of boxes()) box.goAround(list);
  }

  // Where the words of a text field end. The field itself can be taller, to be easy to tap.
  function wordsEnd(box) {
    if (box.wordsEnd) return box.wordsEnd();
    if (writing.mode === 'anywhere') return box.offsetTop + box.offsetHeight;
    const { scrollTop } = page;
    const { height } = box.style;
    box.style.minHeight = '0';
    if (!growsByItself) box.style.height = 'auto';
    const end = box.offsetTop + (growsByItself ? box.offsetHeight : box.scrollHeight);
    box.style.minHeight = '';
    box.style.height = height;
    page.scrollTop = scrollTop;
    return end;
  }

  const boxes = () => [...space.querySelectorAll('textarea, .flow')]
    .sort((a, b) => a.offsetTop - b.offsetTop || a.offsetLeft - b.offsetLeft);

  function fit(box) {
    if (box.goAround) box.goAround(photos.list());
    if (growsByItself || box.goAround) return;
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
    const lowest = Math.max(0, photos.lowest(), ...all.map((box) => box.offsetTop + box.offsetHeight));
    space.style.minHeight = `calc(${lowest}px + 50dvh)`; // there is always empty page left to tap
  }

  // Keeps what is on the page. A page nothing was ever written on isn't saved.
  function keep() {
    if (writing.mode === 'anywhere') {
      writing.spots = boxes().filter((box) => box.value.trim())
        .map((box) => ({ x: box.offsetLeft, y: box.offsetTop, text: box.value }));
      writing.text = join(writing.spots);
      let at = 0;
      writing.styles = boxes().filter((box) => box.value.trim()).flatMap((box) => {
        const start = at;
        at += box.value.length + 2; // the empty line between them
        return (box.styles ?? []).map(({ from, to, look }) => ({ from: from + start, to: to + start, look }));
      });
    } else {
      writing.text = boxes()[0].value;
      writing.styles = boxes()[0].styles ?? [];
    }
    keepRecord();
  }

  function keepRecord() {
    const isNew = !writings.has(writing.id);
    if (isNew && !writing.text.trim() && !writing.title.trim() && !writing.photos?.length) return;
    if (isNew) writing.created = localTime(); // the day of the first words, even if the page was opened the day before
    save(writing);
    date.textContent = dayOf(writing.created);
  }

  function textBox(label, words, styles = []) {
    if (isFlowing) return flowingField(label, words, styles, (look) => wordStyle(look, writing.place));
    const box = el('textarea', { 'aria-label': label, rows: 1, autocapitalize: 'sentences', autocorrect: 'on', spellcheck: 'true' });
    box.value = words;
    // The th of 5th is raised as soon as the word is finished, which takes the other kind of text field.
    box.addEventListener('input', (event) => {
      if (!endsWord(event) || !hasRaised(box.value)) return;
      setTimeout(() => {
        if (!box.isConnected) return;
        const { selectionStart, selectionEnd } = box;
        const made = makeFlowing(box);
        made.focus({ preventScroll: true });
        made.select(selectionStart, selectionEnd);
      });
    });
    box.addEventListener('blur', () => setTimeout(() => {
      if (box.isConnected && hasRaised(box.value) && !space.contains(document.activeElement)) makeFlowing(box);
    }));
    return box;
  }

  const indent = () => INDENT * parseFloat(getComputedStyle(space).fontSize);

  function addSpot(x, y, words = '', styles = []) {
    const box = textBox('Paragraph', words, styles);
    // Its first word is exactly where the tap was, all the way across the page.
    const left = Math.round(Math.max(RIGHT, Math.min(x, space.clientWidth - RIGHT - NARROWEST - indent())));
    const room = space.clientWidth - left - (left > space.clientWidth / 2 ? RIGHT : EDGE);
    // Only as wide as its words where the phone can do that, so the empty space beside it can be tapped too.
    box.style.cssText = `left: ${left}px; top: ${Math.round(Math.max(0, y))}px; ${growsByItself && !isFlowing ? 'max-width' : 'width'}: ${room}px`;
    box.addEventListener('input', () => {
      fit(box);
      makeRoom();
      keep();
    });
    box.addEventListener('focusout', () => {
      if (box.value.trim()) return;
      box.remove();
      showHint();
    });
    space.append(box);
    fit(box);
    return box;
  }

  // The one text of a page typed in paragraphs.
  function addText(words, styles) {
    const box = textBox('Write', words, styles);
    box.placeholder = 'Write';
    box.addEventListener('input', () => {
      fit(box);
      keep();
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
    space.dataset.mode = writing.mode;
    isMixed = false;
    latest = undefined;
    nextLook = {};
    photos.draw(writing.photos);
    drawWords();
  }

  function drawWords() {
    boxes().forEach((box) => box.remove());
    isMixed ||= writing.styles?.length > 0;
    isFlowing = isMixed || photos.list().length > 0 || hasRaised(writing.text);
    space.style.minHeight = `max(60dvh, ${photos.lowest()}px + 30dvh)`;
    if (writing.mode === 'paragraphs') {
      addText(writing.text, writing.styles);
    } else if (join(writing.spots) === writing.text) {
      let at = 0;
      for (const { x, y, text } of writing.spots) {
        addSpot(x, y, text, partOf(writing.styles ?? [], at, at + text.length));
        at += text.length + 2;
      }
      makeRoom();
    } else { // written or changed as paragraphs: they line up from the top
      let y = 0;
      let at = 0;
      for (const paragraph of writing.text.split(/(\n{2,})/)) {
        const start = at;
        at += paragraph.length;
        if (!paragraph.trim()) continue;
        const box = addSpot(EDGE, y, paragraph, partOf(writing.styles ?? [], start, at));
        y += box.offsetHeight + EDGE;
      }
      makeRoom();
    }
    showHint();
  }

  space.addEventListener('click', (event) => {
    if (writing?.mode !== 'anywhere' || event.target !== space) return;
    const { left, top } = space.getBoundingClientRect();
    const { fontSize } = getComputedStyle(space);
    space.querySelector('p')?.remove();
    const look = nextLook;
    const hasLook = Object.keys(look).length > 0;
    if (hasLook) {
      isMixed = true;
      isFlowing = true;
    }
    const box = addSpot(event.clientX - left - indent(), event.clientY - top - parseFloat(fontSize) * 0.8); // the first line is at the finger
    makeRoom();
    box.focus({ preventScroll: true });
    if (!hasLook) return;
    box.select(0);
    box.setLook(look);
  });

  // Call when the page is on the screen, because paragraphs have to be measured.
  function open(record) {
    writing = record;
    writing.title ??= '';
    writing.mode = isAnywhere ? 'anywhere' : 'paragraphs'; // older pages could be either. Every word stays, and so do the spots.
    title.value = writing.title;
    date.textContent = dayOf(writing.created);
    show(true);
    draw();
    words.update();
  }

  function show(isShown) {
    title.hidden = !isShown;
    date.hidden = !isShown || !isDated;
    space.hidden = !isShown;
    plus.hidden = !isShown;
    words.quick.hidden = !isShown;
    problem.hidden = true;
  }

  function close() {
    show(false);
    words.open(false);
    latest = undefined;
    held = undefined;
    writing = undefined;
    photos.draw();
    space.replaceChildren();
    delete space.dataset.mode;
  }

  function focus() {
    if (writing.mode === 'paragraphs') boxes()[0].focus({ preventScroll: true });
  }

  // Call when the look changes: another font or size makes the writing taller or shorter.
  function refit() {
    if (page.hidden || !writing) return;
    boxes().forEach(fit);
    if (writing.mode === 'anywhere') makeRoom();
    words.update();
  }
  document.fonts.addEventListener('loadingdone', refit);

  // Page Settings closed.
  function forget() {
    unselect();
    if (writing) words.update();
  }

  return { title, plus, quick: words.quick, forget, nodes: [problem, date, space, picker], settings: [words], hold, letGo, open, close, focus, refit };
}
