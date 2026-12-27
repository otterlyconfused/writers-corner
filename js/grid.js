// The grid of a writing place: every page and folder as a tile, in one folder at a time.
//   Viewing: a tap opens. Held, a tile can be dragged: over the space between others they make room, on the middle of a
//            page it becomes one with it, and on a folder it goes in.
//   Writing: a tap types right in the tile.
import { save } from './db.js';
import { el } from './dom.js';
import { addPage, changeText } from './writing.js';

const HOLD_MS = 450;
const PAUSE_MS = 280; // over a space this long, the others make room
const UNDO_MS = 6000;
const STILL = 10; // a finger is never perfectly still
const EDGE = 90; // dragging this close to the top or bottom scrolls
const GAP = 14; // these two as in .tile in css/tailwind.css
const HEIGHT = 160;

const isPage = (item) => 'text' in item;

// place: its name in the address. inFolder(folder): what is in it, in order. pagesIn(folder): how many pages.
// putAt(item, folder, index): moves it there and saves it.
export function tileGrid({ place, title, scroller, inFolder, pagesIn, putAt }) {
  let here = null; // the folder that is shown, or null for everything at the top
  let items = [];
  let isWriting = false;
  let undoing; // the timer that takes the Undo button away
  const tiles = new Map(); // by item

  const address = (folder) => `#${place}/grid${folder ? `/${folder.id}` : ''}`;

  const back = document.querySelector('main[data-page="settings"] a').cloneNode(true);
  const list = el('a', { class: 'glass' }, 'List Layout');
  const out = el('span', { class: 'glass out', hidden: '' }, 'Move Out'); // only while something in a folder is dragged
  const names = ['Viewing', 'Writing'].map((name) => el('span', {}, name));
  const toggle = el('button', { type: 'button', role: 'switch', 'aria-label': 'Writing', class: 'glass toggle' }, ...names);
  const heading = el('h1', { class: 'mt-2.5 mb-5 text-[1.5em] leading-tight' });
  const grid = el('div', { class: 'relative' });
  const undo = el('button', { type: 'button', class: 'glass undo', hidden: '' }, 'Undo');
  const element = el('div', { hidden: '' },
    el('div', { class: 'flex min-h-11 items-center justify-between' }, el('div', { class: 'flex items-center' }, back, list, out), toggle),
    heading, grid, undo);

  function setWriting(isOn) {
    isWriting = isOn;
    if (grid.contains(document.activeElement)) document.activeElement.blur();
    grid.classList.toggle('viewing', !isOn);
    toggle.setAttribute('aria-checked', String(isOn));
    for (const field of grid.querySelectorAll('input, textarea')) {
      field.readOnly = !isOn;
      field.tabIndex = isOn ? 0 : -1;
      field.scrollTop = 0;
    }
  }
  toggle.addEventListener('click', () => setWriting(!isWriting));

  function openItem(item) {
    location.hash = isPage(item) ? `${place}/${item.id}` : address(item);
  }

  function pageTile(record) {
    const words = el('textarea', { 'aria-label': 'Write', autocapitalize: 'sentences', spellcheck: 'true', on: { input: () => {
      changeText(record, words.value);
      save(record);
    } } });
    words.value = record.text;
    if (record.photos?.length) words.placeholder = 'Photo'; // for a note with nothing else
    const name = el('input', { 'aria-label': 'Title', autocapitalize: 'words', on: { input: () => {
      record.title = name.value;
      save(record);
    } } });
    name.value = record.title ?? '';
    return el('div', { class: 'tile' }, ...(name.value.trim() ? [name] : []), words);
  }

  function folderTile(folder) {
    const count = pagesIn(folder.id);
    return el('div', { class: 'tile' }, el('p', { class: 'band' }, folder.name), el('p', { class: 'truncate text-muted' }, `${count} ${count === 1 ? 'note' : 'notes'}`));
  }

  function draw() {
    items = inFolder(here?.id ?? null);
    tiles.clear();
    for (const item of items) tiles.set(item, isPage(item) ? pageTile(item) : folderTile(item));
    grid.replaceChildren(...tiles.values());
    arrange();
    setWriting(isWriting);
  }

  // Puts every tile in its spot, two in a row. They slide there.
  function arrange() {
    items.forEach((item, i) => {
      if (item === held?.item) return;
      tiles.get(item).style.transform = `translate(calc(${i % 2} * (100% + ${GAP}px)), ${Math.floor(i / 2) * (HEIGHT + GAP)}px)`;
    });
    grid.style.height = `${Math.ceil(items.length / 2) * (HEIGHT + GAP)}px`;
  }

  // folder: a record, or null for the top. parent: the folder around it, if any.
  function open(folder, parent) {
    here = folder;
    heading.textContent = folder?.name ?? title;
    back.hidden = !folder;
    back.href = address(parent);
    list.href = `#${place}${folder ? `/${folder.id}` : ''}`;
    element.hidden = false;
    draw();
  }

  function close() {
    letGo();
    forgetUndo();
    element.hidden = true;
    grid.replaceChildren();
    tiles.clear();
  }

  // The one underneath keeps its title and place. The other's title and words go under its words, and it is kept in
  // Recently Deleted. Both are saved together, so no words can be lost between them.
  function combine(item, under) {
    const { text, spots, mode, styles, photos } = structuredClone(under);
    addPage(under, item);
    item.deleted = Date.now();
    save(under);
    save(item);
    draw();
    undo.onclick = () => {
      Object.assign(under, { text, spots, mode, styles, photos });
      delete item.deleted;
      save(under);
      save(item);
      forgetUndo();
      draw();
    };
    undo.hidden = false;
    clearTimeout(undoing);
    undoing = setTimeout(forgetUndo, UNDO_MS);
  }

  function forgetUndo() {
    clearTimeout(undoing);
    undo.hidden = true;
  }
  // Doing anything else means it was right. It must not undo what is written after it.
  element.addEventListener('input', forgetUndo);

  // Holding and dragging.
  let pressed; // { item, start }: touched, but not held long enough yet
  let held; // { item, grip, was }: being dragged. grip: where in the tile the finger is. was: the order before.
  let timer;
  let at;
  let target; // a tile's item, or out
  let wanted; // { timer, key }: the order it is over, while waiting to be sure
  let justHeld = false;

  function inGrid({ x, y }) {
    const { left, top } = grid.getBoundingClientRect();
    return { x: x - left, y: y - top };
  }

  function spotOf(i) {
    const width = (grid.clientWidth - GAP) / 2;
    return { left: (i % 2) * (width + GAP), top: Math.floor(i / 2) * (HEIGHT + GAP), width };
  }

  function press(event, point) {
    if (isWriting) return;
    const tile = event.target.closest('.tile');
    const item = items.find((each) => tiles.get(each) === tile);
    if (!item) return;
    at = { x: point.clientX, y: point.clientY };
    pressed = { item, start: at };
    timer = setTimeout(lift, HOLD_MS);
  }

  function lift() {
    const { item } = pressed;
    const point = inGrid(at);
    const { left, top } = spotOf(items.indexOf(item));
    held = { item, grip: { x: point.x - left, y: point.y - top }, was: items };
    pressed = undefined;
    forgetUndo();
    tiles.get(item).classList.add('held');
    if (here) {
      list.hidden = true;
      out.hidden = false;
    }
    follow();
  }

  function move(event, point) {
    if (pressed && Math.hypot(point.clientX - pressed.start.x, point.clientY - pressed.start.y) > STILL) letGo(); // it is a scroll
    if (!held) return;
    event.preventDefault(); // or the page would scroll
    at = { x: point.clientX, y: point.clientY };
    aim(); // at once, so letting go quickly still counts
  }

  // Runs all the while it is dragged, because the page can scroll under a finger that is still.
  function follow() {
    if (!held) return;
    const { top, bottom } = scroller.getBoundingClientRect();
    if (at.y < top + EDGE) scroller.scrollTop -= (top + EDGE - at.y) / 8;
    if (at.y > bottom - EDGE) scroller.scrollTop += (at.y - bottom + EDGE) / 8;
    aim();
    const { x, y } = inGrid(at);
    tiles.get(held.item).style.transform = `translate(${x - held.grip.x}px, ${y - held.grip.y}px) scale(${target ? 0.72 : 1.03})`;
    requestAnimationFrame(follow);
  }

  function setTarget(next) {
    if (next === target) return;
    const lit = (thing) => (thing === out ? out : tiles.get(thing));
    if (target) lit(target)?.classList.remove('target');
    target = next;
    if (target) lit(target).classList.add('target');
  }

  function stopWaiting() {
    clearTimeout(wanted?.timer);
    wanted = undefined;
  }

  // Over the middle of a tile: become one with it, or go in. Anywhere else, after a moment: the others make room.
  function aim() {
    const { item } = held;
    if (here) {
      const box = out.getBoundingClientRect();
      if (at.x > box.left - 14 && at.x < box.right + 14 && at.y < box.bottom + 14) {
        stopWaiting();
        setTarget(out);
        return;
      }
    }
    const { x, y } = inGrid(at);
    let near;
    items.forEach((other, i) => {
      const { left, top, width } = spotOf(i);
      const away = Math.max(left - x, 0, x - left - width) + Math.max(top - y, 0, y - top - HEIGHT);
      if (!near || away < near.away) near = { other, away, x: (x - left) / width, y: (y - top) / HEIGHT };
    });
    if (near.other === item) {
      stopWaiting();
      setTarget(undefined);
      return;
    }
    const isMiddle = near.x > 0.2 && near.x < 0.8 && near.y > 0.14 && near.y < 0.86;
    if (isMiddle && (!isPage(near.other) || isPage(item))) {
      stopWaiting();
      setTarget(near.other);
      return;
    }
    setTarget(undefined);
    const order = items.filter((each) => each !== item);
    order.splice(order.indexOf(near.other) + (near.x > 0.5 ? 1 : 0), 0, item);
    const key = order.map(({ id }) => id).join();
    if (key === wanted?.key) return;
    stopWaiting();
    if (key === items.map(({ id }) => id).join()) return;
    wanted = {
      key,
      timer: setTimeout(() => {
        items = order;
        wanted = undefined;
        arrange();
      }, PAUSE_MS),
    };
  }

  // Ends a drag without doing anything. Everything goes back to where it was.
  function letGo() {
    clearTimeout(timer);
    pressed = undefined;
    if (!held) return;
    stopWaiting();
    setTarget(undefined);
    tiles.get(held.item)?.classList.remove('held');
    items = held.was;
    held = undefined;
    list.hidden = false;
    out.hidden = true;
    arrange();
  }

  function release(event) {
    if (!held) {
      letGo();
      return;
    }
    event.preventDefault(); // so it doesn't count as a tap too
    justHeld = true;
    setTimeout(() => {
      justHeld = false;
    });
    const { item, was } = held;
    const onto = target;
    const order = items;
    letGo();
    if (onto === out) {
      putAt(item, here.folder ?? null);
      draw();
    } else if (onto && !isPage(onto)) {
      putAt(item, onto.id);
      draw();
    } else if (onto) {
      combine(item, onto);
    } else if (order !== was && order.indexOf(item) !== was.indexOf(item)) {
      putAt(item, here?.id ?? null, order.indexOf(item));
      items = order;
      arrange();
    }
  }

  // Touches, and a mouse. Only one finger counts.
  grid.addEventListener('touchstart', (event) => {
    if (event.touches.length > 1) letGo();
    else press(event, event.touches[0]);
  }, { passive: true });
  grid.addEventListener('touchmove', (event) => move(event, event.touches[0]), { passive: false });
  grid.addEventListener('touchend', release);
  grid.addEventListener('touchcancel', letGo);
  grid.addEventListener('mousedown', (event) => {
    if (event.button === 0) press(event, event);
  });
  addEventListener('mousemove', (event) => move(event, event));
  addEventListener('mouseup', release);
  grid.addEventListener('contextmenu', (event) => {
    if (!isWriting) event.preventDefault();
  });
  grid.addEventListener('click', (event) => {
    const tile = event.target.closest('.tile');
    const item = items.find((each) => tiles.get(each) === tile);
    if (!item || justHeld) return;
    if (!isWriting || !isPage(item)) openItem(item);
    else if (event.target === tile) tile.querySelector('textarea').focus(); // next to the words
  });

  const startViewing = () => {
    isWriting = false;
  };
  return { element, address, open, close, startViewing };
}
