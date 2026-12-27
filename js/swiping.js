// Swiping a note in a list to the left brings up Delete beside it. Any element with data-swipe can be swiped. Swiping it
// back, or a tap anywhere else, puts it back.
import { el } from './dom.js';

const STARTS = 10; // less than this could still be a tap or a scroll
const WIDE = 96; // how far it goes, to make room for Delete

// chosen(row): Delete was tapped. Nothing is deleted here.
export function swipeable(list, chosen) {
  let row; // what is touched
  let start;
  let isSwiping = false;
  let shown; // { row, holder, x }, the one that Delete is beside
  let justSwiped = false;

  function slide(x, isSmooth) {
    shown.x = x;
    shown.row.style.transition = shown.holder.style.transition = isSmooth ? 'translate 220ms ease-out, opacity 220ms ease-out' : 'none';
    shown.row.style.translate = `${x}px 0`;
    shown.holder.style.opacity = Math.min(1, -x / WIDE);
  }

  function bring() {
    if (shown?.row === row) return;
    putBack();
    const target = row;
    const button = el('button', { type: 'button', class: 'glass', on: {
      click: () => {
        putBack();
        chosen(target);
      },
    } }, 'Delete');
    const holder = el('div', { class: 'swipe-delete' }, el('div', { style: `height: ${row.offsetHeight}px` }, button));
    row.after(holder);
    shown = { row, holder, x: 0 };
  }

  function putBack() {
    if (!shown) return;
    const { row: old, holder } = shown;
    slide(0, true);
    shown = undefined;
    holder.inert = true;
    setTimeout(() => holder.remove(), 220);
    old.style.translate = '';
  }

  function press({ target }, point) {
    row = target.closest('[data-swipe]');
    start = { x: point.clientX, y: point.clientY, from: shown && shown.row === row ? shown.x : 0 };
  }

  function move(event, point) {
    if (!row) return;
    const x = point.clientX - start.x;
    const y = point.clientY - start.y;
    if (!isSwiping) {
      if (Math.hypot(x, y) < STARTS) return;
      const isSideways = Math.abs(x) > Math.abs(y) && (x < 0 || start.from < 0);
      if (!isSideways || row.classList.contains('lifted') || row.classList.contains('dragged')) { // a scroll, or it is being moved
        row = undefined;
        return;
      }
      isSwiping = true;
      bring();
    }
    event.preventDefault(); // or the list would scroll
    slide(Math.max(-WIDE - 20, Math.min(0, start.from + x)), false);
  }

  function release() {
    if (isSwiping) {
      justSwiped = true;
      setTimeout(() => { justSwiped = false; });
      if (shown.x < -WIDE / 2) slide(-WIDE, true);
      else putBack();
    }
    row = undefined;
    isSwiping = false;
  }

  list.addEventListener('touchstart', (event) => {
    if (event.touches.length > 1) release();
    else press(event, event.touches[0]);
  }, { passive: true });
  list.addEventListener('touchmove', (event) => move(event, event.touches[0]), { passive: false });
  list.addEventListener('touchend', release);
  list.addEventListener('touchcancel', release);
  list.addEventListener('mousedown', (event) => {
    if (event.button === 0) press(event, event);
  });
  addEventListener('mousemove', (event) => move(event, event));
  addEventListener('mouseup', release);
  list.addEventListener('dragstart', (event) => {
    if (event.target.closest('[data-swipe]')) event.preventDefault();
  });
  // A tap that ends a swipe, or puts a row back, doesn't open anything.
  document.addEventListener('click', (event) => {
    const isAway = shown && !shown.holder.contains(event.target);
    if (!justSwiped && !isAway) return;
    if (list.contains(event.target)) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (!justSwiped) putBack();
  }, { capture: true });

  return { putBack };
}
