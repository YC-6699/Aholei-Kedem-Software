/* =====================================================================
   סינופסיס ויישור בתוכנה במחשב: המנוע (Rust) קורא את קובצי ה־Excel,
   מיישר את מילות כתבי היד זו מול זו, מיישר פסקאות של מקור ותרגום,
   ומשווה שני נוסחים מילה מול מילה.
   החלון רק מצייר. crates/okcore/src/synopsis.rs
   ===================================================================== */
if (DESK) {
  BOOKENG.xlsxJS = readXlsxOf; BOOKENG.rowsJS = alignRowsMany; BOOKENG.parsJS = alignParsMany;
  readXlsxOf = async function(fmeta){
    const p = deskPathOf(fmeta); if (!p) return BOOKENG.xlsxJS(fmeta);
    return DESK.call('xlsx_read', { path: p });
  };
  alignRowsMany = async function(sets){
    if (!sets.length) return [];
    try { return await DESK.call('align_rows', { sets }); } catch(e) { return BOOKENG.rowsJS(sets); }
  };
  BOOKENG.diffJS = diffWordsMany;
  diffWordsMany = async function(pairs){
    if (!pairs.length) return [];
    try { return (await DESK.call('diff_words', { pairs, ignore: !!S.cmpIgnore, plene: !!S.cmpPlene })).map(([a, b, same]) => ({ a, b, same })); }
    catch(e) { return BOOKENG.diffJS(pairs); }
  };
  alignParsMany = async function(pairs){
    if (!pairs.length) return [];
    const slim = P => P.map(x => ({ text: x.text, mtext: !!x.mtext }));
    let r;
    try { r = await DESK.call('align_pars', { pairs: pairs.map(([A, B]) => [slim(A), slim(B)]) }); }
    catch(e) { return BOOKENG.parsJS(pairs); }
    return r.map((rows, k) => rows.map(([[a0, a1], [b0, b1]]) => [pairs[k][0].slice(a0, a1), pairs[k][1].slice(b0, b1)]));
  };
}
