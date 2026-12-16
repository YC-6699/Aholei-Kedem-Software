# מודל בית המקדש

הענף הזה מחזיק את המודל של הכלי "מודל בית המקדש" (המזבח, ההיכל ובית המוקד, כל אחד במקומו). הוא לעולם לא ממוזג לתוכנה.

- `beit_hamikdash_3d.html` – המודל עצמו, דף אחד. זה מה שמתפרסם לתוכנה.
- `source/beit_hamikdash.py` – קובץ המקור האחד של כל המודל (Blender כספריית פייתון). כל שינוי במודל נעשה בו בלבד.
- `source/textures/` – תמונות החומרים. `source/viewer/` – הצופה (three.js) והבנייה לדף אחד.

בנייה:

    pip install bpy pillow
    python3 source/beit_hamikdash.py source/viewer/model.glb
    cd source/viewer && npm i && python3 build.py && cp beit_hamikdash_3d.html ../..

הפרסום: Actions ← mikdash ← Run workflow (ראו .github/workflows/mikdash.yml בענף main). רק `beit_hamikdash_3d.html` מתפרסם.
