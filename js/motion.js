// The small, quiet movements. All of them are left out when the phone is set to Reduce Motion.
const less = matchMedia('(prefers-reduced-motion: reduce)');
const DROP_MS = 240;
const EASE = 'cubic-bezier(.25, .7, .25, 1)';

// A page fades in, sliding a little from one side: the right (20) going forward, the left (-20) going back. The page before
// it is simply gone. (View transitions would fade that too, but they can crash WebKit.)
export function arrive(element, from = 0) {
  if (!less.matches) element.animate([{ opacity: 0, translate: `${from}px` }, { opacity: 1, translate: '0' }], { duration: 260, easing: EASE });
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
