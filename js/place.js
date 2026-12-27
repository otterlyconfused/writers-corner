// One of the writing places, such as Journaling: a list of its folders and pages, and the page that is open.
// The address says which: #journaling is the list, #journaling/ID is a page.
// Writing Notes has more: #writing-notes/ID can also be the list of one folder, #writing-notes/grid is everything as tiles
// (js/grid.js), and #writing-notes/grid/ID is the tiles of one folder. #writing-notes/tags is every tag (js/tags.js), and
// #writing-notes/tags/NAME is one of them.
import { flush, folders, load, remove, save, writings } from './db.js';
import { el } from './dom.js';
import { tileGrid } from './grid.js';
import { holdable } from './holding.js';
import { reveal, travel } from './motion.js';
import { settingsList, wear } from './settings.js';
import { swipeable } from './swiping.js';
import { allTags, preview } from './tags.js';
import { dayOf, localTime } from './time.js';
import { writingSpace } from './writing.js';

const DATED = ['journaling', 'rant-space']; // here each page shows the day it was started, and new things come first
const WITH_GRID = ['writing-notes'];
const LONGEST_NAME = 80;

const FOLDERS_FIRST = 1e13; // more than any time in milliseconds
const KEPT_DAYS = 30; // how long something stays in Recently Deleted
const DAY_MS = 864e5;
const CLOSEST = 0.01; // the least there can be between two positions

const FOLDER_ICON = '<svg class="shrink-0 text-(--folder) [fill-opacity:var(--folder-fill)]" width="23" height="19" viewBox="0 0 23 19" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 15.5v-12a2 2 0 0 1 2-2h4.600a2 2 0 0 1 1.500.7l1.300 1.500h8.600a2 2 0 0 1 2 2v9.800a2 2 0 0 1-2 2h-16a2 2 0 0 1-2-2z"/></svg>';
const FOLDER_ARROW = '<svg width="8" height="14" viewBox="0 0 8 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 1l6 6-6 6"/></svg>';

const isPage = (item) => 'text' in item;

// A page is called by its title, or without one by its first words.
const nameOf = ({ title, text, photos }) => title?.trim() || text.trim().split('\n')[0].slice(0, LONGEST_NAME) || (photos?.length ? 'Photo' : 'No Title');

export function writingPlace(place, title) {
  const isDated = DATED.includes(place);
  const hasGrid = WITH_GRID.includes(place);
  const openTags = new Set(); // names
  const openFolders = new Set(); // ids. They stay open while a page is read, and when coming back.
  const rowsOf = new Map(); // what is drawn inside each folder, by id
  let isDeletedOpen = false;
  let here = null; // the folder whose list is shown, where folders have a page of their own
  let view = 'list'; // or grid, or tags, or page
  let lastList = `#${place}`; // the address of the list or grid shown last. The arrow on a page goes back there.
  const scrolls = new Map(); // how far each list and grid was scrolled, by address
  let visits = 0;

  const main = el('main', { 'data-page': place, class: 'page flex flex-col', hidden: '' });
  const heading = el('h1', { class: 'mt-2.5 mb-5 text-[1.5em] leading-tight' }, title);
  const problem = el('p', { role: 'alert', class: 'mb-4', hidden: '' });
  const list = el('div', {});
  const back = document.querySelector('main[data-page="settings"] a').cloneNode(true);
  const writing = writingSpace(main, isDated);

  // What the look, and Page Settings, are for: the open page, or else the whole place.
  let target = place;
  function dress(next) {
    target = next;
    if (!document.documentElement.classList.contains('locked')) wear(target); // the lock screen has the look of the app
  }

  const settings = settingsList(() => target, { title, before: writing.settings, changed: () => {
    if (target === place) writing.refit();
    else writing.restyled();
    fitLine();
  } });
  settings.element.id = `${place}-settings`;
  const button = el('button', { type: 'button', class: 'glass', 'aria-controls': settings.element.id }, 'Page Settings');
  let readAt = 0; // how far the page was scrolled when Page Settings was opened. It goes back there.
  function openSettings(isOpen, isSmooth = false) {
    const wasOpen = button.getAttribute('aria-expanded') === 'true';
    if (isOpen) {
      readAt = main.scrollTop;
      settings.show();
      writing.letGo();
      main.scrollTop = 0;
    } else if (wasOpen) writing.forget();
    const goesBack = !isOpen && isSmooth && wasOpen && readAt > 0;
    reveal(settings.element, isOpen, isSmooth && !goesBack);
    button.setAttribute('aria-expanded', String(isOpen));
    if (goesBack) main.scrollTop = readAt;
  }
  button.addEventListener('pointerdown', writing.hold);
  button.addEventListener('click', () => openSettings(button.getAttribute('aria-expanded') !== 'true', true));

  const topButtons = el('div', { class: 'flex shrink-0 items-center gap-3 whitespace-nowrap' }, writing.plus, button);
  const topRow = el('div', { class: 'flex flex-wrap items-center justify-between' }, back, topButtons, writing.quick);
  const grid = hasGrid && tileGrid({ place, title, scroller: main, inFolder, pagesIn, putAt });
  // On an open page this stays at the top, and the words go out of sight under it (.stays in css/tailwind.css).
  main.addEventListener('scroll', () => topRow.toggleAttribute('data-over', main.scrollTop > 0), { passive: true });
  main.append(topRow, heading, writing.title, settings.element, problem, list, ...(grid ? [grid.element] : []), ...writing.nodes);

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
    if (hasGrid) { // folders, then pages, with a line between them and between the pages
      const items = inFolder(folder);
      const first = el('div', {}, ...items.filter((item) => !isPage(item)).map(folderRow));
      rowsOf.set(folder, first);
      return el('div', { class: folder === here ? '' : 'pl-8.5' }, first,
        el('div', { class: folder === here ? 'loose' : '' }, ...items.filter(isPage).flatMap((page, i) => [...(i ? [el('hr', { class: 'between' })] : []), pageRow(page)])));
    }
    const rows = el('div', folder ? { class: 'pl-5' } : {},
      ...inFolder(folder).map(rowFor),
      ...(folder ? [el('p', { class: 'hidden py-3 text-muted only:block' }, 'Empty')] : []));
    rowsOf.set(folder, rows);
    return rows;
  }

  const rowFor = (item) => (isPage(item) ? pageRow(item) : folderRow(item));

  const pageRow = (record) => el('button', {
    type: 'button', class: 'menu-item', 'data-row': record.id, 'data-swipe': record.id,
    on: {
      click: () => {
        location.hash = `${place}/${record.id}`;
      },
    },
  }, el('span', { class: 'min-w-0 py-1.5' },
    el('span', { class: 'block truncate' }, nameOf(record)),
    ...(isDated ? [el('span', { class: 'block text-[.8em] text-muted' }, dayOf(record.created))] : [])));

  // The two buttons at the top of the list. When there are folders, the one tapped asks where the new thing goes, unless
  // folders have a page of their own.
  function drawList() {
    rowsOf.clear();
    if (hasGrid) {
      const add = (name, make) => el('button', { type: 'button', class: 'glass', on: { click: () => make(here) } }, name);
      list.replaceChildren(el('div', { class: 'one-line pt-2 pb-5' },
        add('New Page', newPage), add('New Folder', newFolder), ...(here ? [] : [el('a', { class: 'glass', href: `#${place}/tags` }, 'Tags')]),
        el('a', { class: 'glass', href: grid.address(folders.get(here)) }, 'Grid Layout')),
      contents(here), ...(here ? [] : recentlyDeleted()));
      return;
    }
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
      reveal(where, true);
      button.setAttribute('aria-expanded', 'true');
    }

    function close() {
      reveal(where, false, false);
      for (const button of buttons) button.setAttribute('aria-expanded', 'false');
    }

    list.replaceChildren(el('div', { class: 'flex flex-wrap gap-x-2 gap-y-3.5 pt-2 pb-4' }, ...buttons), where, contents(null), ...recentlyDeleted());
  }

  // The buttons at the top, and those of Writing Notes, stay on one line: their words get smaller until they fit, whatever
  // the font and size.
  function fitLine() {
    if (main.hidden) return;
    const shrink = (line, isTooWide) => {
      line.style.fontSize = '';
      for (let size = 0.98; isTooWide() && size > 0.3; size -= 0.02) line.style.fontSize = `${size}em`;
    };
    if (!topRow.hidden) shrink(topButtons, () => topButtons.getBoundingClientRect().left < back.getBoundingClientRect().right || topButtons.getBoundingClientRect().right > topRow.getBoundingClientRect().right + 0.5);
    const line = list.querySelector('.one-line');
    if (line && !list.hidden) shrink(line, () => line.lastElementChild.getBoundingClientRect().right > line.getBoundingClientRect().right + 0.5);
  }
  document.fonts.addEventListener('loadingdone', fitLine);

  const itemOf = (row) => writings.get(row.dataset.row) ?? folders.get(row.dataset.row);
  const holding = holdable(list, main, { held: rename, dropped: moveTo });
  const swiping = swipeable(list, askToDelete);

  // Under a note that was swiped. It goes in Recently Deleted.
  function askToDelete(row) {
    if (askForever.has(row)) { // it is in Recently Deleted already
      askForever.get(row)();
      return;
    }
    list.querySelector('.ask-delete')?.remove();
    const button = (label, click) => el('button', { type: 'button', class: 'glass', on: { click } }, label);
    const question = el('div', { class: 'ask-delete pb-4', role: 'group', hidden: '' }, el('p', { class: 'pb-3' }, 'Delete this page?'),
      el('div', { class: 'flex gap-x-2' }, button('Delete', () => putInDeleted(writings.get(row.dataset.swipe))), button('Keep', () => reveal(question, false))));
    row.after(question);
    reveal(question, true);
  }

  // Every folder, each followed by the ones inside it, such as "Book" and "Book / Chapters".
  function everyFolder(folder = null, above = '') {
    return inFolder(folder).filter((item) => !isPage(item)).flatMap(({ id, name }) => [{ id, path: above + name }, ...everyFolder(id, `${above}${name} / `)]);
  }

  function pagesIn(folder) {
    return everythingIn(folder).filter(isPage).length;
  }

  // Tapping a folder drops down what is inside. Where folders have a page of their own, an empty one opens that instead,
  // and so does the arrow on any of them.
  function folderRow(folder) {
    if (hasGrid) return folderWithPage(folder);
    const inside = contents(folder.id);
    const name = el('button', { type: 'button', class: 'folder', 'data-row': folder.id }, 
      el('span', { class: 'truncate' }, folder.name), el('span', { class: 'text-muted' }, String(pagesIn(folder.id))));
    const open = (isOpen, isSmooth = false) => {
      reveal(inside, isOpen, isSmooth);
      name.setAttribute('aria-expanded', String(isOpen));
      if (isOpen) openFolders.add(folder.id);
      else openFolders.delete(folder.id);
    };
    name.addEventListener('click', () => open(name.getAttribute('aria-expanded') === 'false', true));
    open(openFolders.has(folder.id));
    return el('div', { 'data-folder': '' }, name, inside);
  }

  function folderLabel(name) {
    const label = el('span', { class: 'flex min-w-0 items-center gap-2.75' }, el('span', { class: 'truncate' }, name));
    label.insertAdjacentHTML('afterbegin', FOLDER_ICON);
    return label;
  }

  function folderWithPage(folder) {
    const isEmpty = !inFolder(folder.id).length;
    const inside = contents(folder.id);
    const name = el('button', { type: 'button', class: 'flex min-h-12.5 min-w-0 flex-1 items-center justify-between gap-4 text-left', 'data-row': folder.id },
      folderLabel(folder.name), el('span', { class: 'text-muted' }, String(pagesIn(folder.id))));
    if (isEmpty) name.setAttribute('data-empty', '');
    const arrow = el('a', { href: `#${place}/${folder.id}`, 'aria-label': `Open ${folder.name}`, class: 'flex w-11 shrink-0 items-center justify-end text-muted' });
    arrow.innerHTML = FOLDER_ARROW;
    const open = (isOpen, isSmooth = false) => {
      reveal(inside, isOpen, isSmooth);
      name.setAttribute('aria-expanded', String(isOpen));
      if (isOpen) openFolders.add(folder.id);
      else openFolders.delete(folder.id);
    };
    name.addEventListener('click', () => {
      if (isEmpty) location.hash = `${place}/${folder.id}`;
      else open(name.getAttribute('aria-expanded') === 'false', true);
    });
    open(!isEmpty && openFolders.has(folder.id));
    return el('div', { 'data-folder': '' }, el('div', { class: 'flex' }, name, arrow), inside);
  }

  // Every tag is a folder that makes itself. A tap drops down its notes, and the arrow opens it as a page of its own.
  function tagRow([tag, notes]) {
    const inside = el('div', { class: 'pl-8.5' }, ...notes.map((note) => taggedRow(note, tag)));
    const name = el('button', { type: 'button', class: 'flex min-h-12.5 min-w-0 flex-1 items-center justify-between gap-4 text-left' },
      folderLabel(`#${tag}`), el('span', { class: 'text-muted' }, String(notes.length)));
    const arrow = el('a', { href: `#${place}/tags/${encodeURIComponent(tag)}`, 'aria-label': `Open #${tag}`, class: 'flex w-11 shrink-0 items-center justify-end text-muted' });
    arrow.innerHTML = FOLDER_ARROW;
    const open = (isOpen, isSmooth = false) => {
      reveal(inside, isOpen, isSmooth);
      name.setAttribute('aria-expanded', String(isOpen));
      if (isOpen) openTags.add(tag);
      else openTags.delete(tag);
    };
    name.addEventListener('click', () => open(name.getAttribute('aria-expanded') === 'false', true));
    open(openTags.has(tag));
    return el('div', {}, el('div', { class: 'flex' }, name, arrow), inside);
  }

  // A note in a tag: its title, if it has one, and the words around the tag.
  const taggedRow = (note, tag) => el('a', { class: 'menu-item', href: `#${place}/${note.id}`, 'data-swipe': note.id }, el('span', { class: 'min-w-0 py-2' },
    ...(note.title?.trim() ? [el('span', { class: 'block truncate' }, note.title.trim())] : []),
    el('span', { class: 'preview' }, ...preview(note, tag))));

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
    if (!hasGrid) {
      for (let id = parent; id; id = folderOf(folders.get(id))) openFolders.add(id);
      drawList(); // with the folder it goes in open
    }
    const input = nameField('Folder name', '');
    input.addEventListener('blur', () => {
      const name = input.value.trim();
      if (name) {
        const folder = { id: crypto.randomUUID(), place, folder: parent, name, created: localTime(), changed: 0 };
        save(folder);
        if (!hasGrid) openFolders.add(folder.id);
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
    (row.parentElement.closest('[data-folder] > .flex') ?? row).replaceWith(editor); // with the arrow, if it has one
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
    if (view === 'list' && !main.hidden) redraw();
  }

  // At the end of the list, and only there when something was deleted.
  function recentlyDeleted() {
    const items = allDeleted().filter((item) => !wasDeletedInside(item, folders.get(item.folder))).sort((a, b) => b.deleted - a.deleted);
    if (!items.length) return [];
    const button = (label, click) => el('button', { type: 'button', class: 'glass', on: { click } }, label);
    // Everything that is in it now, and only what the question counted.
    const askAll = () => {
      const all = [...new Set(items.flatMap(withInside))];
      const pages = all.filter(isPage).length;
      const others = all.length - pages;
      const what = [pages && `${pages} ${pages === 1 ? 'page' : 'pages'}`, others && `${others} ${others === 1 ? 'folder' : 'folders'}`].filter(Boolean).join(' and ');
      question.replaceChildren(el('p', { class: 'pb-3' }, `Delete ${what} forever? This can’t be undone.`),
        el('div', { class: 'flex gap-x-2' }, button('Delete Forever', () => deleteForever(all)), button('Keep', () => reveal(question, false))));
      reveal(question, true);
    };
    const question = el('div', { class: 'pb-4', hidden: '' });
    const inside = el('div', { class: 'pl-5' },
      el('div', { class: 'flex items-center justify-between gap-4 pt-3 pb-2' }, el('p', { class: 'text-[.8em] text-muted' }, `Kept for ${KEPT_DAYS} days.`), button('Clear All', askAll)),
      question, ...items.map(deletedRow));
    const name = el('button', { type: 'button', class: 'folder mt-10 text-muted' }, el('span', { class: 'truncate' }, 'Recently Deleted'), el('span', {}, String(items.length)));
    const open = (isOpen, isSmooth = false) => {
      isDeletedOpen = isOpen;
      reveal(inside, isOpen, isSmooth);
      name.setAttribute('aria-expanded', String(isOpen));
    };
    name.addEventListener('click', () => open(name.getAttribute('aria-expanded') === 'false', true));
    open(isDeletedOpen);
    return [el('div', {}, name, inside)];
  }

  // Tapping one shows what can be done with it. Swiping it asks to delete it forever.
  const askForever = new WeakMap(); // the question of each row
  function deletedRow(item) {
    const all = withInside(item);
    const pages = all.filter(isPage).length;
    const days = Math.max(1, Math.ceil(KEPT_DAYS - (Date.now() - item.deleted) / DAY_MS));
    const choices = el('div', { class: 'pb-4', hidden: '' });
    let isChoosing = false;
    const button = (label, click) => el('button', { type: 'button', class: 'glass', on: { click } }, label);
    const showChoices = () => choices.replaceChildren(el('div', { class: 'flex gap-x-2' }, button('Put Back', () => putBack(item)), button('Delete Forever', ask)));
    function ask() {
      const what = isPage(item) ? 'this page' : `this folder${pages ? ` and the ${pages === 1 ? 'page' : `${pages} pages`} in it` : ''}`;
      choices.replaceChildren(el('p', { class: 'pb-3' }, `Delete ${what} forever? This can’t be undone.`),
        el('div', { class: 'flex gap-x-2' }, button('Delete Forever', () => deleteForever(all)), button('Keep', showChoices)));
    }
    showChoices();
    const row = el('button', {
      type: 'button', class: 'menu-item', 'data-swipe': item.id,
      on: {
        click: () => {
          reveal(choices, isChoosing = !isChoosing);
        },
      },
    }, el('span', { class: 'min-w-0 py-1.5' },
      el('span', { class: 'block truncate' }, isPage(item) ? nameOf(item) : item.name),
      el('span', { class: 'block text-[.8em] text-muted' },
        `${isPage(item) ? '' : `Folder, ${pages} ${pages === 1 ? 'page' : 'pages'}. `}${days} ${days === 1 ? 'day' : 'days'} left`)));
    askForever.set(row, () => {
      ask();
      reveal(choices, isChoosing = true);
    });
    return el('div', {}, row, choices);
  }

  // Draws the list again without moving it.
  function redraw() {
    const { scrollTop } = main;
    if (view === 'tags') {
      scrolls.set(lastList, scrollTop);
      const [, , tag] = location.hash.split('/');
      showTags(tag && decodeURIComponent(tag));
      return;
    }
    drawList();
    fitLine();
    main.scrollTop = scrollTop;
  }

  // Dragged somewhere else. where: before, after, first (in an open folder), in (a folder) or end (of the whole list).
  function moveTo(row, where, target) {
    const item = itemOf(row);
    const other = target && itemOf(target);
    let folder = here;
    if (where === 'in' || where === 'first') folder = other.id;
    else if (other) folder = folderOf(other);
    const around = inFolder(folder).filter(({ id }) => id !== item.id);
    let index = around.length;
    if (where === 'first' || (where === 'in' && isDated)) index = 0;
    else if (where === 'before') index = around.indexOf(other);
    else if (where === 'after') index = around.indexOf(other) + 1;
    if (hasGrid && other && (where === 'before' || where === 'after') && isPage(item) !== isPage(other)) {
      // Folders are listed first, so a page dropped among them is the first page, and a folder among pages the last folder.
      index = isPage(item) ? around.findIndex(isPage) : around.findLastIndex((each) => !isPage(each)) + 1;
      if (index < 0) index = around.length;
    }
    putAt(item, folder, index);
    redraw();
  }

  // Puts something in a folder, or at the top, after this many of the things that are there. Without index: last.
  function putAt(item, folder, index = Infinity) {
    const around = inFolder(folder).filter(({ id }) => id !== item.id);
    index = Math.min(index, around.length);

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
  }

  // It is saved once it has words.
  function newPage(folder) {
    const record = {
      id: crypto.randomUUID(), place, folder, created: localTime(), changed: 0, title: '', text: '',
    };
    scrolls.set(lastList, main.scrollTop);
    history.pushState(null, '', `#${place}/${record.id}`);
    travel(main, 1, () => {
      showPage(record);
      return main;
    });
    writing.focus(); // at once, or the iPhone keyboard doesn't open
  }

  function showPage(record) {
    view = 'page';
    dress(record);
    openSettings(false);
    topRow.hidden = false;
    heading.hidden = true;
    list.hidden = true;
    if (grid) grid.close();
    for (const { nodes } of writing.settings) nodes[0].hidden = false;
    back.href = lastList;
    main.scrollTop = 0;
    topRow.classList.add('stays');
    writing.open(record);
    fitLine();
  }

  function closePage() {
    topRow.classList.remove('stays');
    openSettings(false);
    writing.close();
    for (const { open, nodes } of writing.settings) {
      open(false);
      nodes[0].hidden = true;
    }
  }

  // folder: the one whose list to show. Without one: everything.
  function showList(folder = null) {
    view = 'list';
    dress(place);
    here = folder?.id ?? null;
    lastList = `#${place}${here ? `/${here}` : ''}`;
    closePage();
    if (grid) {
      grid.close();
      grid.startViewing();
    }
    const parent = folder && folderOf(folder);
    back.href = folder ? `#${place}${parent ? `/${parent}` : ''}` : '#home';
    topRow.hidden = false;
    heading.textContent = folder?.name ?? title;
    heading.hidden = false;
    drawList();
    list.hidden = false;
    fitLine();
    main.scrollTop = scrolls.get(lastList) ?? 0;
  }

  // tag: the one to show. Without one: all of them.
  function showTags(tag) {
    view = 'tags';
    dress(place);
    const tags = allTags(everythingIn(null).filter(isPage));
    const found = tags.find(([name]) => name === tag);
    lastList = `#${place}/tags${found ? `/${encodeURIComponent(tag)}` : ''}`;
    closePage();
    grid.close();
    back.href = `#${place}${found ? '/tags' : ''}`;
    topRow.hidden = false;
    heading.textContent = found ? `#${tag}` : 'Tags';
    heading.hidden = false;
    if (found) list.replaceChildren(...found[1].map((note) => taggedRow(note, tag)));
    else if (tags.length) list.replaceChildren(...tags.map(tagRow));
    else list.replaceChildren(el('p', { class: 'text-muted' }, 'Type # before a word in a note, such as #sunrise, and it shows up here.'));
    list.hidden = false;
    main.scrollTop = scrolls.get(lastList) ?? 0;
  }

  function showGrid(folder = null) {
    view = 'grid';
    dress(place);
    lastList = grid.address(folder);
    closePage();
    topRow.hidden = true;
    heading.hidden = true;
    list.hidden = true;
    grid.open(folder, folder && folders.get(folderOf(folder)));
    main.scrollTop = scrolls.get(lastList) ?? 0;
  }

  // Call when the place is on the screen, because the words have to be measured.
  async function show(id, inside) {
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
    const isHere = (record) => record?.place === place && !record.deleted;
    const record = writings.get(id);
    const folder = hasGrid ? folders.get(id === 'grid' ? inside : id) : undefined;
    if (isHere(record)) showPage(record);
    else if (hasGrid && id === 'tags') showTags(inside && decodeURIComponent(inside));
    else if (hasGrid && id === 'grid') showGrid(isHere(folder) ? folder : undefined);
    else showList(isHere(folder) ? folder : undefined);
  }

  function hide() {
    holding.cancel();
    swiping.putBack();
    if (view !== 'page') scrolls.set(lastList, main.scrollTop);
    if (grid) grid.close();
    visits += 1;
    target = place;
    flush();
  }

  return { main, show, hide, look: () => target };
}
