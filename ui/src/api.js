// Talks to the engine: inside the desktop app through Tauri, in development through the HTTP dev server.

export const isApp = typeof window !== 'undefined' && !!window.__TAURI_INTERNALS__;
let core = null;
async function tauriCore() {
  if (!core) core = await import('@tauri-apps/api/core');
  return core;
}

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
