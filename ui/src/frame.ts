// The files search lives inside the reader's window (no window of its own):
//   search.html?mode=pane  – the search and its results, in the reader's side panel
//   search.html?mode=view&path=…&q=…  – one file's preview, in a tab of the reader
// A frame talks to the engine through the reader's own connection (same origin), which always has the
// right to call it. This module is imported first, before api.ts looks for that connection.
export const MODE = new URLSearchParams(location.search).get('mode') || '';
export const HOST: Window | null = (() => { try { return window.parent !== window && window.parent.document ? window.parent : null; } catch (e) { return null; } })();
if (HOST && HOST.__TAURI_INTERNALS__) window.__TAURI_INTERNALS__ = HOST.__TAURI_INTERNALS__;
if (MODE) document.documentElement.dataset.mode = MODE;
