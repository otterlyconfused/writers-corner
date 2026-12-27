// Holding a row in a list, then either letting go (to rename it) or dragging it somewhere else.
// A row is any element with data-row. Folder rows also have aria-expanded, and are inside an element with data-folder
// together with what is in them. One with data-empty never opens by itself.
const HOLD_MS = 450;
const STILL = 10; // a finger is never perfectly still
const EDGE = 90; // dragging this close to the top or bottom scrolls
const OPENS_AFTER_MS = 800; // holding something over a closed folder opens it

// held(row): held and let go. dropped(row, where, target): where is before, after, first (in an open folder), in or end.
export function holdable(list, scroller, { held, dropped }) {
  const line = document.createElement('div');
  line.className = 'drop-line';
  let row; // what is touched
  let start;
  let timer;
  let isLifted = false;
  let isMoving = false;
  let ghost; // the copy under the finger
  let drop; // { where, target }
  let at;
  let over; // the closed folder it is over, and since when
  let justHeld = false;

  function press(event, point) {
    const pressed = event.target.closest('[data-row]');
    if (!pressed || !list.contains(pressed)) return;
    row = pressed;
    start = at = { x: point.clientX, y: point.clientY };
    timer = setTimeout(lift, HOLD_MS);
  }

  function lift() {
    isLifted = true;
    row.classList.add('lifted');
  }

  function move(event, point) {
    if (!row) return;
    at = { x: point.clientX, y: point.clientY };
    const isStill = Math.hypot(at.x - start.x, at.y - start.y) < STILL;
    if (!isLifted) {
      if (!isStill) end(); // it is a scroll
      return;
    }
    event.preventDefault(); // or the list would scroll
    if (!isMoving && !isStill) {
      isMoving = true;
      const { left, top, width } = row.getBoundingClientRect();
      ghost = row.cloneNode(true);
      ghost.removeAttribute('data-row');
      ghost.classList.replace('lifted', 'ghost');
      row.classList.replace('lifted', 'dragged');
      ghost.style.cssText = `left: ${left}px; top: ${top}px; width: ${width}px`;
      scroller.append(ghost, line);
      follow();
    }
    if (isMoving) aim(); // at once, so letting go quickly still counts
  }

  // Runs all the while it is dragged, because the list can scroll under a finger that is still.
  function follow() {
    if (!isMoving) return;
    const { top, bottom } = scroller.getBoundingClientRect();
    if (at.y < top + EDGE) scroller.scrollTop -= (top + EDGE - at.y) / 8;
    if (at.y > bottom - EDGE) scroller.scrollTop += (at.y - bottom + EDGE) / 8;
    ghost.style.translate = `${at.x - start.x}px ${at.y - start.y}px`;
    aim();
    requestAnimationFrame(follow);
  }

  function aim() {
    drop?.target?.classList.remove('drop-in');
    const own = row.hasAttribute('aria-expanded') ? row.closest('[data-folder]') : row; // a folder can't go inside itself
    const rows = [...list.querySelectorAll('[data-row]')].filter((other) => !own.contains(other) && other.getClientRects().length);
    drop = undefined;
    line.hidden = true;
    if (!rows.length) return;
    const target = rows.find((other) => at.y < other.getBoundingClientRect().bottom);
    if (!target) {
      drop = { where: 'end' };
      showLine(list.getBoundingClientRect(), rows.at(-1).getBoundingClientRect().bottom);
      return;
    }
    const box = target.getBoundingClientRect();
    const part = (at.y - box.top) / box.height;
    const isFolder = target.hasAttribute('aria-expanded');
    const isOpen = target.getAttribute('aria-expanded') === 'true';
    let where = part < 0.5 ? 'before' : 'after';
    if (isFolder) where = part < 0.25 ? 'before' : part < 0.75 ? 'in' : isOpen ? 'first' : 'after';
    drop = { where, target };
    if (where === 'in') target.classList.add('drop-in');
    else showLine(box, where === 'before' ? box.top : box.bottom, where === 'first' ? 20 : 0);

    if (where !== 'in' || isOpen || target.hasAttribute('data-empty')) over = undefined;
    else if (over?.target !== target) over = { target, since: performance.now() };
    else if (performance.now() - over.since > OPENS_AFTER_MS) target.click();
  }

  function showLine({ left, width }, y, indent = 0) {
    line.hidden = false;
    line.style.cssText = `left: ${left + indent}px; top: ${y - 1}px; width: ${width - indent}px`;
  }

  function end() {
    clearTimeout(timer);
    row?.classList.remove('lifted', 'dragged');
    drop?.target?.classList.remove('drop-in');
    ghost?.remove();
    line.remove();
    row = ghost = drop = over = undefined;
    isLifted = isMoving = false;
  }

  function release(event) {
    if (!row) return;
    const was = { row, drop, isLifted, isMoving };
    end();
    if (!was.isLifted) return;
    event.preventDefault(); // so it doesn't count as a tap too
    justHeld = true;
    setTimeout(() => {
      justHeld = false;
    });
    if (!was.isMoving) held(was.row);
    else if (was.drop) dropped(was.row, was.drop.where, was.drop.target);
  }

  // Touches, and a mouse. Only one finger counts.
  list.addEventListener('touchstart', (event) => {
    if (event.touches.length > 1) end();
    else press(event, event.touches[0]);
  }, { passive: true });
  list.addEventListener('touchmove', (event) => move(event, event.touches[0]), { passive: false });
  list.addEventListener('touchend', release);
  list.addEventListener('touchcancel', end);
  list.addEventListener('mousedown', (event) => {
    if (event.button === 0) press(event, event);
  });
  addEventListener('mousemove', (event) => move(event, event));
  addEventListener('mouseup', release);
  list.addEventListener('contextmenu', (event) => {
    if (event.target.closest('[data-row]')) event.preventDefault();
  });
  list.addEventListener('click', (event) => {
    if (!justHeld) return;
    event.preventDefault();
    event.stopPropagation();
  }, { capture: true });
  return { cancel: end };
}
