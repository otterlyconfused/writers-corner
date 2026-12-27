// One of the writing places, such as Journaling: a list of its folders and pages, and the page that is open.
// The address says which: #journaling is the list, #journaling/ID is a page.
import { flush, folders, load, remove, save, writings } from './db.js';
import { el } from './dom.js';
import { holdable } from './holding.js';
import { settingsList } from './settings.js';
import { dayOf, localTime } from './time.js';
import { writingSpace } from './writing.js';

const DATED = ['journaling', 'rant-space']; // here each page shows the day it was started, and new things come first
const LONGEST_NAME = 80;

const FOLDERS_FIRST = 1e13; // more than any time in milliseconds
const KEPT_DAYS = 30; // how long something stays in Recently Deleted
const DAY_MS = 864e5;
const CLOSEST = 0.01; // the least there can be between two positions

const isPage = (item) => 'text' in item;

// A page is called by its title, or without one by its first words.
const nameOf = ({ title, text }) => title?.trim() || text.trim().split('\n')[0].slice(0, LONGEST_NAME) || 'No Title';

export function writingPlace(place, title) {
  const isDated = DATED.includes(place);
  const openFolders = new Set(); // ids. They stay open while a page is read, and when coming back.
  const rowsOf = new Map(); // what is drawn inside each folder, by id
  let isDeletedOpen = false;
  let listScroll = 0;
  let isList = true;
  let visits = 0;

  const main = el('main', { 'data-page': place, class: 'page flex flex-col', hidden: '' });
  const heading = el('h1', { class: 'mt-2.5 mb-5 text-[1.5em] leading-tight' }, title);
  const problem = el('p', { role: 'alert', class: 'mb-4', hidden: '' });
  const list = el('div', {});
  const back = document.querySelector('main[data-page="settings"] a').cloneNode(true);
  const writing = writingSpace(main, isDated);

  const settings = settingsList(place, { before: [writing.typing], changed: writing.refit });
  settings.element.id = `${place}-settings`;
  const button = el('button', { type: 'button', class: 'glass', 'aria-controls': settings.element.id }, 'Page Settings');
  function openSettings(isOpen) {
    if (isOpen) settings.show();
    settings.element.hidden = !isOpen;
    button.setAttribute('aria-expanded', String(isOpen));
  }
  button.addEventListener('click', () => openSettings(settings.element.hidden));

  main.append(el('div', { class: 'flex items-center justify-between' }, back, button),
    heading, writing.title, settings.element, problem, list, ...writing.nodes);

  function say(words) {
    problem.textContent = words;
    problem.hidden = !words;
  }
  addEventListener('saving', ({ detail: isSaved }) => {
    say(isSaved ? '' : 'This isn’t being saved. Copy your words somewhere safe before you close the app.');
  });

  // The folder something is in, or null for the top of the list. Nothing may ever be hidden, so anything whose
  // folder is missing, or that somehow ended up inside itself, is at the top.
  function folderOf(item) {
    const above = new Set([item.id]);
    for (let id = item.folder; id; id = folders.get(id).folder) {
      if (above.has(id) || folders.get(id)?.place !== place || folders.get(id).deleted) return null;
      above.add(id);
    }
    return item.folder || null;
  }

  // Where something is among the things around it: the lowest number is first. Only what was dragged has an order of
  // its own. The rest follow the day they were made, so new things come last, or first where pages have dates.
  function positionOf(item) {
    if (Number.isFinite(item.order)) return item.order;
    const time = Date.parse(item.created);
    if (!isDated) return time;
    return isPage(item) ? -time : -time - FOLDERS_FIRST;
  }

  // Everything directly in a folder, or at the top, in order.
  function inFolder(folder) {
    const items = [...folders.values(), ...writings.values()].filter((item) => item.place === place && !item.deleted && folderOf(item) === folder);
    if (isDated) items.reverse(); // made in the same second: the newest first
    return items.sort((a, b) => positionOf(a) - positionOf(b));
  }

  const everythingIn = (folder) => inFolder(folder).flatMap((item) => (isPage(item) ? [item] : [item, ...everythingIn(item.id)]));

  // What is in a folder, or at the top.
  function contents(folder) {
    const rows = el('div', folder ? { class: 'pl-5' } : {},
      ...inFolder(folder).map(rowFor),
      ...(folder ? [el('p', { class: 'hidden py-3 text-muted only:block' }, 'Empty')] : []));
    rowsOf.set(folder, rows);
    return rows;
  }

  const rowFor = (item) => (isPage(item) ? pageRow(item) : folderRow(item));

  const pageRow = (record) => el('button', {
    type: 'button', class: 'menu-item', 'data-row': record.id,
    on: {
      click: () => {
        location.hash = `${place}/${record.id}`;
      },
    },
  }, el('span', { class: 'min-w-0 py-1.5' },
    el('span', { class: 'block truncate' }, nameOf(record)),
    ...(isDated ? [el('span', { class: 'block text-[.8em] text-muted' }, dayOf(record.created))] : [])));

  // The two buttons at the top of the list. When there are folders, the one tapped asks where the new thing goes.
  function drawList() {
    rowsOf.clear();
    const where = el('div', { class: 'flex flex-wrap gap-x-2 gap-y-3.5 pb-6', hidden: '' });
    const buttons = [['New Page', newPage], ['New Folder', newFolder]].map(([name, make]) => el('button', {
      type: 'button', class: 'glass', 'aria-expanded': 'false', on: { click: (event) => ask(event.currentTarget, make) },
    }, name));

    function ask(button, make) {
      const isClosing = button.getAttribute('aria-expanded') === 'true';
      close();
      if (isClosing) return;
      const choices = everyFolder();
      if (!choices.length) {
        make(null);
        return;
      }
      where.replaceChildren(el('p', { class: 'w-full text-muted' }, 'Where?'),
        ...[{ id: null, path: 'No Folder' }, ...choices].map(({ id, path }) => el('button', {
          type: 'button', class: 'glass max-w-full truncate',
          on: {
            click: () => {
              close();
              make(id);
            },
          },
        }, path)));
      where.hidden = false;
      button.setAttribute('aria-expanded', 'true');
    }

    function close() {
      where.hidden = true;
      for (const button of buttons) button.setAttribute('aria-expanded', 'false');
    }

    list.replaceChildren(el('div', { class: 'flex flex-wrap gap-x-2 gap-y-3.5 pt-2 pb-4' }, ...buttons), where, contents(null), ...recentlyDeleted());
  }

  const itemOf = (row) => writings.get(row.dataset.row) ?? folders.get(row.dataset.row);
  const holding = holdable(list, main, { held: rename, dropped: moveTo });

  // Every folder, each followed by the ones inside it, such as "Book" and "Book / Chapters".
  function everyFolder(folder = null, above = '') {
    return inFolder(folder).filter((item) => !isPage(item)).flatMap(({ id, name }) => [{ id, path: above + name }, ...everyFolder(id, `${above}${name} / `)]);
  }

  const pagesIn = (folder) => everythingIn(folder).filter(isPage).length;

  function folderRow(folder) {
    const inside = contents(folder.id);
    const name = el('button', { type: 'button', class: 'folder', 'data-row': folder.id }, 
      el('span', { class: 'truncate' }, folder.name), el('span', { class: 'text-muted' }, String(pagesIn(folder.id))));
    const open = (isOpen) => {
      inside.hidden = !isOpen;
      name.setAttribute('aria-expanded', String(isOpen));
      if (isOpen) openFolders.add(folder.id);
      else openFolders.delete(folder.id);
    };
    name.addEventListener('click', () => open(inside.hidden));
    open(openFolders.has(folder.id));
    return el('div', {}, name, inside);
  }

  const nameField = (label, value) => {
    const input = el('input', {
      'aria-label': label, placeholder: label, autocapitalize: 'words', enterkeyhint: 'done',
      class: 'block min-h-13 w-full bg-transparent outline-none placeholder:text-muted',
    });
    input.value = value;
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing) input.blur();
    });
    return input;
  };

  // The name is typed right where the folder will be. Without a name, no folder is made.
  function newFolder(parent) {
    for (let id = parent; id; id = folderOf(folders.get(id))) openFolders.add(id);
    drawList(); // with the folder it goes in open
    const input = nameField('Folder name', '');
    input.addEventListener('blur', () => {
      const name = input.value.trim();
      if (name) {
        const folder = { id: crypto.randomUUID(), place, folder: parent, name, created: localTime(), changed: 0 };
        save(folder);
        openFolders.add(folder.id);
        input.replaceWith(folderRow(folder));
      } else {
        input.remove();
      }
    }, { once: true });
    if (isDated) rowsOf.get(parent).prepend(input);
    else rowsOf.get(parent).append(input);
    input.focus();
  }

  // Held and let go: the name can be changed right where it is, with Delete under it (into Recently Deleted).
  function rename(row) {
    const item = itemOf(row);
    const before = isPage(item) ? nameOf(item) : item.name;
    const input = nameField('Name', before);
    const deleting = el('button', {
      type: 'button', class: 'glass',
      on: {
        mousedown: (event) => event.preventDefault(), // keeps the name open until the tap is done
        click: () => {
          isDone = true;
          putInDeleted(item);
        },
      },
    }, 'Delete');
    let isDone = false;
    const editor = el('div', { class: 'pb-4' }, input, deleting);
    const finish = () => {
      const old = isPage(item) ? editor : editor.parentElement; // a folder is its name and what is inside
      if (old?.isConnected) old.replaceWith(rowFor(item));
    };
    input.addEventListener('blur', () => {
      if (isDone) return;
      isDone = true; // leaving the page can take the name away, which would count as a second blur
      const name = input.value.trim();
      if (name !== before && (name || isPage(item))) { // a page without a title goes back to its first words
        item[isPage(item) ? 'title' : 'name'] = name;
        save(item);
      }
      finish();
    });
    row.replaceWith(editor);
    input.focus();
  }

  // Deleting puts something, and everything in it, in Recently Deleted. Together they have the same time.
  function putInDeleted(item) {
    const deleted = Date.now();
    for (const each of isPage(item) ? [item] : [item, ...everythingIn(item.id)]) {
      each.deleted = deleted;
      save(each);
    }
    redraw();
  }

  const allDeleted = () => [...folders.values(), ...writings.values()].filter((item) => item.place === place && item.deleted);
  const wasDeletedInside = (item, folder) => item.folder === folder?.id && item.deleted === folder?.deleted;

  // Something deleted, and what was deleted along with it because it was inside.
  function withInside(item) {
    const found = [item];
    for (const folder of found) { // grows as it goes
      if (!isPage(folder)) found.push(...allDeleted().filter((other) => wasDeletedInside(other, folder) && !found.includes(other)));
    }
    return found;
  }

  function putBack(item) {
    for (const each of withInside(item)) {
      delete each.deleted;
      save(each);
    }
    item.folder = folderOf(item); // the top, if its folder is gone
    save(item);
    redraw();
  }

  async function deleteForever(items) {
    try {
      await remove(items);
      say('');
    } catch (error) {
      console.error(error);
      say('That could not be deleted. Try again.');
    }
    if (isList && !main.hidden) redraw();
  }

  // At the end of the list, and only there when something was deleted.
  function recentlyDeleted() {
    const items = allDeleted().filter((item) => !wasDeletedInside(item, folders.get(item.folder))).sort((a, b) => b.deleted - a.deleted);
    if (!items.length) return [];
    const inside = el('div', { class: 'pl-5' }, el('p', { class: 'pt-3 text-[.8em] text-muted' }, `Kept for ${KEPT_DAYS} days.`), ...items.map(deletedRow));
    const name = el('button', { type: 'button', class: 'folder mt-10 text-muted' }, el('span', { class: 'truncate' }, 'Recently Deleted'), el('span', {}, String(items.length)));
    const open = (isOpen) => {
      isDeletedOpen = isOpen;
      inside.hidden = !isOpen;
      name.setAttribute('aria-expanded', String(isOpen));
    };
    name.addEventListener('click', () => open(inside.hidden));
    open(isDeletedOpen);
    return [el('div', {}, name, inside)];
  }

  // Tapping one shows what can be done with it.
  function deletedRow(item) {
    const all = withInside(item);
    const pages = all.filter(isPage).length;
    const days = Math.max(1, Math.ceil(KEPT_DAYS - (Date.now() - item.deleted) / DAY_MS));
    const choices = el('div', { class: 'pb-4', hidden: '' });
    const button = (label, click) => el('button', { type: 'button', class: 'glass', on: { click } }, label);
    const showChoices = () => choices.replaceChildren(el('div', { class: 'flex gap-x-2' }, button('Put Back', () => putBack(item)), button('Delete Forever', ask)));
    function ask() {
      const what = isPage(item) ? 'this page' : `this folder${pages ? ` and the ${pages === 1 ? 'page' : `${pages} pages`} in it` : ''}`;
      choices.replaceChildren(el('p', { class: 'pb-3' }, `Delete ${what} forever? This can’t be undone.`),
        el('div', { class: 'flex gap-x-2' }, button('Delete Forever', () => deleteForever(all)), button('Keep', showChoices)));
    }
    showChoices();
    return el('div', {}, el('button', {
      type: 'button', class: 'menu-item',
      on: {
        click: () => {
          choices.hidden = !choices.hidden;
        },
      },
    }, el('span', { class: 'min-w-0 py-1.5' },
      el('span', { class: 'block truncate' }, isPage(item) ? nameOf(item) : item.name),
      el('span', { class: 'block text-[.8em] text-muted' },
        `${isPage(item) ? '' : `Folder, ${pages} ${pages === 1 ? 'page' : 'pages'}. `}${days} ${days === 1 ? 'day' : 'days'} left`))), choices);
  }

  // Draws the list again without moving it.
  function redraw() {
    const { scrollTop } = main;
    drawList();
    main.scrollTop = scrollTop;
  }

  // Dragged somewhere else. where: before, after, first (in an open folder), in (a folder) or end (of the whole list).
  function moveTo(row, where, target) {
    const item = itemOf(row);
    const other = target && itemOf(target);
    let folder = null;
    if (where === 'in' || where === 'first') folder = other.id;
    else if (other) folder = folderOf(other);
    const around = inFolder(folder).filter(({ id }) => id !== item.id);
    let index = around.length;
    if (where === 'first' || (where === 'in' && isDated)) index = 0;
    else if (where === 'before') index = around.indexOf(other);
    else if (where === 'after') index = around.indexOf(other) + 1;

    item.folder = folder;
    const above = around[index - 1];
    const below = around[index];
    if (!above && !below) delete item.order;
    else if (!above) item.order = positionOf(below) - 1;
    else if (!below) item.order = positionOf(above) + 1;
    else if (positionOf(below) - positionOf(above) > FOLDERS_FIRST / 2) { // between the folders and the dated pages
      item.order = isPage(item) ? positionOf(below) - 1 : positionOf(above) + 1; // so new pages still go above it
    } else item.order = (positionOf(above) + positionOf(below)) / 2;
    if (above && below && positionOf(below) - positionOf(above) < 4 * CLOSEST) { // no room between them: the rest move over
      let last = item.order = positionOf(above) + CLOSEST;
      for (const next of around.slice(index)) {
        if (positionOf(next) > last) break;
        last = next.order = last + CLOSEST;
        save(next);
      }
    }
    save(item);
    redraw();
  }

  // A new page is typed on the same way as the one last written on here. It is saved once it has words.
  function newPage(folder) {
    const last = [...writings.values()].filter((record) => record.place === place).sort((a, b) => b.changed - a.changed)[0];
    const record = {
      id: crypto.randomUUID(), place, folder, created: localTime(), changed: 0, mode: last?.mode ?? 'paragraphs', title: '', text: '', spots: [],
    };
    listScroll = main.scrollTop;
    history.pushState(null, '', `#${place}/${record.id}`);
    showPage(record);
    writing.focus(); // at once, or the iPhone keyboard doesn't open
  }

  function showPage(record) {
    isList = false;
    openSettings(false);
    heading.hidden = true;
    list.hidden = true;
    writing.typing.nodes[0].hidden = false;
    back.href = `#${place}`;
    main.scrollTop = 0;
    writing.open(record);
  }

  function showList() {
    isList = true;
    openSettings(false);
    writing.close();
    writing.typing.open(false);
    writing.typing.nodes[0].hidden = true;
    back.href = '#home';
    heading.hidden = false;
    drawList();
    list.hidden = false;
    main.scrollTop = listScroll;
  }

  // Call when the place is on the screen, because paragraphs have to be measured.
  async function show(id) {
    const visit = visits += 1;
    try {
      await load();
    } catch (error) {
      console.error(error);
      back.href = '#home';
      say('Your writing could not be opened. Close the app fully and open it again.');
      return;
    }
    const old = allDeleted().filter((item) => Date.now() - item.deleted > KEPT_DAYS * DAY_MS);
    if (old.length) deleteForever(old);
    if (visit !== visits || main.hidden) return;
    const record = writings.get(id);
    if (record?.place === place && !record.deleted) {
      showPage(record);
    } else {
      showList();
    }
  }

  function hide() {
    holding.cancel();
    if (isList) listScroll = main.scrollTop;
    visits += 1;
    flush();
  }

  return { main, show, hide };
}
