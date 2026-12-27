// One of the writing places, such as Journaling: a list of its folders and pages, and the page that is open.
// The address says which: #journaling is the list, #journaling/ID is a page.
import { flush, folders, load, save, writings } from './db.js';
import { el } from './dom.js';
import { settingsList } from './settings.js';
import { dayOf, localTime } from './time.js';
import { writingSpace } from './writing.js';

const DATED = ['journaling', 'rant-space']; // here each page shows the day it was started
const LONGEST_NAME = 80;

const newestFirst = (records) => [...records].reverse().sort((a, b) => Date.parse(b.created) - Date.parse(a.created));

// A page is called by its title, or without one by its first words.
const nameOf = ({ title, text }) => title?.trim() || text.trim().split('\n')[0].slice(0, LONGEST_NAME) || 'No Title';

export function writingPlace(place, title) {
  const isDated = DATED.includes(place);
  const openFolders = new Set(); // ids. They stay open while a page is read, and when coming back.
  const rowsOf = new Map(); // what is drawn inside each folder, by id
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
      if (above.has(id) || folders.get(id)?.place !== place) return null;
      above.add(id);
    }
    return item.folder || null;
  }

  const inFolder = (records, folder) => newestFirst([...records.values()].filter((item) => item.place === place && folderOf(item) === folder));

  // What is in a folder, or at the top: folders, then pages.
  function contents(folder) {
    const rows = el('div', folder ? { class: 'pl-5' } : {},
      ...inFolder(folders, folder).map(folderRow),
      ...inFolder(writings, folder).map((record) => el('a', { href: `#${place}/${record.id}`, class: 'menu-item' },
        el('span', { class: 'min-w-0 py-1.5' },
          el('span', { class: 'block truncate' }, nameOf(record)),
          ...(isDated ? [el('span', { class: 'block text-[.8em] text-muted' }, dayOf(record.created))] : [])))),
      ...(folder ? [el('p', { class: 'hidden py-3 text-muted only:block' }, 'Empty')] : []));
    rowsOf.set(folder, rows);
    return rows;
  }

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

    list.replaceChildren(el('div', { class: 'flex flex-wrap gap-x-2 gap-y-3.5 pt-2 pb-4' }, ...buttons), where, contents(null));
  }

  // Every folder, each followed by the ones inside it, such as "Book" and "Book / Chapters".
  function everyFolder(folder = null, above = '') {
    return inFolder(folders, folder).flatMap(({ id, name }) => [{ id, path: above + name }, ...everyFolder(id, `${above}${name} / `)]);
  }

  // How many pages are in a folder, with the folders inside it.
  const pagesIn = (folder) => inFolder(folders, folder).reduce((sum, { id }) => sum + pagesIn(id), inFolder(writings, folder).length);

  function folderRow(folder) {
    const inside = contents(folder.id);
    const name = el('button', { type: 'button', class: 'folder' }, 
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

  // The name is typed right where the folder will be. Without a name, no folder is made.
  function newFolder(parent) {
    for (let id = parent; id; id = folderOf(folders.get(id))) openFolders.add(id);
    drawList(); // with the folder it goes in open
    const input = el('input', {
      'aria-label': 'Folder name', placeholder: 'Folder name', autocapitalize: 'words', enterkeyhint: 'done',
      class: 'block min-h-14 w-full bg-transparent outline-none placeholder:text-muted',
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing) input.blur();
    });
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
    rowsOf.get(parent).prepend(input);
    input.focus();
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
    if (visit !== visits || main.hidden) return;
    const record = writings.get(id);
    if (record?.place === place) {
      showPage(record);
    } else {
      showList();
    }
  }

  function hide() {
    if (isList) listScroll = main.scrollTop;
    visits += 1;
    flush();
  }

  return { main, show, hide };
}
