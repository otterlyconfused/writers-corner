// Password Protect: the lock screen, the password pop-up, and the toggle in Settings.
//
// localStorage "lock", only there while the lock is on:
//   salt, hash  the password, scrambled so it can't be read back
//   hint        shown after three wrong passwords
//   email, code where the recovery code is sent, and the code. The app sends nothing: it opens Gmail with the email written.
//   face        the id of the passkey that Face ID unlocks. Missing if Face ID couldn't be set up.
// It is a lock on the door: the writing itself is not scrambled. It is left out of backups on purpose, so a forgotten
// password can never lock a restored copy.
import { el } from './dom.js';
import { reveal } from './motion.js';
import { wear } from './settings.js';

const FACE_TRIES = 2;
const HINT_AFTER = 3;
const AWAY_MS = 120000; // how long sending the code may take before the app locks

const root = document.documentElement;
const bytes = (length) => crypto.getRandomValues(new Uint8Array(length));
const toText = (data) => btoa(String.fromCharCode(...new Uint8Array(data)));
const fromText = (text) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

function read() {
  try {
    const lock = JSON.parse(localStorage.getItem('lock'));
    return lock?.salt && lock.hash ? lock : null;
  } catch {
    return null;
  }
}
const keep = (lock) => localStorage.setItem('lock', JSON.stringify(lock));

async function scramble(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize()), 'PBKDF2', false, ['deriveBits']);
  return toText(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromText(salt), iterations: 310000 }, key, 256));
}

// No letters or numbers that look alike.
function makeCode() {
  const LETTERS = 'ABCDEFGHJKMNPQRTUVWXYZ2346789';
  const code = Array.from(crypto.getRandomValues(new Uint32Array(8)), (number) => LETTERS[number % LETTERS.length]).join('');
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}
const plain = (code) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');

// Face ID is only open to web apps through a passkey, which iPhones unlock with it. The same user id every time, so a new
// passkey takes the place of the old one.
async function setUpFace() {
  const passkey = await navigator.credentials.create({
    publicKey: {
      rp: { name: 'Writer’s Corner' },
      user: { id: new TextEncoder().encode('writers-corner'), name: 'Writer’s Corner', displayName: 'Writer’s Corner' },
      challenge: bytes(32),
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
    },
  });
  return toText(passkey.rawId);
}

async function checkFace(face) {
  const USER_VERIFIED = 4;
  const answer = await navigator.credentials.get({
    publicKey: { challenge: bytes(32), userVerification: 'required', allowCredentials: [{ type: 'public-key', id: fromText(face), transports: ['internal'] }] },
  });
  return Boolean(new Uint8Array(answer.response.authenticatorData)[32] & USER_VERIFIED);
}

// What went wrong with Face ID, for Settings. In brackets is what the iPhone itself said.
let faceTrouble = '';
function troubleWith(what, error) {
  console.warn(what, error);
  faceTrouble = `${what} Check that iCloud Keychain, and AutoFill for passwords and passkeys, are on in the iPhone’s own settings. Then set it up again. (${error.name}: ${error.message})`;
}

const glass = (name, click) => el('button', { type: click ? 'button' : 'submit', class: 'glass', ...(click ? { on: { click } } : {}) }, name);
const link = (name, click) => el('button', { type: 'button', class: 'link', on: { click } }, name);
const row = (...buttons) => el('div', { class: 'mt-2 flex flex-wrap items-center gap-x-4 gap-y-2' }, ...buttons);
const note = () => el('p', { class: 'py-1 text-muted empty:hidden', role: 'status' });
function word(name, attributes = {}) {
  return el('input', { class: 'word', type: 'password', placeholder: name, 'aria-label': name, autocapitalize: 'none', ...attributes });
}
function form(submit, ...inside) {
  let isBusy = false;
  return el('form', {
    novalidate: '',
    on: {
      submit: async (event) => {
        event.preventDefault();
        if (isBusy) return;
        isBusy = true;
        try {
          await submit();
        } finally {
          isBusy = false;
        }
      },
    },
  }, ...inside);
}

// A pop-up. Only its own buttons close it.
const popUp = el('dialog', { class: 'pop-up', on: { cancel: (event) => event.preventDefault() } });
function pop(...inside) {
  popUp.replaceChildren(...inside);
  if (!popUp.open) popUp.showModal();
  popUp.querySelector('input')?.focus();
}

// Makes a password: in Settings, with an email, and after a recovery code, without.
function passwordForm(done, inSettings) {
  const lock = read();
  const first = word('New Password', { autocomplete: 'new-password' });
  const hint = word('Hint', { type: 'text', autocomplete: 'off', autocapitalize: 'sentences' });
  const email = word('Your Gmail', { type: 'email', autocomplete: 'email' });
  const message = note();
  return form(async () => {
    message.textContent = '';
    const address = email.value.trim() || lock?.email || ''; // left empty, it stays the same
    if (!first.value) message.textContent = 'Type a password first.';
    else if (hint.value.toLowerCase().includes(first.value.toLowerCase())) message.textContent = 'The hint gives the password away.';
    else if (inSettings && !/^\S+@\S+\.\S+$/.test(address)) message.textContent = 'Type your Gmail address first.';
    if (message.textContent) return;
    try {
      let face = lock?.face;
      // First, because the iPhone only allows it right after a tap. Without it, Unlock asks for the password.
      if (inSettings && !face) {
        faceTrouble = '';
        face = await setUpFace().catch((error) => troubleWith('Face ID wasn’t set up.', error));
      }
      const salt = toText(bytes(16));
      keep({ salt, hash: await scramble(first.value, salt), hint: hint.value.trim(), email: address, code: lock?.code ?? makeCode(), face });
    } catch (error) {
      console.error(error);
      message.textContent = 'The password could not be saved. Try again.';
      return;
    }
    done();
  }, first, hint, ...(inSettings ? [email] : []), message, row(glass('Save')));
}

// The recovery code, ready to send. Opening Gmail leaves the app, so it doesn't lock right away then.
let sentAt = 0;
function sendCode() {
  const { email, code } = read();
  const subject = encodeURIComponent('Writer’s Corner recovery code');
  const body = encodeURIComponent(`${code}\n\nIf you forget your password, tap Forgot Password in Writer’s Corner and type this code.`);
  const leaveFor = (address) => () => {
    sentAt = Date.now();
    location.href = address;
  };
  pop(
    el('p', {}, 'Your recovery code'),
    el('p', { class: 'my-2 text-[1.3em] tracking-wider select-text' }, code),
    el('p', { class: 'text-muted' }, 'Send it to yourself, in case you forget your password.'),
    row(
      glass('Open Gmail', leaveFor(`googlegmail:///co?to=${encodeURIComponent(email)}&subject=${subject}&body=${body}`)),
      glass('Done', () => popUp.close()),
      link('Use Mail', leaveFor(`mailto:${encodeURIComponent(email)}?subject=${subject}&body=${body}`)),
    ),
  );
}

// The lock screen. Everything else is hidden while it is up (.locked in css/tailwind.css), and is just as it was after.
let isLocked = false;
let faceFails = 0;
let wrong = 0;
let opened = () => {};

const gate = el('dialog', { class: 'gate', 'aria-label': 'Locked', on: { cancel: (event) => event.preventDefault() } },
  el('div', { class: 'top-strip', 'aria-hidden': 'true' }),
  el('h1', { class: 'title', role: 'img', 'aria-label': 'Writer’s Corner' }),
  el('button', { type: 'button', class: 'glass', on: { click: unlock } }, 'Unlock'));

function lockNow() {
  if (isLocked || !read()) return;
  isLocked = true;
  faceFails = wrong = 0;
  document.activeElement?.blur();
  popUp.close();
  root.classList.add('locked');
  wear('app');
  gate.showModal();
}

function open() {
  isLocked = false;
  popUp.close();
  gate.close();
  root.classList.remove('locked');
  opened();
}

// Face ID first. After it fails twice in a row, the password.
let isAsking = false;
async function unlock() {
  const { face } = read() ?? {};
  if (!face || !window.PublicKeyCredential) {
    askPassword();
    return;
  }
  if (isAsking) return;
  isAsking = true;
  const isRight = await checkFace(face).catch((error) => troubleWith('Face ID didn’t work.', error));
  isAsking = false;
  if (isRight) {
    faceTrouble = '';
    open();
    return;
  }
  faceFails += 1;
  if (faceFails >= FACE_TRIES) askPassword();
}

function askPassword() {
  const field = word('Password', { autocomplete: 'current-password' });
  const message = note();
  const hint = note();
  const showHint = () => {
    const { hint: words } = read();
    if (wrong >= HINT_AFTER && words) hint.textContent = `Hint: ${words}`;
  };
  showHint();
  pop(form(async () => {
    if (!field.value) return;
    const { salt, hash } = read();
    if (await scramble(field.value, salt) === hash) {
      open();
      return;
    }
    wrong += 1;
    field.value = '';
    message.textContent = 'That isn’t the password.';
    showHint();
  }, field, message, hint, row(glass('Open'), link('Forgot Password', askCode))));
}

function askCode() {
  const field = word('Recovery Code', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', autocorrect: 'off', spellcheck: 'false' });
  const message = note();
  pop(form(() => {
    if (plain(field.value) === plain(read().code)) pop(passwordForm(open, false));
    else message.textContent = 'That isn’t the code.';
  }, el('p', {}, 'Type the recovery code from your Gmail.'), field, message, row(glass('Next'), glass('Back', askPassword))));
}

// The toggle in Settings, in the shape settingsList takes.
let isMaking = false;
const inside = el('div', { class: 'pb-5 pl-6' });
const toggle = el('button', {
  type: 'button', role: 'switch', class: 'switch',
  on: {
    click: () => {
      isMaking = !(read() || isMaking);
      if (!isMaking) localStorage.removeItem('lock');
      draw();
    },
  },
}, 'Password Protect', el('span', {}));

function draw(isSmooth = true) {
  const isOn = Boolean(read());
  toggle.setAttribute('aria-checked', String(isOn || isMaking));
  if (isMaking) {
    inside.replaceChildren(passwordForm(() => {
      isMaking = false;
      draw();
      sendCode();
    }, true));
  } else if (isOn) {
    const message = note();
    message.textContent = faceTrouble;
    inside.replaceChildren(row(
      glass('Change Password', () => {
        isMaking = true;
        draw();
      }),
      glass('Set Up Face ID', async () => {
        message.textContent = faceTrouble = '';
        try {
          const face = await setUpFace(); // first, because the iPhone only allows it right after a tap
          if (!read()) return; // turned off meanwhile
          keep({ ...read(), face });
          message.textContent = 'Face ID is ready.';
        } catch (error) {
          troubleWith('Face ID wasn’t set up.', error);
          message.textContent = faceTrouble;
        }
      }),
    ), message);
  }
  reveal(inside, isOn || isMaking, isSmooth);
}

export const protect = {
  nodes: [toggle, inside],
  open: () => {
    isMaking = false;
    draw(false);
  },
};

// Locks when the app opens, and every time it is left. afterwards: called when it is unlocked.
export function startLock(afterwards) {
  opened = afterwards;
  document.body.append(gate, popUp);
  lockNow();
  if (!isLocked) root.classList.remove('locked');
  let leftAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      leftAt = Date.now();
      if (leftAt - sentAt > 5000) lockNow();
    } else if (sentAt && Date.now() - leftAt > AWAY_MS) {
      lockNow();
    }
  });
}
