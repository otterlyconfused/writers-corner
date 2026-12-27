// The drop-down menu on the home page.
const button = document.getElementById('menu-button');
const menu = document.getElementById('menu');

function setOpen(open) {
  menu.toggleAttribute('data-open', open);
  button.setAttribute('aria-expanded', String(open));
}

button.addEventListener('click', () => setOpen(!menu.hasAttribute('data-open')));

// A tap on an item or anywhere else closes it. pointerdown, because iPhones don't send clicks from empty space.
document.addEventListener('pointerdown', (event) => {
  if (!button.contains(event.target) && !menu.contains(event.target)) setOpen(false);
});
menu.addEventListener('click', () => setOpen(false));
