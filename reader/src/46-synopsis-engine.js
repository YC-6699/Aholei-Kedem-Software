/* =====================================================================
   סינופסיס ויישור בתוכנה במחשב: המנוע (Rust) קורא את קובצי ה־Excel,
   מיישר את מילות כתבי היד זו מול זו, מיישר פסקאות של מקור ותרגום,
   ומשווה שני נוסחים מילה מול מילה.
   החלון רק מצייר. crates/okcore/src/synopsis.rs
   ===================================================================== */
if (DESK) {
  readXlsxOf = async function(fmeta){
    const p = deskPathOf(fmeta); if (!p) throw new Error('הקובץ לא נמצא');
    return DESK.call('xlsx_read', { path: p });
  };
  alignRowsMany = async function(sets){
    if (!sets.length) return [];
    return DESK.call('align_rows', { sets });
  };
  diffWordsMany = async function(pairs){
    if (!pairs.length) return [];
    return (await DESK.call('diff_words', { pairs, ignore: !!S.cmpIgnore, plene: !!S.cmpPlene })).map(([a, b, same]) => ({ a, b, same }));
  };
  alignParsMany = async function(pairs){
    if (!pairs.length) return [];
    const slim = P => P.map(x => ({ text: x.text, mtext: !!x.mtext }));
    const r = await DESK.call('align_pars', { pairs: pairs.map(([A, B]) => [slim(A), slim(B)]) });
    return r.map((rows, k) => rows.map(([[a0, a1], [b0, b1]]) => [pairs[k][0].slice(a0, a1), pairs[k][1].slice(b0, b1)]));
  };
}
