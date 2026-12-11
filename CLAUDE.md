# אהלי קדם – הקשר לעבודה על הפרויקט

The owner of this repository (ידידיה, GitHub `YC-6699`) writes in Hebrew; answer in Hebrew. Deliver working builds, not code explanations. The project began as a fork of `a0556765100-dotcom/ohalei-kedem-search` (with permission).

**The program is general software, not one person's tool.** Nothing in it may depend on one computer: no fixed paths, no user names, no private folder names. Every place the program reads from is chosen by the user in the program and kept in its settings.

**The program's name is defined once, in `app.json`** (`name` Hebrew, `nameEn` English, `site`). Never write the name in code or UI text: in `reader/` and `ui/` write `@@APP_NAME@@` / `@@APP_NAME_EN@@` / `@@APP_SITE@@` / `@@APP_SITE_SHORT@@` (filled in at build time), in Rust use `env!("OK_APP_NAME")`. After changing `app.json` run `node scripts/apply-name.mjs` (updates `src-tauri/tauri.conf.json`) and commit. Internal ids are NOT the name and must never change, or users lose their settings: `identifier` (`org.aholeikedem.search`), `mainBinaryName`, the crate name, the `ohalei-kedem*` localStorage / IndexedDB keys. Changing `nameEn` changes the Windows installation folder and uninstall entry: when you change it, add the old English name to `formerNamesEn`, and the installer (`src-tauri/windows/installer-hooks.nsh`, generated) silently uninstalls a copy installed under that name, keeping the settings. `scripts/test-installer.ps1` (run in build.yml) checks this on Windows.

## What this is
A Windows desktop app (Tauri 2) for Torah study and research, with two windows:
1. **main – the reader "אהלי קדם"** (built from `reader/` into `ui/public/index.html`, ~2.8MB single page): library tree by categories (סדר הדורות / על התורה style) or by folders, מקראות גדולות view, commentaries and Otzaria links, toolbars, search in books, notebook, bookmarks, duplicates tool, Ctrl+K quick open.
2. **search – full-text search in files** (`ui/search.html` + `ui/src/*`): Tantivy index over Word/PDF/TXT/RTF/ODT, Hebrew-aware (niqqud, prefixes ו ה ב כ ל מ ש, AND/OR/NOT, NEAR), preview with pdf.js / docx-preview, open in Word, reveal in folder, Excel/CSV export, optional Windows OCR. A result can be opened in the reader ("📖 בקורא").

No books are shipped inside the program. The library is the user's own folders, and optionally an installed Otzaria library (folder + `.db`, SQLite with zstd + dictionary).
The program must NEVER modify, move or delete the user's files. Duplicates are hidden only inside the program; the user's own texts win over Otzaria's.

## Layout
- `crates/okcore` – Rust engine: `engine.rs` (index, watcher, history), `extract.rs` (text from all formats), `hebrew.rs`, `query.rs`, `snippet.rs`, `ocr.rs`, `platform.rs` (open/reveal/Word), `fsx.rs` (directory listing + byte ranges for the reader), `otzdb.rs` (Otzaria db), `corpus.rs` (the reader's fast library search: a Tantivy index of the lines of the library's text books, in `<data>/corpus` + `corpus.sqlite`; it keeps only each line's place in the book and returns candidate lines, the reader re-checks them with its own matcher), `otzlinks.rs`, `api.rs` (single `call(cmd,args)` dispatcher).
- `src-tauri` – window glue: commands `call`, `read_bytes`, `open_search`, `open_in_reader`, `update_check`, `update_install`.
- `crates/devserver` – the same API over HTTP for testing in a normal browser: `cargo run --release -p devserver -- <datadir> ui/dist 8791`, then `http://127.0.0.1:8791/index.html?desk=1` (reader) or `/search.html`.
- `reader/` – the reader's sources: `shell.html` (page + CSS), `src/NN-name.js` (the program, joined in the order of the numbers into ONE script, so all files share one scope; `99-start.js` runs last), `vendor/` (pdf.js, the Otzaria db worker). `node reader/build.mjs` writes `ui/public/index.html`; it runs by itself before `npm run build` / `npm run dev` in `ui/`. The built page is not kept in git: never edit it.
  - Many later files replace functions of earlier ones (`name = function…`, keeping the old one as `name0`). When changing a function, search all of `reader/src` for its name first.
  - `29-library-roots.js` – the library places (`FX.dirs` = the user's folders, `FIXED` = the optional Otzaria places), the welcome/setup screen `fxSetup`. `33-desktop.js` – the desktop bridge `DESK` (File System Access API shims over `fs_list`/`fs_stat`/`read_bytes`, the request queue that serves clicks before background reading) and the desktop versions of the places functions. `36-pdf-viewer.js` – PDF pages in the reader. `37-updates.js` – the update notice and panel. `40-fast-search.js` – sends the library's books to `corpus_sync` after each scan and uses `corpus_search` in `runCorpusSearch` (`13-search-engine.js`); books not in the index (Word, PDF, text without headings, changed since indexing) are still read in the page. `42-export-book.js` – the book menu's "ייצוא הספר לקובץ": saves any book (also from a pack or an Otzaria db, which are not files) as Word, plain text, or the tagged text.
  - Look: `00-icons.js` (`ICON(name)`, one set of thin line icons; no emoji anywhere in the UI, the owner wants a clean, quiet look), `38-design.js` + `reader/design.css` (one top row with logo, back/forward, tabs, go-to box and the window's own buttons — the main window has no system title bar, `decorations: false`; the side bar; the themes `clear`, `light` (parchment), `sepia`, `slate`, `dark`, `brown`, `navy`). The search window follows the reader's theme (`ohalei-kedem`.theme in localStorage). `39-settings.js` – the settings window (a large window with a side bar of sections; every setting is a row in `setSections()`; `openView`/`openLibSettings`/`openSettings5` all open it). `@@APP_VERSION@@` is filled from `src-tauri/tauri.conf.json` at build time.
- Reader settings live in the webview's localStorage/IndexedDB; library folders in `localStorage['ok-desk-extra']` (paths), Otzaria places in `ok-desk-fixed` (`''` = removed by the user).
- `ui/e2e` – Playwright tests against the devserver (`cd ui && npm run build && npm run e2e`; set `OK_E2E_CHANNEL=chrome` to use an installed Chrome).

## Responsiveness rules (learned the hard way)
- Never write to disk while holding a lock that IPC requests share (`guard.rs` writes the note after releasing it). Plain byte reads (`read_bytes`, `fs_walk`, `fs_heads`) are not guarded.
- Engine background threads run below normal priority (`platform::background_thread`).
- The reader's background work must go through `DESK`'s queue (max 3 background requests; 1 while the user is active) and call `bgPause()` between items.
- The search window reads files via `read_bytes` (`api.js readBytes`), not the asset protocol.

## Build, release, update
- `.github/workflows/build.yml` – every push / pull request: engine tests, browser tests, a Windows build with an (unsigned) installer, and `scripts/test-installer.ps1`. Nothing is published.
- `.github/workflows/release.yml` – started by hand only (Actions → release → Run workflow → version + notes). Sets the version (`scripts/set-version.mjs`), builds and signs the NSIS installer, and publishes release `v<version>` with the installer and `latest.json` (`scripts/release-files.mjs`).
- In-app update: `tauri-plugin-updater` reads `releases/latest/download/latest.json` of this repository (`src-tauri/tauri.conf.json` → `plugins.updater`). The public key is in that file; the private key is the repository secret `TAURI_SIGNING_PRIVATE_KEY` (no password). If the key is ever replaced, installed copies can no longer update, so never regenerate it.
- Keep `identifier` unchanged so installs keep their settings. `productName` comes from `app.json` (see above).
- Local installer for a quick check: `build.ps1` (unsigned for updates, see README).
- Test before pushing: `cargo test -p okcore`, `cd ui && npm run build && npm run e2e`.
