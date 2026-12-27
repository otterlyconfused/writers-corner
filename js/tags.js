// Tags, only in Writing Notes. Typing #sunrise anywhere in a note, or in its title, is all it takes. Nothing about them is
// saved: they are read from the words each time, so they can never be wrong or lost.
import { el } from './dom.js';

// A # with a word right after it. Not in the middle of a word, and not only numbers, so "#1" stays as it is.
const TAG = /(?<![\p{L}\p{M}\p{N}_#&/])#(?=[\p{N}_-]*\p{L})[\p{L}\p{M}\p{N}_]+(?:-[\p{L}\p{M}\p{N}_]+)*/gu;
const BEFORE = 28; // letters of the preview, about, before the tag and after it
const AFTER = 44;

const plain = (tag) => tag.slice(1).normalize().toLowerCase(); // #Amy and #amy are the same
const tagsIn = (words) => [...words.matchAll(TAG)];

// Every tag with the notes that have it, by name: [['amy', [note, …]], …]
export function allTags(notes) {
  const tags = new Map();
  for (const note of notes) {
    for (const tag of new Set(tagsIn(`${note.title ?? ''}\n${note.text}`).map(([word]) => plain(word)))) {
      if (!tags.has(tag)) tags.set(tag, []);
      tags.get(tag).push(note);
    }
  }
  return [...tags].sort(([a], [b]) => a.localeCompare(b));
}

// The words around the first place a tag is in a note, with every tag in them marked.
export function preview({ title, text }, tag) {
  const isIt = (match) => plain(match[0]) === tag;
  const words = tagsIn(text).some(isIt) ? text : title;
  const { index, 0: { length } } = tagsIn(words).find(isIt);
  const lineStart = words.lastIndexOf('\n', index) + 1;
  const nextLine = words.indexOf('\n', index);
  const lineEnd = nextLine < 0 ? words.length : nextLine;
  let start = Math.max(lineStart, index - BEFORE);
  let end = Math.min(lineEnd, index + length + AFTER);
  if (start > lineStart) { // never half a word
    while (start < index && !/\s/.test(words[start - 1])) start += 1;
  }
  if (end < lineEnd) {
    while (end > index + length && !/\s/.test(words[end])) end -= 1;
  }
  const parts = [start > lineStart ? '…' : ''];
  let at = start;
  for (const match of tagsIn(words)) {
    const to = match.index + match[0].length;
    if (match.index < start || to > end) continue;
    parts.push(words.slice(at, match.index), el('mark', {}, match[0]));
    at = to;
  }
  parts.push(words.slice(at, end).trimEnd(), end < lineEnd ? '…' : '');
  return parts;
}
