// Backup, in Settings: saves everything into one file, and brings it back.
// The file: { app: 'writers-corner', version: 1, made, writings: [records as in js/db.js], settings: as in js/settings.js }
import { add, load, writings } from './db.js';
import { dropDown, el } from './dom.js';
import { currentSettings, restoreSettings } from './settings.js';
import { localTime } from './time.js';

const message = el('p', { role: 'status', class: 'mt-3' });
const count = (number) => `${number} ${number === 1 ? 'page' : 'pages'}`;

async function backUp() {
  message.textContent = '';
  try {
    await load();
    const made = localTime();
    const data = { app: 'writers-corner', version: 1, made, writings: [...writings.values()], settings: currentSettings() };
    const file = new File([JSON.stringify(data)], `writers-corner-backup-${made.slice(0, 10)}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] }); // on iPhone: Save to Files, AirDrop and so on
    } else {
      const link = el('a', { href: URL.createObjectURL(file), download: file.name });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    }
  } catch (error) {
    if (error.name === 'AbortError') return; // closed without choosing where to save it
    console.error(error);
    message.textContent = 'The backup could not be made. Try again.';
  }
}

function check(record) {
  const isGood = ['id', 'place', 'created', 'text'].every((key) => typeof record?.[key] === 'string') && Number.isFinite(record.changed);
  if (!isGood) throw new Error('Not a piece of writing');
  const { id, place, created, changed, text } = record;
  const spots = (Array.isArray(record.spots) ? record.spots : [])
    .filter((spot) => Number.isFinite(spot?.x) && Number.isFinite(spot.y) && typeof spot.text === 'string')
    .map((spot) => ({ x: spot.x, y: spot.y, text: spot.text }));
  return { id, place, created, changed, mode: record.mode === 'anywhere' ? 'anywhere' : 'paragraphs', text, spots };
}

// Nothing on the phone is replaced. If a page is different now, the one in the backup is added next to it.
async function restore(file) {
  message.textContent = '';
  let data;
  try {
    data = JSON.parse(await file.text());
    if (data.app !== 'writers-corner' || !Array.isArray(data.writings)) throw new Error('Not a backup');
    if (data.version > 1) throw new Error('Made by a newer version');
    data.writings = data.writings.map(check);
  } catch (error) {
    console.warn(error);
    message.textContent = 'That file isn’t a Writer’s Corner backup.';
    return;
  }
  try {
    await load();
    const missing = [];
    for (const record of data.writings) {
      const current = writings.get(record.id);
      const copy = { ...record, id: `${record.id}@${record.changed}` };
      if (!current) missing.push(record);
      else if (record.text.trim() && current.text !== record.text && !writings.has(copy.id)) missing.push(copy);
    }
    await add(missing);
    restoreSettings(data.settings);
    message.textContent = missing.length ? `Restored ${count(missing.length)}.` : 'Everything in that backup is already here.';
  } catch (error) {
    console.error(error);
    message.textContent = 'The backup could not be restored. Nothing was changed.';
  }
}

const picker = el('input', {
  type: 'file', accept: '.json,application/json', hidden: '',
  on: {
    change: async () => {
      const [file] = picker.files;
      if (file) await restore(file);
      picker.value = '';
    },
  },
});

export const backup = dropDown('Backup', el('div', { class: 'pt-2 pb-6.5' },
  el('div', { class: 'flex flex-wrap gap-x-2 gap-y-3.5' },
    el('button', { type: 'button', class: 'glass', on: { click: backUp } }, 'Save A Backup'),
    el('button', { type: 'button', class: 'glass', on: { click: () => picker.click() } }, 'Restore A Backup')),
  message, picker));
