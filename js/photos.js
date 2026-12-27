// Photos on a page. Each can be dragged anywhere on the page and made any size. A tap brings up how it looks, and Delete.
// Where they are is kept with the page (photos in js/db.js). The pictures themselves are saved on their own.
import { readPhoto, savePhoto } from './db.js';
import { el } from './dom.js';

const LONGEST = 1600; // pixels. Sharp on the phone, and small enough to keep many.
const SMALLEST = 64;
const EDGE = 8; // the least space at the sides of the page
const START = 168; // how wide a new photo is
const GAP = 12; // between words and the photo under them
const LOOKS = { glass: 'Glass', normal: 'Normal', faded: 'Vintage' }; // with a glassy finish, on its own, or like an old print with a torn edge (it was called Faded, and is still saved so)
const ROUND = 0.27; // the corners of the glass, like an app icon: this much of the shorter side
const ROUNDEST = 56;
const TEAR_STEP = 3; // pixels between the points of a torn edge
const TEAR_WAVE = 17;
const MOVES = 5; // less than this is a tap

// A smaller copy of a picture. The original stays in the phone's photos.
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, LONGEST / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = el('canvas', { width: Math.round(image.naturalWidth * scale), height: Math.round(image.naturalHeight * scale) });
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#fff'; // behind see-through pictures
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/jpeg', 0.85); });
    if (!blob) throw new Error('No picture came out');
    return { blob, shape: canvas.height / canvas.width };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// The edge of a Vintage photo: a little uneven all the way around, like torn paper. It is always the same for the same picture,
// also while its size changes.
function tornEdge(id, width, height) {
  let seed = 7;
  for (const letter of id) seed = (seed * 31 + letter.charCodeAt(0)) % 9973;
  const uneven = (side, i) => { // from 0 to 1
    const x = Math.sin(seed + side * 71.3 + i * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };
  // How far in it is torn, in pixels: slow waves, with small fibers on them.
  const depth = (side, at) => {
    const i = at / TEAR_WAVE;
    const from = Math.floor(i);
    const part = (1 - Math.cos((i - from) * Math.PI)) / 2;
    const wave = uneven(side, from) * (1 - part) + uneven(side, from + 1) * part;
    return (0.4 + wave * 2.8 + uneven(side + 4, Math.round(at / TEAR_STEP)) * 1.3).toFixed(1);
  };
  const along = (length) => Array.from({ length: Math.floor((length - 6) / TEAR_STEP) }, (_, i) => 4 + i * TEAR_STEP);
  const points = [
    ...along(width).map((at) => `${at}px ${depth(0, at)}px`),
    ...along(height).map((at) => `calc(100% - ${depth(1, at)}px) ${at}px`),
    ...along(width).reverse().map((at) => `${at}px calc(100% - ${depth(2, at)}px)`),
    ...along(height).reverse().map((at) => `${depth(3, at)}px ${at}px`),
  ];
  return `polygon(${points.join(', ')})`;
}

// space: what the photos are on. page: what scrolls. moving: called all the time while a photo moves.
// changed: called with where every photo is, after any change.
export function photoLayer(space, page, { moving, changed }) {
  let photos = []; // { id, x, y, w, h, look, node }
  let urls = [];
  let removed; // the Undo button that shows for a few seconds

  const place = ({ id, node, x, y, w, h }) => {
    node.style.cssText = `left: ${x}px; top: ${y}px; width: ${w}px; height: ${h}px; --round: ${Math.round(Math.min(ROUNDEST, Math.min(w, h) * ROUND))}px; --torn: ${tornEdge(id, w, h)}`;
  };
  const report = () => changed(photos.map(({ node, ...photo }) => photo));
  // The choices for the photo that was tapped, just under it, or over it when there is no room.
  let picked;
  const lookButtons = Object.entries(LOOKS).map(([look, name]) => el('button', { type: 'button', class: 'glass', on: { click: () => setLook(look) } }, name));
  const choices = el('div', { class: 'photo-choices' }, ...lookButtons, el('button', { type: 'button', class: 'glass', on: { click: () => remove(picked) } }, 'Delete'));
  choices.addEventListener('pointerdown', (event) => event.stopPropagation());

  function pick(photo) {
    picked = photo;
    for (const { node } of photos) node.toggleAttribute('data-picked', node === photo?.node);
    if (!photo) {
      choices.remove();
      return;
    }
    Object.keys(LOOKS).forEach((look, i) => lookButtons[i].setAttribute('aria-pressed', String(look === photo.look)));
    space.append(choices);
    const under = photo.y + photo.h + 18;
    const screenEnd = page.getBoundingClientRect().bottom - space.getBoundingClientRect().top;
    const over = photo.y - choices.offsetHeight - 10;
    choices.style.top = `${under + choices.offsetHeight > screenEnd && over > 0 ? over : under}px`;
    choices.style.left = `${between(EDGE, photo.x, space.clientWidth - EDGE - choices.offsetWidth)}px`;
  }

  function setLook(look) {
    picked.look = look;
    picked.node.dataset.look = look;
    pick(picked);
    report();
  }

  const lowest = () => Math.max(0, ...photos.map(({ y, h }) => y + h));
  const between = (least, value, most) => Math.round(Math.max(least, Math.min(value, most)));

  // Follows the finger. Near the top or bottom of the screen, the page scrolls along.
  function follow(event, photo, move) {
    event.preventDefault();
    event.stopPropagation();
    const { node } = photo;
    const start = { x: event.clientX, y: event.clientY, scroll: page.scrollTop, photo: { ...photo } };
    let last = event;
    let isMoving = false;
    let frame;
    node.setPointerCapture(event.pointerId);
    const step = () => {
      const { top, bottom } = page.getBoundingClientRect();
      const speed = last.clientY < top + 70 ? -7 : last.clientY > bottom - 50 ? 7 : 0;
      if (speed) page.scrollTop += speed;
      move(start.photo, last.clientX - start.x, last.clientY - start.y + page.scrollTop - start.scroll);
      place(photo);
      moving();
      frame = requestAnimationFrame(step);
    };
    const moved = (now) => {
      last = now;
      if (isMoving || Math.hypot(now.clientX - start.x, now.clientY - start.y) < MOVES) return;
      isMoving = true;
      pick(photo);
      choices.remove(); // back when the finger lets go
      node.setAttribute('data-moving', '');
      step();
    };
    const end = () => {
      cancelAnimationFrame(frame);
      node.removeAttribute('data-moving');
      for (const [type, listener] of listeners) node.removeEventListener(type, listener);
      if (isMoving) {
        pick(photo);
        report();
      } else pick(node.hasAttribute('data-picked') ? undefined : photo);
    };
    const listeners = [['pointermove', moved], ['pointerup', end], ['pointercancel', end]];
    for (const [type, listener] of listeners) node.addEventListener(type, listener);
  }

  const drag = (photo) => (from, x, y) => {
    photo.x = between(EDGE, from.x + x, space.clientWidth - EDGE - photo.w);
    photo.y = between(0, from.y + y, Infinity);
  };
  const resize = (photo) => (from, x, y) => {
    photo.w = between(SMALLEST, from.w + x, space.clientWidth - EDGE - photo.x);
    photo.h = between(SMALLEST, from.h + y, 1200);
  };

  function show(photo) {
    const image = el('img', { alt: 'Photo', draggable: 'false' });
    const corner = el('span', { class: 'photo-corner', 'aria-hidden': 'true' });
    photo.node = el('div', { class: 'photo', 'data-look': photo.look }, image, corner);
    photo.node.addEventListener('pointerdown', (event) => follow(event, photo, drag(photo)));
    corner.addEventListener('pointerdown', (event) => follow(event, photo, resize(photo)));
    place(photo);
    space.append(photo.node);
    const into = photos;
    readPhoto(photo.id).then((blob) => {
      if (into !== photos) return; // another page was opened
      if (!blob) throw new Error('The picture is missing');
      const url = URL.createObjectURL(blob);
      urls.push(url);
      image.src = url;
    }).catch((error) => console.error('Could not show a photo:', error));
  }

  function forget() {
    clearTimeout(removed?.timer);
    removed?.node.remove();
    removed = undefined;
  }

  function remove(photo) {
    forget();
    pick();
    photos.splice(photos.indexOf(photo), 1);
    photo.node.remove();
    const node = el('button', { type: 'button', class: 'glass', style: `position: absolute; left: ${photo.x}px; top: ${photo.y}px` }, 'Undo');
    node.addEventListener('click', () => {
      forget();
      photos.push(photo);
      space.append(photo.node);
      report();
    });
    space.append(node);
    removed = { node, timer: setTimeout(forget, 6000) };
    report();
  }

  document.addEventListener('pointerdown', () => pick()); // photos keep their own taps to themselves

  return {
    list: () => photos,
    lowest,
    // Puts the photos of a page on it.
    draw(list = []) {
      forget();
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls = [];
      pick();
      photos = list.map((photo) => ({ look: 'glass', ...photo }));
      photos.forEach(show);
    },
    // wordsEnd: where a new photo goes, just under the words. isOpen: whether its page is still open.
    async add(file, wordsEnd, isOpen) {
      const { blob, shape } = await shrink(file);
      const id = crypto.randomUUID();
      await savePhoto(id, blob);
      if (!isOpen()) return;
      const y = Math.max(wordsEnd() + GAP, photos.length ? lowest() + GAP : 0);
      const photo = { id, x: 24, y: Math.round(y), w: START, h: Math.round(START * Math.min(1.5, Math.max(0.6, shape))), look: 'glass' };
      photos.push(photo);
      show(photo);
      pick(photo);
      report();
      photo.node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    },
  };
}
