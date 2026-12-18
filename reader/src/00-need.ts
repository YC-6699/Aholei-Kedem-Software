/* What is surely there: an element the program itself has just drawn, a row found by a number the program wrote.
   A part written in TypeScript says so with `need(…)` where the type alone cannot know it; if it ever is not there,
   the program stops at that place with a message that names it, instead of failing somewhere later. */
function need<T>(v: T | null | undefined, what = 'a value'): T {
  if (v == null) throw new Error('missing: ' + what);
  return v;
}
