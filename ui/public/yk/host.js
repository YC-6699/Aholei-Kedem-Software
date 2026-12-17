/* The bridge between this page and the program around it (reader/src/71-yk.js gives window.YKHOST to the frame).
   All data goes to the engine (crates/okcore/src/yk.rs): the masechtot come from the installed library, and the
   user's own files – corrections, explanations, translations, pictures, models – live in the program's data folder.
   Paths are as in the original tool: "app/data/masechtot/36.html", "user/notes/36.json". */
const Host = (() => {
  const P = (() => { try { return window.parent !== window && window.parent.YKHOST || null; } catch (e) { return null; } })();
  /** @type {Engine.Call} */
  const call = (cmd, args) => P ? P.call(cmd, args || {}) : Promise.reject(new Error('הכלי פועל רק בתוך התוכנה'));
  let rootDir = '', lock = null;
  return {
    inApp: true,
    settings: () => P ? P.settings() : {},
    saveSettings: s => { if (P) P.saveSettings(s); },
    openSettings: () => { if (P) P.openSettings(); },
    openMikdash: () => { if (P && P.openMikdash) P.openMikdash(); },
    removeModel: name => call('yk_remove_model', { name }).catch(() => false),
    openLibrary: () => { if (P) P.openLibrary(); },
    confirm: (msg, ok) => P ? P.confirm(msg, ok) : Promise.resolve(false),
    started: () => { if (P) P.started(); },
    // the fonts and the colours of the program's theme (the tool's own night mode keeps its colours)
    look(root, dark) { if (P) P.look(root, dark); },
    async index() {
      try { const ix = await call('yk_index'); rootDir = ix.root || ''; return ix; } catch (e) { return null; }
    },
    // a file of the tool's folder (a picture, a video, a model) for showing inside the page
    url(rel) {
      const win = rootDir.includes('\\');
      return P.fileUrl(rootDir + (win ? '\\' : '/') + (win ? rel.replace(/\//g, '\\') : rel));
    },
    read: rel => call('yk_read', { rel, ribi: !!(P && P.settings().ribi) }),
    async readJSON(rel, dflt) {
      const t = await this.read(rel).catch(() => null);
      if (t == null || t === '') return dflt;
      try { return JSON.parse(t); } catch (e) { return dflt; }
    },
    write: (rel, text) => call('yk_write', { rel, text }),
    writeJSON(rel, obj) { return this.write(rel, JSON.stringify(obj, null, 1)); },
    writeBase64: (rel, b64) => call('yk_write_b64', { rel, b64 }),
    exists: rel => call('yk_exists', { rel }).catch(() => false),
    // the Temple models of the tool מודל בית המקדש that are installed and in use, newest version: [{id, name, url}]
    mikdash: () => P && P.mikdash ? P.mikdash() : Promise.resolve([]),
    list: rel => call('yk_list', { rel }).catch(() => []),
    removeMedia: rel => call('yk_remove_media', { rel }).catch(() => false),
    // pictures and videos chosen by the user are copied into the tool's media folder
    async pickMedia() {
      const paths = await P.pickMedia();
      return paths && paths.length ? call('yk_add_media', { paths }) : null;
    },
    search: o => call('yk_search', { ...o, ribi: !!P.settings().ribi }),
    openMeasures: () => { if (P) P.openMeasures(); },
    darkTheme: () => !!(P && P.darkTheme()),
    // full screen is asked of the program: its window goes full screen with only this page on it
    fullscreen: on => P ? P.fullscreen(on) : Promise.resolve(false),
    async keepAwake(on) {
      try {
        if (on && 'wakeLock' in navigator) { if (!lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } }
        else if (!on && lock) { const l = lock; lock = null; await l.release(); }
      } catch (e) {}
      return on;
    },
    // the name of the place, for the program's tab
    setTitle: t => { if (P) P.title(t); return Promise.resolve(true); },
  };
})();
// the screen lock is released by the browser when the page is hidden: ask again when it is shown
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && typeof applyWake === 'function') applyWake(); });
