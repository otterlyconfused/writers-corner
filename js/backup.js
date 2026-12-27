// Backup, in Settings: saves everything into one file, and brings it back.
// The file: { app: 'writers-corner', version: 3, made, writings and folders: [records as in js/db.js], settings: as in js/settings.js,
//   photos: [{ id, type, data: the picture in base64 }] }
// Version 1 had no folders, and version 2 no photos.
import { add, folders, load, pictureIds, readPhoto, shownIn, writings } from './db.js';
import { dropDown, el } from './dom.js';
import { currentSettings, knownChoices, knownLook, restoreSettings } from './settings.js';
import { localTime } from './time.js';

const message = el('p', { role: 'status', class: 'mt-3' });
const count = (number, name) => (number ? [`${number} ${name}${number === 1 ? '' : 's'}`] : []);

const toBase64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});
const toBytes = (base64) => Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0)).buffer;

// Everything, as a file. It is put together in pieces, because photos make it large.
async function makeFile() {
  const made = localTime();
  const data = { app: 'writers-corner', version: 3, made, writings: [...writings.values()], folders: [...folders.values()], settings: currentSettings() };
  const pieces = [JSON.stringify(data).slice(0, -1), ',"photos":['];
  let isFirst = true;
  for (const id of shownIn(writings.values())) {
    const blob = await readPhoto(id);
    if (!blob) continue;
    pieces.push(new Blob([isFirst ? '' : ',', JSON.stringify({ id, type: blob.type, data: await toBase64(blob) })]));
    isFirst = false;
  }
  return new File([...pieces, ']}'], `writers-corner-backup-${made.slice(0, 10)}.json`, { type: 'application/json' });
}

async function backUp() {
  message.textContent = '';
  try {
    await load();
    await hand(await makeFile());
  } catch (error) {
    console.error(error);
    message.textContent = 'The backup could not be made. Try again.';
  }
}

async function hand(file) {
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] }); // on iPhone: Save to Files, AirDrop and so on
    } else {
      const link = el('a', { href: URL.createObjectURL(file), download: file.name });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    }
  } catch (error) {
    if (error.name === 'AbortError') return; // closed without choosing where to save it
    if (error.name !== 'NotAllowedError') throw error;
    // With many photos it takes a while, and iPhones only let a file be saved right after a tap.
    message.replaceChildren('The backup is ready. ', el('button', { type: 'button', class: 'glass', on: { click: () => {
      message.textContent = '';
      hand(file).catch((problem) => {
        console.error(problem);
        message.textContent = 'The backup could not be made. Try again.';
      });
    } } }, 'Save It'));
  }
}

// Only what belongs in a record, and only if all of it is there. words: 'text' for a page, 'name' for a folder.
function check(record, words) {
  const isGood = ['id', 'place', 'created', words].every((key) => typeof record?.[key] === 'string') && Number.isFinite(record.changed);
  if (!isGood) throw new Error('Not a page or folder');
  const { id, place, created, changed, text } = record;
  const folder = typeof record.folder === 'string' ? record.folder : null;
  const extra = Object.fromEntries(['order', 'deleted'].filter((key) => Number.isFinite(record[key])).map((key) => [key, record[key]]));
  if (words === 'name') return { id, place, folder, created, changed, name: record.name, ...extra };
  const spots = (Array.isArray(record.spots) ? record.spots : [])
    .filter((spot) => Number.isFinite(spot?.x) && Number.isFinite(spot.y) && typeof spot.text === 'string')
    .map((spot) => ({ x: spot.x, y: spot.y, text: spot.text }));
  const styles = (Array.isArray(record.styles) ? record.styles : [])
    .filter((style) => Number.isInteger(style?.from) && Number.isInteger(style.to) && style.from >= 0 && style.from < style.to && style.to <= text.length)
    .map(({ from, to, look }) => ({ from, to, look: knownLook(look ?? {}) }));
  const photos = (Array.isArray(record.photos) ? record.photos : [])
    .filter((photo) => typeof photo?.id === 'string' && ['x', 'y', 'w', 'h'].every((key) => Number.isFinite(photo[key])))
    .map(({ id: picture, x, y, w, h, look }) => ({ id: picture, x, y, w, h, look: ['normal', 'faded'].includes(look) ? look : 'glass' }));
  const look = knownChoices(record.look);
  return {
    id, place, folder, created, changed, title: typeof record.title === 'string' ? record.title : '', text, styles, photos,
    ...(spots.length ? { spots } : {}), ...(Object.keys(look).length ? { look } : {}), ...extra,
  };
}

// Nothing on the phone is replaced. If a page is different now, the one in the backup is added next to it.
async function restore(file) {
  message.textContent = '';
  let data;
  try {
    data = JSON.parse(await file.text());
    if (data.app !== 'writers-corner' || !Array.isArray(data.writings)) throw new Error('Not a backup');
    if (data.version > 3) throw new Error('Made by a newer version');
    data.writings = data.writings.map((record) => check(record, 'text'));
    data.folders = (data.folders ?? []).map((record) => check(record, 'name'));
    data.photos = (data.photos ?? []).map(({ id, type, data: picture }) => {
      if (typeof id !== 'string' || !/^image\/(jpeg|png|webp)$/.test(type)) throw new Error('Not a photo');
      return { id, type, bytes: toBytes(picture) };
    });
  } catch (error) {
    console.warn(error);
    message.textContent = 'That file isn’t a Writer’s Corner backup.';
    return;
  }
  try {
    await load();
    const missing = [];
    // In Recently Deleted here, but not when the backup was made: it comes back.
    const undelete = (records, current) => records.filter((record) => !record.deleted && current.get(record.id)?.deleted)
      .map(({ id }) => {
        const { deleted, ...kept } = current.get(id);
        return kept;
      });
    const back = [...undelete(data.folders, folders), ...undelete(data.writings, writings)];
    for (const record of data.writings) {
      const current = writings.get(record.id);
      const copy = { ...record, id: `${record.id}@${record.changed}` };
      if (!current) missing.push(record);
      else if (record.photos.some(({ id }) => !shownIn([current]).has(id)) || (record.text.trim() && record.text !== current.text) || (record.title.trim() && record.title !== (current.title ?? ''))) {
        if (!writings.has(copy.id)) missing.push(copy);
      }
    }
    const missingFolders = data.folders.filter(({ id }) => !folders.has(id));
    // Pictures that aren't here, for the pages that come back and for any page that lost one.
    const here = await pictureIds();
    const shown = shownIn([...writings.values(), ...missing]);
    const pictures = data.photos.filter(({ id }) => shown.has(id) && !here.has(id));
    await add([...missingFolders, ...missing, ...back], pictures);
    const restoredAll = [...missingFolders, ...missing, ...back].filter((record) => !record.deleted);
    const restoredPages = restoredAll.filter((record) => 'text' in record).length;
    restoreSettings(data.settings);
    const restored = [...count(restoredPages, 'page'), ...count(restoredAll.length - restoredPages, 'folder')];
    if (!restored.length) restored.push(...count(pictures.length, 'photo'));
    message.textContent = restored.length ? `Restored ${restored.join(' and ')}.` : 'Everything in that backup is already here.';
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
