// The menu for the font, size and thickness of words, opened with Aa in the corner of a page. What is chosen is for the words
// that are selected, or for what is typed next. The keyboard stays open.
import { el } from './dom.js';
import { settingsFor, WORDS, wordStyle } from './settings.js';

// page: what scrolls. look: the look of the words now. choose: called with what was picked. place: whose settings the page has.
export function wordsMenu({ page, look, choose, place }) {
  const button = el('button', { type: 'button', class: 'glass words-open', 'aria-label': 'Font, Size And Thickness', 'aria-expanded': 'false', on: { click: () => open(element.hidden) } }, 'Aa');
  const pick = (key, name) => el('button', { type: 'button', class: 'glass', on: { click: () => choose({ [key]: name }) } }, name);
  const fonts = WORDS.fonts.map((name) => pick('font', name));
  const thicknesses = WORDS.thicknesses.map((name) => pick('thickness', name));
  const size = el('output', { 'aria-label': 'Size' });
  const step = (sign, label, by) => el('button', { type: 'button', class: 'glass step', 'aria-label': label, on: {
    click: () => choose({ size: Math.min(WORDS.most, Math.max(WORDS.least, now().size + by)) }),
  } }, sign);
  // Each turns on and off. Bold is the same as the Bold of the thicknesses.
  const switches = [
    ['B', 'Bold', { thickness: 'Bold' }, { thickness: undefined }, 'font-weight: 700'],
    ['I', 'Italics', { italic: true }, { italic: undefined }, 'font-style: italic'],
    ['U', 'Underline', { underline: true }, { underline: undefined }, 'text-decoration: underline'],
  ].map(([letter, label, on, off, style]) => {
    const [[key, value]] = Object.entries(on);
    const node = el('button', { type: 'button', class: 'glass step', 'aria-label': label, style, on: { click: () => choose(look()[key] === value ? off : on) } }, letter);
    return { node, isOn: (current) => current[key] === value };
  });
  const element = el('div', { class: 'words-menu', role: 'group', 'aria-label': 'Font, Size And Thickness', hidden: '' },
    el('div', { class: 'fonts' }, ...fonts),
    el('div', {}, step('−', 'Smaller', -1), size, step('+', 'Bigger', 1), el('span', { class: 'flex-1' }), ...switches.map(({ node }) => node)),
    el('div', {}, ...thicknesses));
  for (const node of [button, element]) node.addEventListener('mousedown', (event) => event.preventDefault()); // or the keyboard closes

  const now = () => ({ ...settingsFor(place()), ...look() });

  function update() {
    if (element.hidden) return;
    const current = now();
    size.textContent = current.size;
    for (const { node, isOn } of switches) node.setAttribute('aria-pressed', String(isOn(current)));
    fonts.forEach((font, i) => {
      font.setAttribute('aria-pressed', String(WORDS.fonts[i] === current.font));
      font.style.cssText = wordStyle({ font: WORDS.fonts[i] }, place());
    });
    thicknesses.forEach((thickness, i) => {
      thickness.setAttribute('aria-pressed', String(WORDS.thicknesses[i] === current.thickness));
      thickness.style.cssText = wordStyle({ thickness: WORDS.thicknesses[i] }, place());
    });
  }

  function open(isOpen) {
    element.hidden = !isOpen;
    button.setAttribute('aria-expanded', String(isOpen));
    if (!isOpen) return;
    update();
    fonts.find((font) => font.getAttribute('aria-pressed') === 'true')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    // What is being written, or is selected, is in sight over the menu.
    const selection = getSelection();
    if (!selection.rangeCount || !page.contains(selection.anchorNode)) return;
    const { top, bottom } = selection.getRangeAt(0).getBoundingClientRect();
    const over = bottom - element.getBoundingClientRect().top + 16;
    const under = top - page.getBoundingClientRect().top - 60;
    if (bottom && over > 0) page.scrollTop += over;
    else if (bottom && under < 0) page.scrollTop += under;
  }

  // A tap anywhere else closes it. Scrolling and selecting words don't.
  let pressed;
  document.addEventListener('pointerdown', (event) => {
    pressed = element.hidden || element.contains(event.target) || button.contains(event.target) ? undefined
      : { x: event.clientX, y: event.clientY, at: event.timeStamp };
  }, true);
  document.addEventListener('pointerup', (event) => {
    if (pressed && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) < 10 && event.timeStamp - pressed.at < 400) open(false);
    pressed = undefined;
  }, true);

  return { button, element, update, close: () => open(false) };
}
