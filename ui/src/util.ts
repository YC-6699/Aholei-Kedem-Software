// Small things every part of the page needs.

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
/** a text as it is written inside HTML */
export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"]/g, (c) => ESC[c] ?? c);

/** what went wrong, as a text for the user: an error's message, or the thing itself (the engine answers with a text) */
export const errText = (e: unknown): string => String((e && typeof e === 'object' && 'message' in e && e.message) || e);

/** an element that is surely in the page: written in search.html, or drawn just before */
export function $<T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error('not in the page: ' + sel);
  return el;
}
export const $$ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T[] => [...root.querySelectorAll<T>(sel)];
