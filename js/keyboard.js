// A tap away from the words closes the keyboard, so the check mark over it is never needed. Everything is saved as it is typed,
// names are saved as they are left, and leaving the password opens the app. That tap does nothing else, except on a button.
const TAP_MS = 500;
const STILL = 10; // a finger is never perfectly still
const FIELDS = 'textarea, [contenteditable], input:not([type="range"], [type="file"], [type="color"])';
const BUTTONS = 'button, a, input, .photo';
const ROWS = '[data-row], [data-swipe], .folder'; // not buttons here, or closing the keyboard would open a page
const STAYS = '.words-menu, .quick, .photo-choices'; // these are for the words or photo that is being worked on

let typing; // the field with the keyboard, when something is touched
let start;
let isClosing = false;

const isAway = (target) => typing && !typing.contains(target) && !target.closest(FIELDS);
const isButton = (target) => target.closest(BUTTONS) && !target.closest(ROWS);

function press({ target, timeStamp }, { clientX: x, clientY: y }) {
  const active = document.activeElement;
  typing = active?.matches(FIELDS) ? active : undefined;
  start = { target, x, y, at: timeStamp };
  isClosing = false;
}

document.addEventListener('touchstart', (event) => {
  if (event.touches.length > 1) typing = undefined;
  else press(event, event.touches[0]);
}, { capture: true, passive: true });

document.addEventListener('touchend', (event) => {
  if (!typing || !isAway(event.target) || (isButton(event.target) && !event.target.closest('.photo'))) return;
  const { clientX: x, clientY: y } = event.changedTouches[0];
  if (Math.hypot(x - start.x, y - start.y) > STILL || event.timeStamp - start.at > TAP_MS) return; // a scroll, or holding
  event.preventDefault(); // or the same tap would start writing again
  typing.blur();
}, { capture: true, passive: false });

// A mouse takes the cursor away by itself, but its click would still do something.
document.addEventListener('mousedown', (event) => {
  press(event, event);
  isClosing = Boolean(isAway(event.target)) && !isButton(event.target);
}, { capture: true });
document.addEventListener('click', (event) => {
  if (!isClosing) return;
  isClosing = false;
  event.preventDefault();
  event.stopPropagation();
  typing?.blur();
}, { capture: true });

// A button does what it does first.
document.addEventListener('click', ({ target }) => {
  if (typing && document.activeElement === typing && isAway(target) && !target.closest(STAYS)) typing.blur();
  typing = undefined;
});
