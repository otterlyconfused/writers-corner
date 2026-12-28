// The space to write in on a page, straight onto the background: one text, in paragraphs, from the top.
// Only plain text fields are used, and their words are never changed while someone types, so the keyboard's
// microphone, autocorrect and undo all work.
import { save, writings } from './db.js';
import { el } from './dom.js';
import { endsWord, flowingField, hasRaised } from './flow.js';
import { photoLayer } from './photos.js';
import { wordStyle } from './settings.js';
import { dayOf, localTime } from './time.js';
import { wordsMenu } from './words.js';

const GAP = 8; // above photos that are added from another page
const growsByItself = CSS.supports('field-sizing', 'content');

// Changes a page's words from outside the page.
export function changeText(record, text) {
  const old = record.text;
  const shorter = Math.min(old.length, text.length);
  let start = 0;
  while (start < shorter && old[start] === text[start]) start += 1;
  let end = 0; // counted from the end
  while (end < shorter - start && old.at(-1 - end) === text.at(-1 - end)) end += 1;
  // Words with their own look keep it, wherever they are now.
  const back = old.length - end;
  const shift = text.length - old.length;
  // Words typed right before or after them don't take their look.
  const startOf = (at) => (at >= back ? at + shift : Math.min(at, start));
  const endOf = (at) => (at <= start ? at : at >= back ? at + shift : start);
  record.styles = (record.styles ?? []).map(({ from, to, look }) => ({ from: startOf(from), to: endOf(to), look })).filter(({ from, to }) => from < to);
  record.text = text;
}

// Puts another page's title, words and photos at the end of a page, after an empty line. Words keep
// their look, and photos go below the ones that are there.
export function addPage(record, { title, text, styles = [], photos = [] }) {
  const lowest = Math.max(roughHeight(record), ...(record.photos ?? []).map(({ y, h }) => y + h + GAP));
  if (photos.length) record.photos = [...(record.photos ?? []), ...photos.map((photo) => ({ ...photo, y: Math.round(photo.y + lowest) }))];
  const words = [title?.trim(), text].filter(Boolean).join('\n');
  if (!words) return;
  record.text = [record.text, words].filter(Boolean).join('\n\n');
  const start = record.text.length - text.length;
  record.styles = [...(record.styles ?? []), ...styles.map(({ from, to, look }) => ({ from: from + start, to: to + start, look }))];
}

// About how tall the words of a page are, when it isn't on the screen. Only used to put photos near their own words.
const roughHeight = ({ text }) => text.split('\n').reduce((lines, line) => lines + Math.max(1, Math.ceil(line.length / 40)), 0) * 29;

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
        focus();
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
      makeRoom();
      keepRecord();
    },
  });
  const problem = el('p', { role: 'status', class: 'mb-4', hidden: '' }, 'That photo couldn’t be added.');
  const picker = el('input', { type: 'file', accept: 'image/*', multiple: '', hidden: '' });
  const plus = el('button', { type: 'button', class: 'glass photo-plus', on: { click: () => picker.click() } }, 'Add Photo');
  const words = wordsMenu({ look: lookNow, selected: () => (latest ? latest.box.value.slice(latest.from, latest.to) : ''), choose, page: () => writing, hold: () => hold(), selectAll });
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

  // While someone types, Safari only draws the line again that changed, and forgets that it starts a paragraph, so its indent
  // comes and goes. A change in the indent itself, too small to see, makes it draw them all. The words aren't touched.
  const indentAgain = () => space.classList.toggle('again');
  space.addEventListener('input', indentAgain); // after the text field's own listeners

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
      const made = addText(old.value, []);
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

  const boxes = () => [...space.querySelectorAll('textarea, .flow')];

  function fit(box) {
    if (box.goAround) box.goAround(photos.list());
    if (growsByItself || box.goAround) return;
    const { scrollTop } = page;
    box.style.height = 'auto';
    box.style.height = `${box.scrollHeight}px`;
    page.scrollTop = scrollTop;
  }

  // There is always empty page under the words and photos.
  function makeRoom() {
    space.style.minHeight = `max(60dvh, ${photos.lowest()}px + 30dvh)`;
  }

  // Keeps what is on the page. A page nothing was ever written on isn't saved.
  function keep() {
    const [box] = boxes();
    writing.text = box.value;
    writing.styles = box.styles ?? [];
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
    if (isFlowing) return flowingField(label, words, styles, (look) => wordStyle(look, writing));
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

  function draw() {
    space.replaceChildren();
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
    makeRoom();
    addText(writing.text, writing.styles);
  }

  // Call when the page is on the screen, because the words have to be measured.
  function open(record) {
    writing = record;
    writing.title ??= '';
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
  }

  function focus() {
    boxes()[0].focus({ preventScroll: true });
  }

  // Selects all the words, for Copy or Cut, or to give them another look.
  function selectAll() {
    const [box] = boxes();
    held = undefined;
    nextLook = {};
    focus();
    const to = box.value.length;
    if (box.setSelectionRange) box.setSelectionRange(0, to);
    else box.select(0, to);
    latest = { box, from: 0, to };
    words.update();
  }

  // Call when the look changes: another font or size makes the writing taller or shorter.
  function refit() {
    if (page.hidden || !writing) return;
    boxes().forEach(fit);
    words.update();
  }
  document.fonts.addEventListener('loadingdone', refit);

  // The page got a look of its own, or lost it.
  function restyled() {
    refit();
    if (writing) keepRecord();
  }

  // Page Settings closed.
  function forget() {
    unselect();
    if (writing) words.update();
  }

  return { title, plus, quick: words.quick, forget, nodes: [problem, date, space, picker], settings: [words], hold, letGo, open, close, focus, refit, restyled };
}
