# Journal

A private journal that runs on iPhone as a Home Screen web app.

**Status:** only the foundation exists. The app opens to a single page with its name on the default background, and works offline. Nothing can be written or saved yet. Still to decide: the app's name, its icon, what the home page shows and what a journal entry holds. "Journal" is a working name. The app isn't published yet, and has no address.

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

The app has no online home yet. Setting one up (a public GitHub repo, served by GitHub Pages from the root of `main`) needs the user's go-ahead and a settled name, because the address can't change afterwards without losing what was written.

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
- `css/tailwind.css`: Tailwind source, with the theme colors and custom utilities. Edit this one.
- `css/styles.css`: generated. Never edit it by hand.
- `scripts/build-css.sh`: builds the CSS. It downloads Tailwind into the gitignored `.tools/` folder the first time.
- `sw.js`: offline support. Add every new app file to `APP_FILES`, or it may be missing offline.
- `manifest.webmanifest`: Home Screen name. There is no icon yet; add `icons/` and list them here and in `index.html` when it is chosen.
- `vendor/open-sans/`: the font for all text (`font-sans`, the default) in light, medium and bold, with its license

Rules:

- Run `scripts/build-css.sh` after changing any class name or `css/tailwind.css`, and commit the result. Without this, new styles silently don't appear.
- Write class names out in full in `index.html` or `js/`. Tailwind can't find names assembled from pieces, such as `bg-${color}-500`. If classes go anywhere else, add an `@source` line.
- Put shared colors in `@theme`. The app is dark Prussian blue with a wall paint texture, and looks the same in light and dark mode, so colors are single values, not `light-dark()` pairs. Always use the theme colors, never a fixed one.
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

## iPhone limits

- Reminders need push notifications sent from a server, which this app doesn't have. Suggest an iPhone Reminders alert instead.
- iOS may keep the old icon after an icon change until the app is re-added. Settle the icon before writing starts.

## Design basics

- The background never moves. Only the text scrolls, over it, on every page (`paint-behind`; pages in a dialog scroll inside it, so `bg-paint` already stays still there).
- Keep the whole app as simple and clean as possible. Show only what is needed at that moment, with few words, few options and no pop-ups on top of pop-ups. Before adding anything, look for something to leave out.
- Design for a phone held in one hand. Keep content clear of the screen cutout and home bar with `env(safe-area-inset-*)` (`p-safe`, `pb-safe`).
- Writing must be quick to start: few taps, large targets (at least 44px).
- Allow the phone's autocorrect, spell check and capitals wherever words are typed. Only dates and times turn autocorrect off.
- Keep input text at 16px or larger, or iOS zooms in. Keep contrast readable. The look is the same in light and dark mode.
- All text (menus, buttons, labels, headings and entries) uses one font and thickness: Open Sans Light (300). Don't set a font or weight on anything.
- Capitalize the first letter of every word in titles ("Past Entries"). Keep what the person typed as typed.
- No button shapes, bubbles, pills or circles. Everything tappable is plain text: actions are underlined, list items are plain rows, and anything that opens a list has a down arrow instead of an underline. Only typing spaces have a box, except the journal itself, which is written straight onto the page. Dates and times are faded, underlined text that is typed over, with no picker (`plain-field`). Keep the tap area at least 44px high.
- The app doesn't diagnose or give medical advice.

## Before you push

1. Run `scripts/build-css.sh`, so the committed CSS is current.
2. Open the app in a preview at phone size and use what you changed, in light and dark mode.
3. Check the browser console for errors.
4. If you touched storage, check that existing entries survive a reload and any migration.
5. If you added files, check that the app still opens offline.
6. Check the staged diff and commit message against the global rule above.

Keep this file up to date as decisions are made, including the status above.
