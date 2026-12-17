// Talks to the engine: inside the desktop app through Tauri, in development through the HTTP dev server.

export const isApp = typeof window !== 'undefined' && !!window.__TAURI_INTERNALS__;
let core = null;
async function tauriCore() {
  if (!core) core = await import('@tauri-apps/api/core');
  return core;
}

/**
 * A call of the engine, held to the contract made from the engine's own types (ui/types/engine.d.ts).
 * @template {keyof Engine.Commands} K
 * @param {K} cmd
 * @param {Engine.Commands[K]['args']} [args]
 * @returns {Promise<Engine.Commands[K]['answer']>}
 */
export async function call(cmd, args = {}) {
  if (isApp) {
    const { invoke } = await tauriCore();
    return invoke('call', { cmd, args });
  }
  const r = await fetch('/api/' + cmd, { method: 'POST', body: JSON.stringify(args) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'שגיאה');
  return j;
}

/** part of a file, read by the program itself (works for every file in the folders, with any name) */
export async function readBytes(path, start, end) {
  if (isApp) {
    const { invoke } = await tauriCore();
    const r = await invoke('read_bytes', { path, start, end });
    return r instanceof ArrayBuffer ? r : new Uint8Array(r).buffer;
  }
  if (end <= start) return new ArrayBuffer(0);
  const r = await fetch('/file?path=' + encodeURIComponent(path), { headers: { Range: `bytes=${start}-${end - 1}` } });
  return r.arrayBuffer();
}

/** the whole file (small files), or null when it is too big to read at once */
export async function readFile(path, max = 64 * 1024 * 1024) {
  const st = await call('fs_stat', { path });
  if (!st.exists) throw new Error('הקובץ לא נמצא');
  if (st.size > max) return null;
  return readBytes(path, 0, st.size);
}

/** a URL the viewer can read the file from (supports partial reads, for big PDFs) */
export async function fileUrl(path) {
  if (isApp) {
    const { convertFileSrc } = await tauriCore();
    return convertFileSrc(path);
  }
  return '/file?path=' + encodeURIComponent(path);
}

export async function pickFolder() {
  if (isApp) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    return await open({ directory: true, multiple: false, title: 'בחירת תיקייה לחיפוש' });
  }
  return prompt('נתיב התיקייה:');
}

export async function pickSaveFile(defName) {
  if (isApp) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    return await save({ defaultPath: defName, filters: [{ name: 'Excel', extensions: ['xlsx'] }, { name: 'CSV', extensions: ['csv'] }] });
  }
  return prompt('שמירה בשם:', '/tmp/' + defName);
}
