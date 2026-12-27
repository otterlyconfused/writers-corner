// The movements: soft and smooth, but easy to see. All of them are left out when the phone is set to Reduce Motion.
const less = matchMedia('(prefers-reduced-motion: reduce)');
const PAGE_MS = 380;
const LEAVE_MS = 200;
const RISE_MS = 360;
const STEP_MS = 20; // between one row and the next
const MOST_ROWS = 14; // about a screenful
const DROP_MS = 280;
const EASE = 'cubic-bezier(.22, .8, .24, 1)';
const ROWS = '.title, .glass, .folder, .menu-item, .drop-down, .switch, .tile, [data-row], h1';

// Goes from one page to another. change: shows the new page, at once, and returns it. side: where the new one comes from,
// 1 for the right (going forward) or -1 for the left (going back). The old page slides out the other way as it fades. That
// is only a picture of it, so nothing waits. (View transitions would do this too, but they can crash WebKit.)
export function travel(old, side, change) {
  if (less.matches) {
    change();
    return;
  }
  const picture = pictureOf(old);
  const page = change();
  document.body.append(picture);
  picture.scrollTop = picture.dataset.top;
  picture.animate([{ opacity: 1, translate: '0' }, { opacity: 0, translate: `${side * -35}px` }], { duration: LEAVE_MS, easing: 'ease-in', fill: 'forwards' });
  setTimeout(() => picture.remove(), LEAVE_MS);
  page.animate([{ opacity: 0, translate: `${side * 48}px` }, { opacity: 1, translate: '0' }], { duration: PAGE_MS, easing: EASE });
  rise(page);
}

function pictureOf(page) {
  const picture = document.createElement('div');
  picture.className = `${page.className} leaving`;
  picture.inert = true;
  picture.dataset.top = page.scrollTop;
  picture.append(...page.cloneNode(true).childNodes);
  for (const node of picture.querySelectorAll('[id]')) node.removeAttribute('id');
  const typed = page.querySelectorAll('input, textarea'); // a copy doesn't have what was typed
  picture.querySelectorAll('input, textarea').forEach((field, i) => {
    if (field.type !== 'file') field.value = typed[i].value;
  });
  return picture;
}

// What is on a page floats up into place, one row after the other.
export function rise(page) {
  if (less.matches) return;
  const seen = [...page.querySelectorAll(ROWS)].filter((row) => !row.parentElement.closest(ROWS) && row.getClientRects().length
    && row.getBoundingClientRect().top < innerHeight);
  seen.slice(0, MOST_ROWS).forEach((row, i) => {
    row.animate([{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }], { duration: RISE_MS, delay: i * STEP_MS, easing: EASE, fill: 'backwards' });
  });
}

// Drops something down, or folds it up. Without isSmooth it happens at once.
const moving = new WeakMap();
export function reveal(content, isOpen, isSmooth = true) {
  moving.get(content)?.();
  moving.delete(content);
  const wasHidden = content.hidden;
  content.hidden = !isOpen;
  if (!isSmooth || less.matches || wasHidden !== isOpen || !content.parentElement?.checkVisibility()) return;
  content.hidden = false;
  const { height, paddingTop, paddingBottom } = getComputedStyle(content);
  const clipPath = 'inset(0 -24px)'; // only what is below is cut off, not the edges of the glass
  const shut = { height: 0, paddingTop: 0, paddingBottom: 0, opacity: 0, clipPath };
  const open = { height, paddingTop, paddingBottom, opacity: 1, clipPath };
  const animation = content.animate(isOpen ? [shut, open] : [open, shut], { duration: DROP_MS, easing: EASE, fill: 'forwards' });
  const timer = setTimeout(() => {
    moving.delete(content);
    content.hidden = !isOpen;
    animation.cancel();
  }, DROP_MS);
  moving.set(content, () => {
    clearTimeout(timer);
    animation.cancel();
  });
}
