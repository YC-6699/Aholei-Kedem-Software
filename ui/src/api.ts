// Talks to the engine: inside the desktop app through Tauri, in development through the HTTP dev server.

export const isApp = typeof window !== 'undefined' && !!window.__TAURI_INTERNALS__;
let core: typeof import('@tauri-apps/api/core') | null = null;
async function tauriCore() {
  if (!core) core = await import('@tauri-apps/api/core');
  return core;
}

/** A call of the engine, held to the contract made from the engine's own types (ui/types/engine.d.ts). */
export async function call<K extends keyof Engine.Commands>(cmd: K, args?: Engine.Commands[K]['args']): Promise<Engine.Commands[K]['answer']> {
  const a = args === undefined ? {} : args;
  if (isApp) {
    const { invoke } = await tauriCore();
    return invoke<Engine.Commands[K]['answer']>('call', { cmd, args: a });
  }
  const r = await fetch('/api/' + cmd, { method: 'POST', body: JSON.stringify(a) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'שגיאה');
  return j;
}

/** part of a file, read by the program itself (works for every file in the folders, with any name) */
export async function readBytes(path: string, start: number, end: number): Promise<ArrayBuffer> {
  if (isApp) {
    const { invoke } = await tauriCore();
    const r = await invoke<ArrayBuffer | number[]>('read_bytes', { path, start, end });
    return r instanceof ArrayBuffer ? r : new Uint8Array(r).buffer;
  }
  if (end <= start) return new ArrayBuffer(0);
  const r = await fetch('/file?path=' + encodeURIComponent(path), { headers: { Range: `bytes=${start}-${end - 1}` } });
  return r.arrayBuffer();
}

/** how long a file is; a path with no file at it is an error the user reads */
export async function fileSize(path: string): Promise<number> {
  const st = await call('fs_stat', { path });
  if (!st.exists || st.size === undefined) throw new Error('הקובץ לא נמצא');
  return st.size;
}

/** the whole file (small files), or null when it is too big to read at once */
export async function readFile(path: string, max = 64 * 1024 * 1024): Promise<ArrayBuffer | null> {
  const size = await fileSize(path);
  if (size > max) return null;
  return readBytes(path, 0, size);
}

export async function pickFolder(): Promise<string | null> {
  if (isApp) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    return await open({ directory: true, multiple: false, title: 'בחירת תיקייה לחיפוש' });
  }
  return prompt('נתיב התיקייה:');
}

export async function pickSaveFile(defName: string): Promise<string | null> {
  if (isApp) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    return await save({ defaultPath: defName, filters: [{ name: 'Excel', extensions: ['xlsx'] }, { name: 'CSV', extensions: ['csv'] }] });
  }
  return prompt('שמירה בשם:', '/tmp/' + defName);
}
