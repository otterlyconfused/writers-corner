// Everything that has been written. It exists only on this phone, so nothing here may ever lose words.
//
// IndexedDB "writers-corner", version 2. Version 1 had no folders, and its pages are at the top of their place.
//
// Store "writings", one record for each page:
//   id       permanent and unique
//   place    the page it belongs to: journaling, rant-space, writing-projects or writing-notes
//   folder   the id of the folder it is in. Null or missing: at the top of its place.
//   created  local date and time with the offset, such as 2026-01-31T21:05:00-05:00, so travel never moves it to another day
//   changed  when it last changed, in milliseconds
//   mode     how it is typed: "paragraphs" or "anywhere"
//   title    what the writer called it. Empty or missing: it is called by its first words.
//   text     all the words, in order. This is always complete.
//   spots    [{ x, y, text }], where paragraphs were put on the page. Only used while they still match the text.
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
let database;
let loading;
let timer;
let waiting = new Map(); // changed, but not saved yet
let isPersistent = false;

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('writers-corner', 2);
    request.onupgradeneeded = ({ oldVersion }) => {
      if (oldVersion < 1) request.result.createObjectStore('writings', { keyPath: 'id' });
      if (oldVersion < 2) request.result.createObjectStore('folders', { keyPath: 'id' });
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

async function put(records) {
  const db = database ?? await open();
  await new Promise((resolve, reject) => {
    const transaction = db.transaction(Object.keys(STORES), 'readwrite', { durability: 'strict' });
    for (const record of records) transaction.objectStore(storeOf(record)).put(record);
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error);
  });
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

// Deletes records for good. Only after the writer said yes.
export async function remove(records) {
  await flush(); // so nothing still being saved brings them back
  const db = database ?? await open();
  await new Promise((resolve, reject) => {
    const transaction = db.transaction(Object.keys(STORES), 'readwrite', { durability: 'strict' });
    for (const record of records) transaction.objectStore(storeOf(record)).delete(record.id);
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
export async function add(records) {
  await put(records);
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
