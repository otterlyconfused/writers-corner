// Everything that has been written. It exists only on this phone, so nothing here may ever lose words.
//
// IndexedDB "writers-corner", version 3. Version 1 had no folders, and its pages are at the top of their place. Version 2
// had no photos.
//
// Store "writings", one record for each page:
//   id       permanent and unique
//   place    the page it belongs to: journaling, rant-space, writing-projects or writing-notes
//   folder   the id of the folder it is in. Null or missing: at the top of its place.
//   created  local date and time with the offset, such as 2026-01-31T21:05:00-05:00, so travel never moves it to another day
//   changed  when it last changed, in milliseconds
//   title    what the writer called it. Empty or missing: it is called by its first words.
//   text     all the words, in order. This is always complete.
//   styles   [{ from, to, look: { font, size, thickness, italic, underline } }], words with a look of their own, counted in letters of the text.
//   photos   [{ id, x, y, w, h, look }], where its photos are, how big, and glass, normal or faded (Vintage). The pictures are in the store "photos".
//   look     the choices of its own Page Settings, in the shape of one place in js/settings.js. Missing: it follows its place.
// Older pages can also have mode and spots, from when paragraphs could be put anywhere. They aren't used. All words are in text.
//
// Store "photos", one record for each picture. It is only read when a page that shows it is opened. More than one page can
// show the same picture, such as after two notes were combined.
//   id, type and bytes
//   unused   since when no page shows it, in milliseconds. After 30 days it is deleted.
//
// Store "folders", one record for each folder: id, place, folder (the one it is inside), created and changed as above, and
//   name     what it is called
//
// Both can also have
//   order    where it is among the things around it, lowest first (js/place.js). Only once it was dragged somewhere.
//   deleted  when it was put in Recently Deleted, in milliseconds. What is inside a deleted folder has the same time.
//
// localStorage "drafts": records not yet saved when the app was left. They are saved the next time it opens.
// A change to this format needs a new version and a migration that keeps everything, and old backups must still restore.

export const writings = new Map(); // every page, by id
export const folders = new Map(); // every folder, by id

const STORES = { writings, folders };
const storeOf = (record) => ('text' in record ? 'writings' : 'folders');

const SAVE_AFTER_MS = 300;
const TRY_AGAIN_MS = 3000;
const UNUSED_MS = 30 * 24 * 60 * 60 * 1000;
let database;
let loading;
let timer;
let waiting = new Map(); // changed, but not saved yet
let isPersistent = false;

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('writers-corner', 3);
    request.onupgradeneeded = ({ oldVersion }) => {
      if (oldVersion < 1) request.result.createObjectStore('writings', { keyPath: 'id' });
      if (oldVersion < 2) request.result.createObjectStore('folders', { keyPath: 'id' });
      if (oldVersion < 3) request.result.createObjectStore('photos', { keyPath: 'id' });
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      database = request.result;
      const forget = () => {
        database = undefined; // opened again for the next save
      };
      database.onclose = forget;
      database.onversionchange = () => {
        database.close();
        forget();
      };
      resolve(database);
    };
  });
}

// pictures: { id, type, bytes }, saved together with the records or not at all.
async function put(records, pictures = []) {
  const db = database ?? await open();
  await new Promise((resolve, reject) => {
    const transaction = db.transaction([...Object.keys(STORES), 'photos'], 'readwrite', { durability: 'strict' });
    for (const record of records) transaction.objectStore(storeOf(record)).put(record);
    for (const picture of pictures) transaction.objectStore('photos').put(picture);
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error);
  });
}

// Pictures. They are saved at once, before their page says it has them.
export async function savePhoto(id, blob) {
  await put([], [{ id, type: blob.type, bytes: await blob.arrayBuffer() }]);
}

const asked = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

// The ids of every picture that is saved.
export async function pictureIds() {
  const db = database ?? await open();
  return new Set(await asked(db.transaction('photos').objectStore('photos').getAllKeys()));
}

// The ids of the pictures that some pages show, also those in Recently Deleted.
export const shownIn = (records) => new Set([...records].flatMap(({ photos = [] }) => photos.map(({ id }) => id)));

// Pictures that no page shows are kept for 30 days, in case something went wrong, and then deleted to make space.
async function tidyPictures() {
  const shown = shownIn(writings.values());
  const loose = [...await pictureIds()].filter((id) => !shown.has(id));
  if (!loose.length) return;
  const store = (database ?? await open()).transaction('photos', 'readwrite').objectStore('photos');
  for (const id of loose) {
    const request = store.get(id);
    request.onsuccess = () => {
      const picture = request.result;
      if (!picture.unused) store.put({ ...picture, unused: Date.now() });
      else if (Date.now() - picture.unused > UNUSED_MS) store.delete(id);
    };
  }
}

// Undefined if there is no such picture.
export async function readPhoto(id) {
  const db = database ?? await open();
  const picture = await asked(db.transaction('photos').objectStore('photos').get(id));
  return picture && new Blob([picture.bytes], { type: picture.type });
}

function readDrafts() {
  try {
    return JSON.parse(localStorage.getItem('drafts')) ?? [];
  } catch {
    return [];
  }
}

function keepDrafts() {
  if (!waiting.size) return;
  try {
    localStorage.setItem('drafts', JSON.stringify([...waiting.values()]));
  } catch (error) {
    console.error(error);
  }
}

// Reads everything, once. Tries again the next time if it fails.
export function load() {
  loading ??= (async () => {
    const db = await open();
    const transaction = db.transaction(Object.keys(STORES));
    await Promise.all(Object.entries(STORES).map(([name, records]) => new Promise((resolve, reject) => {
      const request = transaction.objectStore(name).getAll();
      request.onsuccess = () => {
        for (const record of request.result) records.set(record.id, record);
        resolve();
      };
      request.onerror = () => reject(request.error);
    })));
    for (const draft of readDrafts()) {
      const records = STORES[storeOf(draft)];
      if (draft.changed > (records.get(draft.id)?.changed ?? 0)) {
        records.set(draft.id, draft);
        waiting.set(draft.id, draft);
      }
    }
    if (waiting.size) await flush();
    else localStorage.removeItem('drafts');
    tidyPictures().catch(console.error); // nothing waits for it
  })().catch((error) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

// Tells the pages whether saving works, so they can say so.
const report = (isSaved) => dispatchEvent(new CustomEvent('saving', { detail: isSaved }));

export async function flush() {
  clearTimeout(timer);
  timer = undefined;
  if (!waiting.size) return;
  const batch = new Map([...waiting].map(([id, record]) => [id, record.changed]));
  try {
    await put([...waiting.values()]);
    for (const [id, changed] of batch) if (waiting.get(id)?.changed === changed) waiting.delete(id);
    if (waiting.size) keepDrafts();
    else localStorage.removeItem('drafts');
    report(true);
  } catch (error) {
    console.error('Could not save:', error);
    keepDrafts();
    report(false);
    timer ??= setTimeout(flush, TRY_AGAIN_MS);
  }
}

export function save(record) {
  record.changed = Math.max(Date.now(), record.changed + 1);
  STORES[storeOf(record)].set(record.id, record);
  waiting.set(record.id, record);
  timer ??= setTimeout(flush, SAVE_AFTER_MS);
  if (!isPersistent) {
    isPersistent = true;
    navigator.storage?.persist?.(); // asks the phone never to clear it to make space
  }
}

// Deletes records for good, and the pictures that only they showed. Only after the writer said yes.
export async function remove(records) {
  await flush(); // so nothing still being saved brings them back
  const db = database ?? await open();
  await new Promise((resolve, reject) => {
    const transaction = db.transaction([...Object.keys(STORES), 'photos'], 'readwrite', { durability: 'strict' });
    for (const record of records) transaction.objectStore(storeOf(record)).delete(record.id);
    const shown = shownIn([...writings.values()].filter((record) => !records.includes(record)));
    for (const id of shownIn(records)) if (!shown.has(id)) transaction.objectStore('photos').delete(id);
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error);
  });
  for (const record of records) {
    STORES[storeOf(record)].delete(record.id);
    waiting.delete(record.id);
  }
  if (waiting.size) keepDrafts();
  else localStorage.removeItem('drafts');
}

// Adds records from a backup, all at once or not at all. Nothing already here is replaced or removed.
export async function add(records, pictures) {
  await put(records, pictures);
  for (const record of records) STORES[storeOf(record)].set(record.id, record);
}

// The app can be closed at any moment after it is left. localStorage is written at once, so it is always in time.
function leave() {
  keepDrafts();
  flush();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) leave();
});
addEventListener('pagehide', leave);
