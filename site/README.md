# אתר אשכולות

האתר התדמיתי של התוכנה, מתפרסם ב-Vercel (פרויקט שתיקיית השורש שלו `site`).

- `index.html`, `style.css`, `assets/` – האתר עצמו (סטטי).
- `api/download.js` – הכתובת `/download`: מעבירה לקובץ ההתקנה האחרון ב-GitHub וסופרת (בלי עוגיות ובלי לשמור כתובות: רק סימן יומי מוצפן, כדי לספור אנשים שונים). `?src=…` מסמן מאיפה הגיעו (למשל `?src=wa`).
- **פתיחת ההורדה:** כל עוד `DOWNLOAD_OPEN = false` ב-`api/_latest.js`, הכתובת `/download` לא נותנת קובץ התקנה: הכפתורים מציגים הודעה "התוכנה בהקמה", והלחיצות נרשמות בנפרד (skipped: closed). כשמשנים ל-`true` – ההורדה נפתחת והגרסה מוצגת.
- `site.js` – התנועה באתר (הופעה בגלילה, הסיפור "כך לומדים" שמתחלף לפי הגלילה, מונים) וכפתורי ההורדה; בלי ספריות חיצוניות.
- `api/stats.js` – `/api/stats?key=…`: הספירות היומיות, למשימה הלילית שמוסיפה אותן לענף `stats` (`site.csv`).

הגדרות בפרויקט ב-Vercel: Root Directory = `site`; אחסון Upstash Redis מחובר (משתני `KV_REST_API_URL` / `KV_REST_API_TOKEN`, או `UPSTASH_REDIS_REST_*`); זה הכול. רשות: `STATS_KEY` (אז `/api/stats` דורש אותו, וב-GitHub הסוד `SITE_STATS_KEY`), `STATS_SALT`; המשתנה `SITE_URL` ב-GitHub אם הכתובת אינה eshkolot.vercel.app.
