// A text field whose words go around the photos on the page. Ordinary text fields can't do that, so this one is only used on
// pages that have photos, or words in more than one font. The phone's keyboard, microphone, autocorrect and undo work in it as in any other.
//
// How: invisible blocks float at the left and right of the words, stacked from the top, as wide as the photos reach in.
import { el } from './dom.js';

const BESIDE = 12; // space between a photo and the words next to it
const ABOVE = 4;
const NARROWEST = 76; // words don't squeeze into less than this. They go on under the photo.

// The strips of a field that is this wide: { height, left, right }, how much of each side is taken. Boxes are from its corner.
function strips(boxes, width) {
  const taken = boxes.map(({ x, y, w, h }) => ({ from: x - BESIDE, to: x + w + BESIDE, top: y - ABOVE, bottom: y + h + ABOVE }))
    .filter(({ from, to, bottom }) => bottom > 0 && to > 0 && from < width);
  const edges = [...new Set([0, ...taken.flatMap(({ top, bottom }) => [Math.max(0, top), bottom])])].sort((a, b) => a - b);
  return edges.slice(1).map((bottom, i) => {
    const top = edges[i];
    let best = { from: 0, to: 0 }; // the widest space that is left
    let at = 0;
    const here = taken.filter((box) => box.top < bottom && box.bottom > top).sort((a, b) => a.from - b.from);
    for (const { from, to } of [...here, { from: width, to: width }]) {
      if (from - at > best.to - best.from) best = { from: at, to: from };
      at = Math.max(at, to);
    }
    if (best.to - best.from < Math.min(NARROWEST, width)) best = { from: width, to: width }; // nothing fits beside it
    return { height: bottom - top, left: best.from, right: width - best.to };
  });
}

// Words with a look of their own are in a span that says so. BLANK is an invisible letter that holds a look the next words will
// have, until they are typed. It is never part of the words.
const BLANK = '\u200b';
const clean = (text) => text.replaceAll(BLANK, '');

// The letters after a number, as in 1st, 22nd and 5th, are raised. Only how they look changes, never the words.
const COUNTED = /(?<![\p{L}\p{N}.,])(?:\d*1[1-3](?=th)|\d*(?:(?<!1)1(?=st)|(?<!1)2(?=nd)|(?<!1)3(?=rd))|\d*[04-9](?=th))(st|nd|rd|th)(?![\p{L}\p{N}])/gu;
const raisedIn = (text) => [...text.matchAll(COUNTED)].map((match) => ({ from: match.index + match[0].length - 2, to: match.index + match[0].length }));
export const hasRaised = (text) => raisedIn(text).length > 0;
// Typed after a word, so the word is finished. While someone types or speaks a word, nothing touches it.
export const endsWord = ({ inputType, data, isComposing }) => !isComposing
  && (inputType === 'insertLineBreak' || inputType === 'insertParagraph' || (inputType === 'insertText' && /^[\s.,;:!?)\u201d"']$/.test(data ?? '')));

// Everything in the field, in order: { node, text, look }.
function piecesOf(field) {
  const pieces = [];
  const walk = (parent, look) => {
    for (const node of parent.childNodes) {
      if (node.nodeType === 3) pieces.push({ node, text: node.data, look });
      else if (node.nodeName === 'BR') pieces.push({ node, text: '\n', look });
      else {
        if (node.nodeName === 'DIV' && pieces.length && !pieces.at(-1).text.endsWith('\n')) pieces.push({ node, text: '\n', look });
        walk(node, node.dataset.look ? JSON.parse(node.dataset.look) : look);
      }
    }
  };
  walk(field, {});
  return pieces;
}

// Undefined takes something out of a look.
const changed = (look, change) => Object.fromEntries(Object.entries({ ...look, ...change }).filter(([, value]) => value !== undefined));

// Gives some of the words another look. styles: [{ from, to, look }], in order and never over each other.
export function restyle(styles, from, to, change) {
  const edges = [...new Set([from, to, ...styles.flatMap((style) => [style.from, style.to])])].sort((a, b) => a - b);
  return tidy(edges.slice(1).map((end, i) => {
    const start = edges[i];
    const look = styles.find((style) => style.from <= start && style.to >= end)?.look ?? {};
    return { from: start, to: end, look: start >= from && end <= to ? changed(look, change) : look };
  }));
}

function tidy(styles) {
  const result = [];
  for (const style of styles) {
    if (style.to <= style.from || !Object.keys(style.look).length) continue;
    const last = result.at(-1);
    if (last?.to === style.from && JSON.stringify(last.look) === JSON.stringify(style.look)) last.to = style.to;
    else result.push({ ...style });
  }
  return result;
}

// The styles of a part of the words, counted from where it starts.
export const partOf = (styles, start, end) => tidy(styles.map(({ from, to, look }) => (
  { from: Math.max(from, start) - start, to: Math.min(to, end) - start, look })));

// Used like a textarea: value, focus() and "input" work the same. styleOf: the CSS of a look.
export function flowingField(label, words, styles, styleOf) {
  const field = el('div', {
    contenteditable: 'plaintext-only', role: 'textbox', 'aria-multiline': 'true', 'aria-label': label,
    autocapitalize: 'sentences', autocorrect: 'on', spellcheck: 'true', class: 'flow-words',
  });
  const box = el('div', { class: 'flow' }, field);
  const showIfEmpty = () => field.toggleAttribute('data-empty', box.value === '');

  Object.defineProperty(box, 'value', {
    // An empty last line only shows with one more line break after it, which isn't part of the words.
    get: () => clean(piecesOf(field).map(({ text }) => text).join('')).replace(/\n$/, ''),
  });
  Object.defineProperty(box, 'placeholder', { set: (text) => field.setAttribute('data-placeholder', text) });
  box.focus = (options) => field.focus(options);
  field.addEventListener('input', showIfEmpty);

  // next: { at, look }, the look of what is typed next there.
  function draw(text, list, next) {
    const raised = raisedIn(text);
    const span = (part, look, isRaised) => {
      const inside = isRaised ? el('sup', {}, part) : document.createTextNode(part);
      return Object.keys(look).length || part === BLANK ? el('span', { 'data-look': JSON.stringify(look), style: styleOf(look) }, inside) : inside;
    };
    const edges = [...new Set([0, text.length, ...(next ? [next.at] : []), ...[...list, ...raised].flatMap(({ from, to }) => [from, to])])].sort((a, b) => a - b);
    const nodes = [];
    edges.forEach((start, i) => {
      if (next?.at === start) nodes.push(span(BLANK, next.look));
      const end = edges[i + 1];
      if (end > start) nodes.push(span(text.slice(start, end), list.find(({ from, to }) => from <= start && to >= end)?.look ?? {}, raised.some(({ from, to }) => from <= start && to >= end)));
    });
    if (text.endsWith('\n')) nodes.push(document.createTextNode('\n'));
    field.replaceChildren(...nodes);
    showIfEmpty();
    return next && nodes.find((node) => node.textContent === BLANK);
  }
  draw(words, styles);

  Object.defineProperty(box, 'styles', {
    get: () => {
      const end = box.value.length;
      let at = 0;
      return tidy(piecesOf(field).map(({ text, look }) => {
        const from = at;
        at += clean(text).length;
        return { from, to: Math.min(at, end), look };
      }));
    },
  });

  // Raises the letters after a number, if there are new ones, and lowers any that aren't after a number now.
  const raise = () => {
    const text = box.value;
    const shown = [...field.querySelectorAll('sup')].map((sup) => clean(sup.textContent)).join();
    if (shown === raisedIn(text).map(({ from, to }) => text.slice(from, to)).join()) return;
    const selected = field === document.activeElement && box.selected();
    draw(text, box.styles);
    if (selected) box.select(selected.from, selected.to);
  };
  field.addEventListener('input', (event) => {
    if (endsWord(event)) setTimeout(raise);
  });
  field.addEventListener('blur', () => setTimeout(raise)); // what was spoken, once it is finished

  // What is selected, counted in letters: { from, to }. Undefined when it isn't in this field.
  box.selected = () => {
    const selection = getSelection();
    if (!selection.rangeCount || !field.contains(selection.anchorNode) || !field.contains(selection.focusNode)) return undefined;
    const range = selection.getRangeAt(0);
    const before = (node, offset) => {
      const start = document.createRange();
      start.selectNodeContents(field);
      start.setEnd(node, offset);
      return Math.min(clean(piecesOf(start.cloneContents()).map(({ text }) => text).join('')).length, box.value.length);
    };
    return { from: before(range.startContainer, range.startOffset), to: before(range.endContainer, range.endOffset) };
  };
  box.select = (from, to = from) => {
    const find = (offset) => {
      let left = offset;
      const pieces = piecesOf(field);
      for (const { node, text } of pieces) {
        const { length } = clean(text); // BLANK isn't one of the letters that are counted
        const isPast = left === length && node.parentNode.nodeName === 'SUP' && node !== pieces.at(-1).node; // go on after it, not in it
        if (left <= length && node.nodeType === 3 && !isPast) {
          let at = 0;
          for (let seen = 0; at < text.length && (seen < left || text[at] === BLANK); at += 1) if (text[at] !== BLANK) seen += 1;
          return [node, at];
        }
        left -= length;
      }
      return [field, field.childNodes.length];
    };
    getSelection().setBaseAndExtent(...find(from), ...find(to));
  };
  // The look of some of the words, or of what would be typed after a place in them.
  box.lookAt = (from, to) => box.styles.find((style) => (from < to ? style.from <= from && style.to > from : style.from < from && style.to >= from))?.look ?? {};
  // The look of the words that are selected, or of what would be typed now.
  box.look = () => {
    const selection = getSelection();
    if (!selection.rangeCount || !field.contains(selection.anchorNode)) return {};
    const { from, to } = box.selected();
    if (from < to) return box.lookAt(from, to);
    const { anchorNode } = selection;
    const holder = (anchorNode.nodeType === 3 ? anchorNode.parentElement : anchorNode).closest('[data-look]');
    return holder && field.contains(holder) ? JSON.parse(holder.dataset.look) : {};
  };
  // Changes the look of some of the words, or, when none are given or selected, of what is typed next at the cursor.
  box.setLook = (change, { from, to } = box.selected()) => {
    const text = box.value;
    if (from < to) {
      draw(text, restyle(box.styles, from, to, change));
      if (field === document.activeElement) box.select(from, to);
    } else {
      const look = changed(box.look(), change);
      const blank = draw(text, box.styles, { at: from, look });
      getSelection().setPosition(blank.firstChild, 1);
    }
    field.dispatchEvent(new InputEvent('input', { bubbles: true }));
  };

  // photos: { x, y, w, h } on the page.
  box.goAround = (photos) => {
    const sides = strips(photos.map((photo) => ({ ...photo, x: photo.x - box.offsetLeft, y: photo.y - box.offsetTop })), box.clientWidth);
    const old = [...box.children].slice(0, -1);
    sides.forEach(({ height, left, right }, i) => {
      [['left', left], ['right', right]].forEach(([side, width], j) => {
        const strip = old[2 * i + j] ?? el('i', { 'aria-hidden': 'true' });
        strip.style.cssText = `float: ${side}; clear: ${side}; width: ${width}px; height: ${height}px`;
        if (!strip.parentNode) field.before(strip);
      });
    });
    old.slice(2 * sides.length).forEach((strip) => strip.remove());
    box.style.height = `${field.offsetHeight}px`; // only as tall as the words, not the photos beside them
  };
  // Where the words end, from the top of the page.
  box.wordsEnd = () => {
    const range = document.createRange();
    range.selectNodeContents(field);
    return box.offsetTop + Math.max(0, range.getBoundingClientRect().bottom - box.getBoundingClientRect().top);
  };
  return box;
}
