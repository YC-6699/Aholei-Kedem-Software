# אהלי קדם – הקשר לעבודה על הפרויקט

The user (ישי) writes in Hebrew; answer in Hebrew. He is not a programmer: deliver working builds, not code explanations.

## What this is
A Windows desktop app (Tauri 2) with two windows:
1. **main – the reader "אהלי קדם"** (`ui/public/index.html`, ~2.8MB single page): library tree by categories (סדר הדורות / על התורה style) or by folders, מקראות גדולות view, commentaries and Otzaria links, toolbars, search in books, notebook, bookmarks, duplicates tool, Ctrl+K quick open.
2. **search – full-text search in files** (`ui/search.html` + `ui/src/*`): Tantivy index over Word/PDF/TXT/RTF/ODT, Hebrew-aware (niqqud, prefixes ו ה ב כ ל מ ש, AND/OR/NOT, NEAR), preview with pdf.js / docx-preview, open in Word, reveal in folder, Excel/CSV export, optional Windows OCR. A result can be opened in the reader ("📖 בקורא").

## Fixed library (user's Windows paths)
- `C:\Users\ישי\Documents\מכון תורת הגאונים` (keep its own folder order, never re-categorize)
- `C:\Users\ישי\Documents\ספרי גאונים וראשונים`
- `C:\Users\ישי\Documents\תוכנת אהלי קדם` (inbox subfolder `קבצים חדשים`, auto-synced)
- Otzaria: `C:\Otzaria\otzaria_latest` and `C:\Users\ישי\Desktop\otzarya-unofficial-books.db` (SQLite, zstd + dictionary)
The program must NEVER modify, move or delete the user's files. Duplicates are hidden only inside the program; user's own texts win over Otzaria's.

## Layout
- `crates/okcore` – Rust engine: `engine.rs` (index, watcher, history), `extract.rs` (text from all formats), `hebrew.rs`, `query.rs`, `snippet.rs`, `ocr.rs`, `platform.rs` (open/reveal/Word), `fsx.rs` (directory listing + byte ranges for the reader), `otzdb.rs` (Otzaria db), `api.rs` (single `call(cmd,args)` dispatcher).
- `src-tauri` – window glue: commands `call`, `read_bytes`, `open_search`, `open_in_reader`.
- `crates/devserver` – the same API over HTTP for testing in a normal browser: `cargo run --release -p devserver -- <datadir> ui/dist 8791`, then `http://127.0.0.1:8791/index.html?desk=1` (reader) or `/search.html`.
- `reader/` – the reader's sources: `orig.html` + `app.js` are the user's original program; `tools/patch.py` applies all changes (`newcode*.js`; `newcode4.js` = desktop bridge `DESK`: File System Access API shims over `fs_list`/`fs_stat`/`read_bytes`, fixed paths without permission prompts, original-file / folder buttons, and a request queue that serves the user's clicks before background reading; `newcode6.js` = PDF page viewer in the reader (mode `pdf`, hash `pg=`), background jobs pause during user input (`bgPause`), cached `norm`/`corpBooks`). **Edit `reader/tools/*`, then run `reader/build-reader.sh`** (writes `ui/public/index.html`). Do not hand-edit `ui/public/index.html`.
- Reader settings live in the webview's localStorage/IndexedDB; fixed-path overrides in `localStorage['ok-desk-fixed']`, extra folders in `ok-desk-extra`.

## Responsiveness rules (learned the hard way)
- Never write to disk while holding a lock that IPC requests share (`guard.rs` writes the note after releasing it). Plain byte reads (`read_bytes`, `fs_walk`, `fs_heads`) are not guarded.
- Engine background threads run below normal priority (`platform::background_thread`).
- The reader's background work must go through `DESK`'s queue (max 3 background requests; 1 while the user is active) and call `bgPause()` between items.
- The search window reads files via `read_bytes` (`api.js readBytes`), not the asset protocol.

## Build & release
Builds run on GitHub Actions (`.github/workflows/build.yml`, windows-latest) → every push to `main` publishes a release (tag `v1.1.<run>`) with `.msi` and `-setup.exe`. For a bigger change bump the version in `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `ui/package.json` and the tag prefix in the workflow. Keep `productName`/`identifier` unchanged so installs upgrade in place. Local build: `build.ps1` (see README).
Test before pushing: `cargo test -p okcore`, `cd ui && npm run build`, and a Playwright run against the devserver.
