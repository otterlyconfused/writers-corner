import { reveal } from './motion.js';

// Makes an element: el('button', { class: '…', on: { click } }, 'Text').
export function el(tag, { on = {}, ...attributes } = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  for (const [type, listener] of Object.entries(on)) node.addEventListener(type, listener);
  node.append(...children);
  return node;
}

// The little arrow next to anything that drops down. It flips when its button is open (see drop-down in css/tailwind.css).
export function arrow() {
  const template = document.createElement('template');
  template.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4l4 4 4-4"/></svg>';
  return template.content.firstChild;
}

// A name with an arrow that opens and closes what is under it. Any number can be open.
let made = 0;
export function dropDown(name, content) {
  content.id = `drop-down-${made += 1}`;
  content.hidden = true;
  const button = el('button', { type: 'button', class: 'drop-down', 'aria-expanded': 'false', 'aria-controls': content.id }, name, arrow());
  const open = (isOpen, isSmooth = false) => {
    reveal(content, isOpen, isSmooth);
    button.setAttribute('aria-expanded', String(isOpen));
  };
  button.addEventListener('click', () => open(button.getAttribute('aria-expanded') === 'false', true));
  return { open, nodes: [button, content] };
}
