# Writer's Corner

A private writing app that runs on iPhone as a Home Screen web app. It is for journaling, and just as much for planning and writing short stories and books, so plan for long pieces of writing and not only short entries.

**Status:** the home page shows the app's name at the top, centered, and, under it, exactly five wide glass buttons, all the same width, one under the other: Journaling, Rant Space, Writing Projects, Writing Notes and Settings. Settings (`js/settings.js`) changes how the whole app looks: background, texture (linen, painted wall or off), text color (all six on every background; until one is picked, black or white, whichever is easier to read), with Any Color under the dots of both, which opens the phone's own color picker, font, text size, thickness, line spacing and character spacing. Choices apply as soon as they are tapped and are remembered. Each of the four writing places (`js/pages.js`) has a Page Settings button on its list with all the same choices, for that whole place. Every single page in it, also inside folders, has one too, which changes only that page. What isn't changed on a page follows its place, and what isn't changed there follows the main Settings. Use Journaling Settings (or the name of the place) undoes a page's own changes, and Use Main Settings those of a place. The menu is the same, in the same order, everywhere. Each writing place (`js/place.js`) opens to a list: two glass buttons, New Page and New Folder, only at the top, then its folders, then its pages. When there are folders, the buttons ask which one the new thing goes in. A folder is its name with a thin line over and under it, the number of pages in it on the right, and no arrow. Tapping it drops down the pages and folders inside, and any number can be open. Holding a folder or page and letting go renames it, with Delete under the name. Deleting puts it, and everything in it, in Recently Deleted at the end of that place's list, which is only there when it isn't empty. Tapping something in it offers Put Back and Delete Forever, and swiping it to the left brings up Delete. Clear All empties that place's Recently Deleted. All of them ask first. After 30 days it is gone for good. Holding and dragging it moves it, in any order and into or out of folders (`js/holding.js`). Writing Notes is different. Its list has four buttons on one line, New Page, New Folder, Tags and Grid Layout, whose words get smaller until they fit, and they never ask where. Folders have an outlined folder icon and a small arrow, and one thin line separates them from the loose notes. There is a thin line between the notes too. Tapping a folder drops it down, but an empty one opens as a page of its own with the same buttons, except Tags, and the arrow opens any folder that way. New things go in the folder whose page is open. Grid Layout (`js/grid.js`) shows notes and folders as tiles, one folder at a time, with a List Layout button and a toggle. In Viewing, a tap opens, and holding and dragging reorders, puts a tile in a folder, moves it out, or combines two notes. The note underneath keeps its title and place, the other goes under its words and is also kept in Recently Deleted, and an Undo button shows for a few seconds. In Writing, a tap types right in the tile. Tags (`js/tags.js`) are made by typing # and a word anywhere in a note of Writing Notes, such as #sunrise. The Tags page has a folder for each one, closed at first, with every note that has it: its title, and a short preview of the words around the first place the tag is. A tap drops them down, and the arrow opens the tag as a page of its own. Capitals don't matter, numbers alone aren't a tag, and nothing about tags is saved. New things go to the bottom of the list in Writing Projects and Writing Notes, and to the top in Journaling and Rant Space, where folders come first. Each page has a place for a title, and the list calls it by its title, or by its first words when there is none. In Journaling and Rant Space each page also saves and shows the date it was started. Swiping a page in a list to the left brings up Delete beside it (`js/swiping.js`), which asks first and puts it in Recently Deleted. Each page is a space to write in (`js/writing.js`). All four are typed in the same way, in paragraphs from the top. Starting a paragraph anywhere on the page was taken out on purpose; pages made that way show all their words in order. A tap away from the words closes the keyboard and does nothing else, except on a button (`js/keyboard.js`), so the check mark over the keyboard is never needed. Everything is saved, and a tap away from the password opens the app. Every paragraph starts with a small indent, as in a book. Safari forgets the indent of a line while it is typed in, so `indentAgain` in `js/writing.js` makes it draw them again after every change. Never take it out. At the top of every open page are Back, Add Photo and Page Settings, and under them, on the right, Select All, which selects all the words of the page, and small round buttons for bold, italics, underline, and one size smaller or bigger, for the selected words or what is typed next. They work without closing the keyboard. All of it stays there while the page scrolls, and the words go out of sight under it, never behind the buttons (`.stays` in `css/tailwind.css`). Opening Page Settings goes to the top of the page, and closing it goes back to the same spot. Add Photo (`js/photos.js`) adds one: the words go around a photo, and it can be dragged anywhere and resized from its corner. A tap on it offers Glass, Normal, Vintage and Delete, with rounded corners except on Vintage, which has an edge that looks torn, and Undo shows for a few seconds after Delete. One page can have many fonts: first in Page Settings is Selected Words (`js/words.js`), with the font, size and thickness, and bold, italics and underline, for the words that were selected when Page Settings was tapped. When none were, it isn't there (a menu for the next words was taken out on purpose). The letters after a number, as in 5th and 1st, are raised by themselves once the word is finished. Writing is saved as it is typed (`js/db.js`). Backup, at the end of Settings (`js/backup.js`), saves everything to a file and restores it. Password Protect, just before Backup (`js/lock.js`), is a toggle, off at first. Turned on, it asks for a password, a hint and an email, all faded words in empty spaces and indented under it, then shows a recovery code and opens Gmail with it written, because the app can't send anything itself. The app then locks when it opens and every time it is left: only its name and an Unlock button, together a little above the middle of the screen. Unlock has a thin outline, black on light backgrounds and white on dark ones. Unlock opens a pop-up that asks for the password. It has no button to open the app: the check mark over the number pad does it, by closing the pad. A password is only numbers, typed on the number pad, and shows as normal numbers, not dots. There is no Face ID, on purpose: web apps can only use it through a passkey, and nothing here may bring up passkeys or offers to save a password, so password fields are plain text fields. The hint shows after three wrong ones. Forgot Password takes the recovery code and lets a new password be made. The app works offline. Its icon is an old, weathered open book with a calligraphy pen lying upright along the fold, nib at the top, on the linen in the background color of the app. An icon that was already added can't change, so it has the color that was set when it was added. Still to decide: what else the home page shows. Font opens to categories, each a drop-down, with every font written in itself. The name, Writer's Corner, is settled and is always shown at the top of the home page. The app is published with GitHub Pages.

## Global rule: nothing personal or environment-specific in this repo

This repo will be public. It must never contain anything about the user or the computer it is built on. This applies to code, comments, docs, sample data, images, file names, commit messages, pull requests and issues.

- **Keep out:** names, usernames, emails, health details, real entries or exports, device models, operating system versions, installed tools, local file paths, account details, and descriptions of the user or their preferences.
- **Put it in `notes/` instead.** That folder is gitignored. Read `notes/context.md` at the start of every session if it exists, and record new facts of this kind there, not here.
- `.claude/` is also gitignored, because it holds local settings.
- Keep sample data in `notes/` only, never in the app's code. Make it obviously made up, and never base it on something the user told you.
- Before every commit, read the full staged diff and the commit message for anything on this list. Never use `git add -f` on an ignored file.
- If something slips through, tell the user plainly. A new commit doesn't remove it from the history.

## Working style

- Use plain language, and talk about what the app does, not how it is built.
- Make the technical decisions yourself. Ask only about design, wording, what to record and how it should behave, ideally one question at a time with a recommendation.
- Before building a new screen, describe it or show a quick mockup, then build it once it is approved.
- When something breaks, say what it means for the app and fix it.

## Git and publishing: publish only when told to

The app is online: a public GitHub repo, served by GitHub Pages from the root of `main`. The address can't change without losing what was written.

**Never push unless the user explicitly tells you to publish.** Pushing to `main` publishes the app within a few minutes. Approving a design, or saying a change looks good, is not a request to publish. One request covers only what is ready at that moment, not later changes.

You have standing permission to commit to `main` locally. Don't ask, and don't use branches or pull requests unless there is a real reason to.

- Show changes in the local preview, and say they are not published yet.
- When told to publish, push only working, checked changes. All waiting commits go out together, so say what is included.
- Commit each finished change with a short, plain message. Pull before starting if the remote is ahead.
- After pushing, confirm the deployment succeeded (`gh api 'repos/{owner}/{repo}/pages/builds/latest'`), then say the update is ready: close the app fully and reopen it.
- Never force-push or rewrite history unless the user approves it, for example to remove private information. To undo something, make a new commit that reverts it.

## Technical setup

Plain HTML and JavaScript modules, styled with Tailwind CSS v4. There is no package manager or framework, and Node is not needed. The only build step is the CSS. GitHub Pages serves the repo root and builds nothing itself, so the generated CSS is committed. To preview, serve the repo root with any static file server.

- `index.html`, `css/`, `js/`: the app
- `css/tailwind.css`: Tailwind source and custom utilities. Edit this one.
- `css/styles.css`: generated. Never edit it by hand.
- `scripts/build-css.sh`: builds the CSS. It downloads Tailwind into the gitignored `.tools/` folder the first time.
- `images/linen.webp`: the beige linen, drawn thread by thread by `scripts/make-linen.py`. `images/linen-light.webp` and `images/linen-dark.webp` are its threads on their own, for every other color, made by `scripts/match-linen.py`, which also works out how strong they must be. The scripts need Python with numpy and Pillow, and only to redraw the linen.
- `images/papyrus.webp`, `images/papyrus-pale.webp` and `images/papyrus-dark.webp`: the three papyrus backgrounds, one whole screen each, drawn by `scripts/make-papyrus.py`. They are glass buttons under the color dots in Background, and Texture doesn't change them. The top fades into the solid color behind the clock.
- `images/title.svg`: the app's name, drawn from the outlines of the Sacramento font (SIL Open Font License) with joins added at the apostrophe. The home page uses it as a mask, so it takes the text color.
- `vendor/`: the fonts, each with its license. Optima comes with the iPhone. `css/fonts.css` lists all but the first two, and `FONT_CATEGORIES` in `js/settings.js` puts them in categories: Serif, Sans Serif, Handwriting, Cursive, Calligraphy and Typewriter.
- `sw.js`: offline support. Add every new app file to `APP_FILES`, and fonts to `FONT_FILES`, or it may be missing offline.
- `manifest.webmanifest`: Home Screen name.
- `icons/`: the icon on every background color, made by `scripts/make-icons.py` from the drawing, `icons/icon.svg`. Run it after changing the drawing, a background or the manifest. Each has its own manifest next to it, because iPhones may take the icon from either. They are left out of `sw.js`, because they are only needed when the app is added. The script in `index.html` and `js/settings.js` point to the right ones, or to the closest one for a color picked with Any Color.

Rules:

- Run `scripts/build-css.sh` after changing any class name or `css/tailwind.css`, and commit the result. Without this, new styles silently don't appear.
- Write class names out in full in `index.html` or `js/`. Tailwind can't find names assembled from pieces, such as `bg-${color}-500`. If classes go anywhere else, add an `@source` line.
- The colors and fonts in `css/tailwind.css` are the starting look, and `js/settings.js` replaces them, so always use the theme colors, never a fixed one.
- Use relative URLs (`js/app.js`, not `/js/app.js`). The live app will be in a subfolder.
- Libraries are fine when they save real work. Save a copy in `vendor/`; never load from a CDN.
- Only Safari on current iOS matters, so use modern web features freely.
- Safari and Chrome differ, and a Chrome preview hides it. Check anything that moves or is measured in WebKit too. One known case: Safari doesn't slide a dialog as it closes, so the slide has to finish before the dialog is closed.

## App data

Writing exists only on the phone, in IndexedDB (described at the top of `js/db.js`). The look of the app and of each place is in `localStorage` (described at the top of `js/settings.js`), the look of a single page is in its own record, so it moves, is backed up and is deleted with it, and in `localStorage` is also the lock (`js/lock.js`), which is a lock on the door and doesn't scramble the writing. Photos are made smaller and kept in IndexedDB too, in a store of their own, never in `localStorage`. A picture no page shows is only deleted after 30 days, or right away with Delete Forever. Backups leave the lock out on purpose, so a forgotten password can't lock a restored copy. There is no server copy, so losing data is the worst bug this app can have.

- Nothing personal leaves the phone: no analytics, trackers or outside requests. The Content-Security-Policy in `index.html` enforces it. Never loosen it, and update its sha256 when the inline script changes.
- Keep the description of the data format at the top of `js/db.js` up to date.
- Once there are real entries, every IndexedDB schema change needs a version bump and a migration that keeps existing data. Never delete or recreate a store to fix a problem.
- Restoring never replaces or removes anything: a page that is different now is added next to it, and one in Recently Deleted comes back. Every new kind of data must be included in both, and older backups must keep importing.
- Never add the `apple-mobile-web-app-status-bar-style` tag. iPhones read it only when the app is added to the Home Screen, and `black-translucent` brings a blur that nothing in the page can remove.
- Deleting the Home Screen icon deletes the data, and Safari's data is separate from the Home Screen app's. Never suggest removing and re-adding the app without a backup first.
- Don't change the live URL or rename the repo, because the data is tied to that address.
- Store timestamps in a way that keeps the local date and time of the entry, so travel and clock changes don't move entries to another day.
- Unsaved changes are kept as drafts in `localStorage` when the app is left, so closing it never loses what was being written. If saving fails, the page says so.
- The phone comes first. Writing on a computer too is wanted later, so give everything saved a permanent unique ID and a last-changed time, which syncing would need. Don't build syncing or accounts until asked.

## iPhone limits

- Reminders need push notifications sent from a server, which this app doesn't have. Suggest an iPhone Reminders alert instead.
- The bar over the keyboard, with the arrows and the check mark, belongs to iOS. A web app can't remove it or change its look. Never make anything depend on the check mark.
- iOS may keep the old icon after an icon change until the app is re-added. Settle the icon before writing starts.

## Design basics

The app starts as very faded beige that looks like real woven linen, with black Open Sans Light text. The weave shows equally on every color. The app's name is thin handwriting in the text color. The small letters of each word are joined, even through the apostrophe. The W and the C stand on their own, and the two words are never joined. Design the rest with the user. Don't bring in the look, wording or features of any other app unless asked. Record choices here as they are made.

Chosen so far:

- Minimal, everywhere: short, quiet lists and few words. Drop-downs have a little arrow right next to the name, start closed, and any number can be open at once.
- The background never moves. On every page, only the text scrolls, over it, and stays sharp to the top, with no fade or blur. iPhones add a blur of their own unless `.top-strip` (`css/tailwind.css`) is there, also on the lock screen, so never remove, hide or thin it. The space behind the clock takes the strip's solid color; a texture there isn't possible.
- Movements are soft and smooth, but easy to see (`js/motion.js`): the old page slides out as the new one slides in, from the right going forward and from the left going back, and what is on it floats up one row after the other. Drop-downs and folders slide open and shut, and buttons give a little when pressed. They are left out when Reduce Motion is on, and nothing may ever wait for one.
- Every page has its own Page Settings button, including any page added later. The one exception is the grid, which follows the look of Writing Notes.
- Faded text must clearly look faded next to normal text, on every background (`faded` in `js/settings.js`).
- Each line in a list of settings is only a name and its arrow, not the current choice.
- Writing goes straight onto the background. No boxes, bubbles, borders or fills around anything that is typed in, or around lists and menus. Folders have a thin line over and under the name, except in Writing Notes, where the thin lines are between the notes. The tiles of its grid are soft glass, and a folder's tile has a line across the top with its title in it, in a color made from the background (`bandFor` in `js/settings.js`): brown on Beige, deeper on most others, lighter on the very dark ones, or a shade picked by hand (`band` in `BACKGROUNDS`). Tags in previews are underlined, never highlighted, in one color per background (`tag` in `BACKGROUNDS`), picked by hand and the same whatever the text color is. On a color picked with Any Color, tags are plain black or white, whichever is easier to read, and everything else that goes with a background is made from the color (`backgroundOf`). The password pop-up on the lock screen is a plain rounded card in the background's color. The one other exception is choices and buttons: each is a tiny, see-through bubble that looks like clear glass, very soft and low in contrast. The color choices are not glass, only plain, flat dots. The Glass look of a photo is like Apple's glass app icons, but as a bubble: the picture is solid and goes to the edge, with very round corners, a bright line along the top, a softer one along the bottom, a shine, and a soft shadow. Nothing shows through it, and it has no frame. The Vintage look, saved as `faded`, is solid too, with colors that look a little old, and has a very slight torn paper edge, always the same for the same photo.

These are only what any iPhone app needs:

- Keep content clear of the screen cutout and home bar with `env(safe-area-inset-*)` (`p-safe`).
- Keep tap areas at least 44px high, and contrast readable.
- Text can be as small as 12px. `maximum-scale=1` in `index.html` keeps iOS from zooming in when typing starts, and pinching still works, so don't remove it.
- Speech to text must work everywhere words are typed. The keyboard's microphone does this in ordinary text fields, so use a plain `textarea` wherever it is enough. Pages with photos, more than one look or raised letters need `js/flow.js`, an editable element that works the same way. Never replace or rewrite text while someone is typing or speaking a word, and save from the `input` event. Dictated words can change a moment after they appear.
- Allow the phone's autocorrect, spell check and capitals wherever words are typed.

## Before you push

1. Run `scripts/build-css.sh`, so the committed CSS is current.
2. Open the app in a preview at phone size and use what you changed, in light and dark mode.
3. Check the browser console for errors.
4. If you touched storage, check that existing entries survive a reload and any migration.
5. If you added files, check that the app still opens offline.
6. Check the staged diff and commit message against the global rule above.

Keep this file up to date as decisions are made, including the status above.
