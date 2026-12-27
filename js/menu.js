// The drop-down menu under the title on the home page.
import { arrow } from './dom.js';

const button = document.getElementById('menu-button');
const menu = document.getElementById('menu');
button.append(arrow());

export function openMenu(isOpen) {
  menu.hidden = !isOpen;
  button.setAttribute('aria-expanded', String(isOpen));
}

button.addEventListener('click', () => openMenu(menu.hidden));
