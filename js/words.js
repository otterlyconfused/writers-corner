// The font, size and thickness of some of the words on a page, in a drop-down in its Page Settings. What is chosen is for the
// words that were selected, or, when none were, for what is typed next. Bold, italics, underline and one size smaller or bigger
// are always at the top of the page, and work while typing. Select All is next to them.
import { dropDown, el } from './dom.js';
import { settingsFor, WORDS, wordStyle } from './settings.js';

// look: the look of those words now. selected: the words that are selected, if any. choose: called with what was picked.
// page: the record of the page. selectAll: selects all of its words. hold: called as something here is touched, before the phone lets go of the words.
export function wordsMenu({ look, selected, choose, page, hold, selectAll }) {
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
  const sample = el('p', { class: 'truncate' });
  const element = el('div', { class: 'words-menu' },
    sample,
    el('div', { class: 'fonts' }, ...fonts),
    el('div', {}, step('−', 'Smaller', -1), size, step('+', 'Bigger', 1)),
    el('div', {}, ...thicknesses));
  const quick = el('div', { class: 'quick', role: 'group', 'aria-label': 'Select All, Bold, Italics, Underline And Size' },
    el('button', { type: 'button', class: 'glass select-all', on: { click: selectAll } }, 'Select All'),
    ...switches.map(({ node }) => node), step('−', 'Smaller', -1), step('+', 'Bigger', 1));
  for (const node of [element, quick]) {
    node.addEventListener('pointerdown', hold);
    node.addEventListener('mousedown', (event) => event.preventDefault()); // so the words stay selected, and the keyboard open
  }
  const drop = dropDown('Next Words', element);
  const [name] = drop.nodes[0].childNodes;
  drop.nodes[0].addEventListener('click', () => { // starts at the font they have
    const on = fonts.find((font) => font.getAttribute('aria-pressed') === 'true');
    if (on?.offsetWidth) on.parentElement.scrollLeft += on.getBoundingClientRect().left - 24;
  });

  const now = () => ({ ...settingsFor(page()), ...Object.fromEntries(Object.entries(look()).filter(([, value]) => value !== undefined)) });

  function update() {
    const current = now();
    const words = selected().trim();
    name.data = words ? 'Selected Words' : 'Next Words';
    sample.hidden = !words;
    sample.textContent = words.slice(0, 80);
    sample.style.cssText = wordStyle(look(), page());
    size.textContent = current.size;
    for (const { node, isOn } of switches) node.setAttribute('aria-pressed', String(isOn(current)));
    fonts.forEach((font, i) => {
      font.setAttribute('aria-pressed', String(WORDS.fonts[i] === current.font));
      font.style.cssText = wordStyle({ font: WORDS.fonts[i] }, page());
    });
    thicknesses.forEach((thickness, i) => {
      thickness.setAttribute('aria-pressed', String(WORDS.thicknesses[i] === current.thickness));
      thickness.style.cssText = wordStyle({ thickness: WORDS.thicknesses[i] }, page());
    });
  }

  return { ...drop, quick, update };
}
