/* =====================================================================
   תיקיית קליטה – קבצים שנכנסים לתיקייה נקלטים ומאונדקסים לבד
   ===================================================================== */
const WATCH = { timer: null, sig: new Map(), busy: false };
async function folderSig(handle, prefix, out){ for await (const [name, h] of handle.entries()) { if (name.startsWith('.') || name.startsWith('~$')) continue; if (h.kind === 'directory') await folderSig(h, prefix + '/' + name, out); else if (SUPPORTED.test(name) || /\.xlsx$/i.test(name)) { try { const f = await h.getFile(); out.push(prefix + '/' + name + '|' + f.size + '|' + f.lastModified); } catch(e) {} } } return out; }
async function watchTick(){
  if (WATCH.busy || !LIB.ready || INDEX.building) return;
  WATCH.busy = true;
  try {
    let changed = false;
    for (const r of LIB.roots) {
      if (!r.handle || !(S.watch || []).includes(r.name)) continue;
      const sig = (await folderSig(r.handle, r.name, [])).sort().join('\n');
      if (WATCH.sig.has(r.name) && WATCH.sig.get(r.name) !== sig) changed = true;
      WATCH.sig.set(r.name, sig);
    }
    if (changed) {
      const before = new Set(LIB.files.map(f => f.path));
      CACHE.clear(); await scanLibrary(); afterScanQuiet();
      const added = LIB.files.filter(f => f.supported && !before.has(f.path));
      toast(added.length ? `נקלטו ${added.length} ספרים חדשים: ${added.slice(0, 3).map(f => f.title).join(', ')}${added.length > 3 ? '…' : ''}` : 'הספרייה עודכנה', 5000);
      if (INDEX.ready || S.autoIndex) buildIndex(true);
      if (ST.bookId == null && location.hash.length < 2) renderHome();
    }
  } catch(e) { console.warn('watch', e); }
  WATCH.busy = false;
}
function startWatch(){
  clearInterval(WATCH.timer); WATCH.sig.clear();
  if (!(S.watch || []).length) return;
  if (typeof isMainWin === 'function' && !isMainWin()) return;
  watchTick(); WATCH.timer = setInterval(watchTick, Math.max(10, S.watchSec || 20) * 1000);
}

