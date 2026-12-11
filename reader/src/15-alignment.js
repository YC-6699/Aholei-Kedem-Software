/* =====================================================================
   יישור מקור ותרגום בתוך כל משנה/פסקה (רווח ריק בצד שאין לו מקבילה)
   ===================================================================== */
/** alignParagraphs for many pairs at once (on the desktop in the engine: 46-synopsis-engine.js) */
async function alignParsMany(pairs){ return pairs.map(([A, B]) => alignParagraphs(A, B)); }
function alignParagraphs(A, B){
  // A, B: arrays of {html, text, mtext}
  const tok = s => new Set(idxWords(s).map(w => looseW(normW(w))).filter(w => w.length > 1));
  const TA = A.map(x => tok(x.text)), TB = B.map(x => tok(x.text));
  const LA = A.map(x => x.text.length + 1), LB = B.map(x => x.text.length + 1);
  const R = (LA.reduce((a, b, i) => a + (A[i].mtext ? 0 : b), 0) + 1) / (LB.reduce((a, b, i) => a + (B[i].mtext ? 0 : b), 0) + 1);
  const union = (T, i, n) => { const u = new Set(); for (let k = i; k < i + n; k++) for (const w of T[k]) u.add(w); return u; };
  const sum = (L, i, n) => { let s = 0; for (let k = i; k < i + n; k++) s += L[k]; return s; };
  const score = (i, n, j, m) => {
    const ua = union(TA, i, n), ub = union(TB, j, m); let inter = 0; for (const w of ua) if (ub.has(w)) inter++;
    const lex = inter / Math.sqrt(Math.max(1, Math.min(ua.size, ub.size)));
    const r = (sum(LA, i, n) / sum(LB, j, m)) / R; const lp = -Math.abs(Math.log(r));
    let mt = 0; for (let k = i; k < i + n; k++) if (A[k].mtext) mt++; for (let k = j; k < j + m; k++) if (B[k].mtext) mt--;
    return lex * 2 + lp * 1.5 - Math.abs(mt) * 1.5 - (n + m - 2) * 0.08 + 0.5;
  };
  const GAP = -0.9;
  const n = A.length, m = B.length;
  const dp = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(-Infinity)), bk = Array.from({ length: n + 1 }, () => new Array(m + 1));
  dp[0][0] = 0;
  const moves = [[1, 0], [0, 1], [1, 1], [2, 2], [2, 3], [3, 2]]; for (let k = 2; k <= 7; k++) moves.push([k, 1], [1, k]);
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    if (dp[i][j] === -Infinity) continue;
    for (const [a, b] of moves) {
      const i2 = i + a, j2 = j + b; if (i2 > n || j2 > m) continue;
      const s = dp[i][j] + (a === 0 || b === 0 ? GAP * (a + b) + (a ? (A[i].mtext ? 0.6 : 0) : (B[j].mtext ? 0.6 : 0)) : score(i, a, j, b));
      if (s > dp[i2][j2]) { dp[i2][j2] = s; bk[i2][j2] = [a, b]; }
    }
  }
  const rows = []; let i = n, j = m;
  while (i > 0 || j > 0) { const [a, b] = bk[i][j]; rows.push([A.slice(i - a, i), B.slice(j - b, j)]); i -= a; j -= b; }
  return rows.reverse();
}

