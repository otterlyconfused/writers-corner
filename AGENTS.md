# Writer's Corner

A private writing app that runs on iPhone as a Home Screen web app. It is for journaling, and just as much for planning and writing short stories and books, so plan for long pieces of writing and not only short entries.

**Status:** the home page shows the app's name and a menu button in the top right corner, which opens a drop-down menu (`js/menu.js`) with exactly five items: Journaling, Rant Space, Writing Projects, Writing Notes and Settings. They don't open anything yet. Tapping anywhere else closes the menu. The app works offline. Nothing can be written or saved yet. Still to decide: its icon, the rest of its look, what else the home page shows, what each of the four writing places is like, and what Settings can change. The name, Writer's Corner, is settled and is always shown at the top of the home page. The app isn't published yet, and has no address.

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

The app has no online home yet. Setting one up (a public GitHub repo, served by GitHub Pages from the root of `main`) needs the user's go-ahead, because the address can't change afterwards without losing what was written.

Once it has one: **never push unless the user explicitly tells you to publish.** Pushing to `main` publishes the app within a few minutes. Approving a design, or saying a change looks good, is not a request to publish. One request covers only what is ready at that moment, not later changes.

You have standing permission to commit to `main` locally. Don't ask, and don't use branches or pull requests unless there is a real reason to.

- Show changes in the local preview, and say they are not published yet.
- When told to publish, push only working, checked changes. All waiting commits go out together, so say what is included.
- Commit each finished change with a short, plain message. Pull before starting if the remote is ahead.
- After pushing, confirm the deployment succeeded (`gh api 'repos/{owner}/{repo}/pages/builds/latest'`), then say the update is ready: close the app fully and reopen it.
- Never force-push or rewrite history unless the user approves it, for example to remove private information. To undo something, make a new commit that reverts it.

## Technical setup

Plain HTML and JavaScript modules, styled with Tailwind CSS v4. There is no package manager or framework, and Node is not needed. The only build step is the CSS. GitHub Pages will serve the repo root and build nothing itself, so the generated CSS is committed. To preview, serve the repo root with any static file server.

- `index.html`, `css/`, `js/`: the app
- `css/tailwind.css`: Tailwind source and custom utilities. Edit this one.
- `css/styles.css`: generated. Never edit it by hand.
- `scripts/build-css.sh`: builds the CSS. It downloads Tailwind into the gitignored `.tools/` folder the first time.
- `images/linen.webp`: the background, drawn thread by thread by `scripts/make-linen.py` (needs Python with numpy and Pillow, only to redraw it). It repeats, so its edges must match.
- `sw.js`: offline support. Add every new app file to `APP_FILES`, or it may be missing offline.
- `manifest.webmanifest`: Home Screen name. There is no icon yet; add `icons/` and list them here and in `index.html` when it is chosen.

Rules:

- Run `scripts/build-css.sh` after changing any class name or `css/tailwind.css`, and commit the result. Without this, new styles silently don't appear.
- Write class names out in full in `index.html` or `js/`. Tailwind can't find names assembled from pieces, such as `bg-${color}-500`. If classes go anywhere else, add an `@source` line.
- Once colors and fonts are chosen, put them in `@theme` and always use them from there, never a fixed value.
- Use relative URLs (`js/app.js`, not `/js/app.js`). The live app will be in a subfolder.
- Libraries are fine when they save real work. Save a copy in `vendor/`; never load from a CDN.
- Only Safari on current iOS matters, so use modern web features freely.
- Safari and Chrome differ, and a Chrome preview hides it. Check anything that moves or is measured in WebKit too. One known case: Safari doesn't slide a dialog as it closes, so the slide has to finish before the dialog is closed.

## App data

Nothing is stored yet. When it is, entries will exist only on the phone, in IndexedDB. There is no server copy, so losing data is the worst bug this app can have.

- Nothing personal leaves the phone: no analytics, trackers or outside requests.
- Describe the data format at the top of the file that opens the database (`js/db.js`).
- Once there are real entries, every IndexedDB schema change needs a version bump and a migration that keeps existing data. Never delete or recreate a store to fix a problem.
- Call `navigator.storage.persist()` when storage is first used.
- Build a backup, and a way to restore it, along with the first thing that is saved. Every new kind of data must be included in both, and older backups must keep importing.
- Deleting the Home Screen icon deletes the data, and Safari's data is separate from the Home Screen app's. Never suggest removing and re-adding the app without a backup first.
- Once the app is published, don't change the live URL or rename the repo, because the data is tied to that address.
- Store timestamps in a way that keeps the local date and time of the entry, so travel and clock changes don't move entries to another day.
- Keep an unsaved draft, so closing the app never loses what was being written.
- The phone comes first. Writing on a computer too is wanted later, so give everything saved a permanent unique ID and a last-changed time, which syncing would need. Don't build syncing or accounts until asked.

## iPhone limits

- Reminders need push notifications sent from a server, which this app doesn't have. Suggest an iPhone Reminders alert instead.
- iOS may keep the old icon after an icon change until the app is re-added. Settle the icon before writing starts.

## Design basics

The background is a very faded linen beige that looks like real woven cloth, which stays still while the page scrolls (`bg-surface` with `linen-behind`). The rest of the look is not designed yet: the black text, the font and the style of the menu are stand-ins. Design it from scratch with the user. Don't bring in the look, wording or features of any other app. Record choices here as they are made.

Chosen so far:

- Minimal, everywhere: short, quiet lists and few words. Drop-downs have a little arrow right next to the name, start closed, and any number can be open at once.
- The background never moves. On every page, only the text scrolls, over it.
- Writing goes straight onto the background. No boxes, bubbles, borders or fills around anything that is typed in, or around lists and menus. The one exception is the choices in Settings: each is a tiny, see-through bubble that looks like clear glass, very soft and low in contrast. The color choices are not glass, only plain, flat dots.

These are only what any iPhone app needs:

- Keep content clear of the screen cutout and home bar with `env(safe-area-inset-*)` (`p-safe`).
- Keep tap areas at least 44px high, and contrast readable.
- Keep input text at 16px or larger, or iOS zooms in.
- Allow the phone's autocorrect, spell check and capitals wherever words are typed.

## Before you push

1. Run `scripts/build-css.sh`, so the committed CSS is current.
2. Open the app in a preview at phone size and use what you changed, in light and dark mode.
3. Check the browser console for errors.
4. If you touched storage, check that existing entries survive a reload and any migration.
5. If you added files, check that the app still opens offline.
6. Check the staged diff and commit message against the global rule above.

Keep this file up to date as decisions are made, including the status above.
