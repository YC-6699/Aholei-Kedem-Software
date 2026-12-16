# -*- coding: utf-8 -*-
# בית המקדש - מודל תלת ממדי: קובץ המקור האחד של כל המודל.
# כל החלקים בנויים כאן, כל אחד במקומו האמיתי, באותן קואורדינטות:
#   יחידה אחת = אמה. ראשית = מרכז המזבח, על רצפת העזרה.
#   ציר X = מזרח, ציר Y = צפון, ציר Z = גובה.
#   חזית האולם X=-38, הכותל המערבי של ההיכל X=-138, ציר ההיכל Y=+9,
#   מרכז בית המוקד X=-74, הכותל הצפוני של העזרה Y=76.5.
# כל שינוי במודל נעשה בקובץ הזה בלבד (הכרעת ידידיה, 16.12.2026).
#
# הרצה (bpy כספריית פייתון: pip install bpy pillow):
#   python3 beit_hamikdash.py model.glb
# יוצא GLB אחד ובו כל החלקים. build.py עוטף אותו בדף ה-HTML (main.js + template.html).
#
# שמות העצמים העליונים (לפיהם הצופה יודע מה להציג ולהסתיר):
#   המזבח: MG_ (המזבח הגדול) MK_ (מערכת הקטורת) MT_ (מערכת התמיד) Kevesh* Tapuach* Chut*,
#          BM_ (בית המטבחיים) TB_ (הטבעות), והשאר - גוף המזבח.
#   ההיכל: HK_...      בית המוקד: MOK_...  (גם שמות החומרים שלו MOK_...)

import bpy
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TEXTURES = os.path.join(HERE, "textures")      # textures/mizbeach, textures/heichal, textures/moked


# ======================================================================
# חלק א: המזבח והכבש, בית המטבחיים והטבעות (לשעבר mizbeach_17.py)
# ======================================================================
def mizbeach():
    # המזבח והכבש - על פי הרמב"ם, הלכות בית הבחירה פרק ב
    # יחידה אחת ב-Blender = אמה בת ששה טפחים
    # ציר X = מזרח, ציר Y = צפון, ציר Z = גובה
    # כל המידות למטה בטפחים.

    import bpy
    import bmesh
    import math
    import os
    import random

    random.seed(7)   # כדי שהמודל ייצא זהה בכל הרצה

    T = 1.0 / 6.0          # טפח אחד, ביחידות של Blender
    AMAH = 6               # אמה בת ששה טפחים

    # ===== מידות המזבח (בטפחים) =====
    BASE      = 32 * AMAH  # ה"ה: "מדת ארכו ורחבו ל"ב אמות על ל"ב אמות"  (192)
    YESOD_H   = 5          # ה"ז: "עלה חמשה טפחים וכנס חמשה טפחים זהו יסוד"
    YESOD_IN  = 5
    SOVEV_H   = 30         # ה"ז: "עלה שלשים טפחים וכנס חמשה טפחים זהו סובב"
    SOVEV_IN  = 5
    MAARACHA_H = 18        # ה"ח: "וגובה מקום המערכה י"ח טפחים"
    KEREN_H   = 5          # ה"ח: "גובה כל קרן וקרן חמשה טפחים"
    KEREN_W   = 6          # ה"ח: "ורבוע כל קרן אמה על אמה"
    SIKRA_BELOW_SOVEV = 6  # ה"ט: "כששה טפחים מסוף הסובב ולמטה"
    # בדיקה: 5 + 30 + 18 + 5 = 58 טפחים (ה"ו: "וגובה כל המזבח נ"ח טפחים")

    YESOD_DAROM   = 6       # ה"י: "ואוכל בדרום אמה אחת" - היסוד נמשך אמה לתוך הדרום
    YESOD_MIZRACH = 6       # ה"י: "ובמזרח אמה אחת" - היסוד נמשך אמה לתוך המזרח
    # (האמה נמדדת מקצה גוף המזבח, מעבר לריבוע הפינה של היסוד)

    # ===== מידות הכבש (בטפחים) =====
    KEVESH_W      = 16 * AMAH   # הי"ג: "על רוחב ט"ז אמה"
    KEVESH_GROUND = 30 * AMAH   # הי"ג: "אוכל בארץ שלשים אמה מצד המזבח"
    # "ופורח ממנה אמה על היסוד ואמה על הסובב" - לפי כניסת היסוד והסובב
    KEVESH_H      = 9 * AMAH - 1  # הי"ג: "תשע אמות פחות שתות" (53 טפחים)

    # ===== ערכים זמניים - אינם מפורשים ברמב"ם, ממתינים להכרעתך =====
    SIKRA_W        = 0.5   # רוחב חוט הסיקרא
    KEVESH_GAP     = 1.0   # "ואויר מעט היה מפסיק בין הכבש למזבח"
    KEVESH_X       = 0     # מקום הכבש ממזרח למערב (0 = באמצע המזבח)

    # ===== הכבשים הקטנים לסובב (הי"ד) - לפי הוראתך, 7.12.2026 =====
    # יוצאים מצדי הכבש הגדול וחלק ממנו. בגובה הסובב (35 טפחים) הם נמשכים צפונה
    # עד קצה הסובב, מובדלים מן המזבח מעט. בדרום הם מוארכים לאורך שיפוע הכבש,
    # יציאה חלקה: בתחילתם (בדרום) הם בגובה הכבש ממש, ומשם עולים בשיפוע מתון יותר מן הכבש
    # עד גובה הסובב בקצה הסובב - כך שמן הצד לא נראית בליטה פתאומית (לפי הוראתך, 7.12 בערב).
    KATAN_W       = 9         # רוחב כל כבש קטן - אמה וחצי (9 טפחים), לפי הוראתך (7.12 בערב)
    # --- ערכים זמניים, ממתינים להכרעתך ---
    KATAN_ORECH   = 120       # אורך כל כבש קטן, מקצה הסובב לדרום (20 אמות) - לפי הסימון בתמונה שלך
    KATAN_HITRACHVUT = 18     # בתחילתו הכבש הקטן מתרחב בהדרגה מדופן הכבש עד רוחבו המלא (3 אמות),
                              # כדי שהדופן יצא מדופן הכבש בלי פאה בולטת (לפי הסימון השני שלך)
    KATAN_GAP     = 1.0       # האוויר בינם לבין המזבח (כמו בכבש הגדול)
    KATAN_TZDADIM = (1, -1)   # 1 = ממזרח לכבש, -1 = ממערב לכבש. אפשר להשאיר רק אחד

    # ===== התפוח והמערכה הגדולה (בטפחים) =====
    HILUCH          = 6    # ה"ז: "מקום רגלי הכהנים אמה סביב"
    MAARACHA_RACHOK = 12   # לפי הוראתך: המערכה רחוקה 2 אמות ממקום הילוך הכהנים
    # --- ערכים זמניים (לפי התמונה והתרשים), ניתנים לשינוי ---
    TAPUACH_R       = 26   # רדיוס התפוח (במרכז המזבח)
    TAPUACH_H       = 23   # גובה התפוח (לפי בחירתך)
    GEZER_KOTER     = 5    # עובי כל גזיר
    GEZER_REVACH    = 6    # מרחק ממרכז גזיר למרכז הגזיר שלידו
    GEZIRIM_BESHURA = 7    # מספר הגזירים בשורה (ממזרח למערב)
    NOGEA_BATAPUACH = 1.5  # כמה הגזיר האמצעי נכנס בתפוח. כל הגזירים באותו אורך,
                           # ומפני שהתפוח עגול רק הפנימיים נוגעים בו
    CHALON_GEZIRIM  = 3    # רוחב החלון (חזית המערכה במזרח), בגזירים
    CHALON_OMEK     = 15   # עומק החלל שמאחורי החלון
    SHCHAVOT        = 5    # מספר שכבות הגזירים

    # ===== מערכה שנייה של קטורת (בטפחים) =====
    KETORET_MIN_HAKEREN = 24  # משוכה מן הקרן המערבית דרומית כלפי צפון 4 אמות,
                              # נמדד מסוף הקרן (הקצה הצפוני שלה)
    KETORET_MIN_HILUCH  = 6   # רחוקה ממקום הילוך הכהנים (במערב) אמה
    # --- ערכים זמניים (לפי התרשים) ---
    KETORET_GODEL    = 18     # אורך ורוחב המערכה (3 אמות)
    KETORET_KOTER    = 3      # עובי גזיר
    KETORET_GEZIRIM  = 5      # מספר הגזירים בשורה
    KETORET_SHCHAVOT = 3      # מספר השכבות

    # ===== מערכה שלישית - לקיום האש (אש התמיד), לפי הוראתך 7.12 בערב =====
    # --- ערך זמני: המקום נלקח מן הסימון בתמונה שלך - בצפון מערב, כנגד מערכת הקטורת
    #     שבדרום מערב (באותו מרחק מן המערב ומן הקרן). גודלה ומספר הגזירים כמו במערכת הקטורת.
    KIYUM_MIN_HILUCH  = KETORET_MIN_HILUCH   # רחוקה ממקום ההילוך שבמערב
    KIYUM_MIN_HAKEREN = KETORET_MIN_HAKEREN  # משוכה מן הקרן המערבית צפונית כלפי דרום

    # ===== מקום הילוך הכהנים שקוע (לפי הוראתך 7.12 בערב) =====
    HILUCH_SHAKUA = 0.5       # האמה של מקום רגלי הכהנים שקועה במזבח חצי טפח

    # ===== בית המטבחיים - לצפון המזבח (לפי הוראתך 13.12.2026) =====
    # מידות ב,ה: "בית המטבחיים היה לצפונו של מזבח, ועליו שמונה עמודים ננסין, ורביעים של ארז
    #   על גביהן, ואונקלאות של ברזל היו קבועין בהן, ושלשה סדרים היו לכל אחד ואחד,
    #   שבהן תולין ומפשיטין, על שולחנות של שיש שבין העמודים"
    # רמב"ם בית הבחירה ה,יד-טו (מן הכותל הצפוני לדרום): 8 אמות ריוח, 12.5 אמות בית המטבחיים,
    #   "מקום השולחנות שמונה אמות ... ושמונה שולחנות היו", מקום הטבעות 24, ובין הטבעות למזבח 8.
    #   סה"כ "מכותל צפוני של עזרה עד כותל המזבח ... ששים ומחצה".
    BM_MIN_HAMIZBEACH   = 8 * AMAH      # ה,טו: בין מקום הטבעות והמזבח שמונה אמות
    BM_TABAOT           = 24 * AMAH     # ה,יד: מקום הטבעות כ"ד אמה
    BM_SHULCHANOT_RC    = 8 * AMAH      # ה,יד: מקום השולחנות שמונה אמות
    BM_MITBACH_RC       = 12 * AMAH + 3 # ה,יג: בית המטבחיים י"ב אמה ומחצה
    BM_AMUDIM           = 8             # מידות ג,ה: שמונה עמודים ננסין
    BM_SHULCHANOT       = 8             # ה,יד: שמונה שולחנות היו
    BM_SDARIM           = 3             # מידות ג,ה: שלשה סדרים לכל אחד ואחד
    # --- העיצוב לפי התמונות מן הסרט ששלחת (13.12): שתי שורות של ארבעה עמודים, עמוד אבן מרובע
    #     ומדורג, רביע ארז כמעט מעוקב שעליו ווים בצורת S, ושולחנות שיש זוגות זוגות.
    #     כל המידות נאמדו מן התמונות - ערכים זמניים, ממתינים להכרעתך ---
    BM_SHUROT        = 2     # שתי שורות (ממזרח למערב) של ארבעה עמודים
    BM_REVACH        = 42    # מרחק ממרכז עמוד לעמוד שלידו בשורה (7 אמות)
    BM_REVACH_SHUROT = 36    # מרחק בין שתי השורות (6 אמות)
    BM_AMUD_GOVA     = 12    # גובה עמוד האבן, עד הרביע (2 אמות) - "ננסין"
    BM_AMUD_BASIS    = 8     # רוחב הבסיס התחתון של העמוד
    BM_AMUD_ROSH     = 6.5   # רוחב העמוד למעלה, מתחת לכותרת
    BM_EREZ_RIBUA    = 9     # רוחב ועובי רביע הארז (אמה וחצי)
    BM_EREZ_GOVA     = 8     # גובה הרביע
    BM_VAV_GOVA      = 2.4   # גובה כל וו (S)
    BM_VAV_BOLET     = 0.1   # מרחק צד ה-S הקרוב מפני הארז
    BM_VAV_OVI       = 0.4   # עובי הברזל של הוו (כבתמונה - עבה)
    BM_VAVIM_BAPEA   = 2     # כמה ווים בכל סדר, בכל פאה (לפי הוראתך: כפול ממה שבסרט)
    BM_SHULCHAN_ORECH  = 12  # אורך השולחן (ממזרח למערב, 2 אמות)
    BM_SHULCHAN_ROCHAV = 9   # רוחב השולחן (מצפון לדרום, אמה וחצי)
    BM_SHULCHAN_GOVA   = 7.5 # גובה השולחן
    BM_SHULCHAN_REVACH = 13  # מרחק בין שני השולחנות שבכל זוג (מצפון לדרום)
    BM_SHULCHANOT_BEIN_HAAMUDIM = False  # False = במקום השולחנות של הרמב"ם (מדרום לעמודים, כמו בסרט).
                                         # True = בין שתי שורות העמודים, כלשון המשנה "שבין העמודים"

    # ===== הטבעות - לצפון המזבח (לפי הוראתך 14.12.2026) =====
    # מידות ג,ה: "וטבעות היו לצפונו של מזבח, ששה סדרים של ארבע ארבע. ויש אומרים: ארבעה של שש שש,
    #   שעליהן שוחטין את הקדשים". רמב"ם בית הבחירה ה,יד: "מקום הטבעות כ"ד אמה, ושם שוחטין את הקדשים".
    # ברטנורא: "קבועות ברצפה, עשויות כמין קשת, שהיו מכניסים בהן צואר בהמה בשעת שחיטה,
    #   ונועצים ראש הטבעת בארץ".
    TABAOT_SDARIM   = 6     # ששה סדרים (תנא קמא). ליש אומרים: 4
    TABAOT_BESEDER  = 4     # של ארבע ארבע. ליש אומרים: 6
    # --- ערכים זמניים - אינם מפורשים במקורות, ממתינים להכרעתך ---
    TABAOT_REVACH_X = 36    # מרחק בין טבעת לטבעת בסדר (ממזרח למערב, 6 אמות)
    TABAOT_KESHET_R = 2.3   # רדיוס הקשת (עד אמצע עובי הברזל) - פתח של כ-4 טפחים לצואר הבהמה
    TABAOT_OVI      = 0.6   # עובי הברזל
    # הסדרים מפוזרים בשווה לאורך 24 האמות של מקום הטבעות (מצפון לדרום).
    # הקשת עומדת לרוחב (ממזרח למערב), כי הבהמה מונחת וראשה לדרום (תמיד ד,א) וצווארה בתוך הקשת.

    # ===== קובצי טקסטורה =====
    # תיקיית התמונות של השיש. אם הקבצים לא נמצאים - הרצפה תהיה ריצוף מצויר.
    TEXTURES_DIR = os.path.join(TEXTURES, "mizbeach")
    SHAYISH = "marble_01"      # שם הטקסטורה (מאתר Poly Haven, רישיון חופשי CC0)
    SHAYISH_GODEL = 3.1        # כמה אמות מכסה תמונת השיש (צולמה על 1.5 מטר)

    # ===== צבעים =====
    COLOR_SID   = (0.95, 0.94, 0.90)   # לבן כסיד
    COLOR_SIKRA = (0.55, 0.04, 0.03)   # אדום - חוט הסיקרא
    COLOR_ETZ   = (0.16, 0.085, 0.04)   # עץ
    COLOR_EFER  = (0.06, 0.06, 0.06)   # אפר התפוח
    COLOR_FLOOR = (0.36, 0.32, 0.27)   # רצפה - רקע בלבד


    def clear_scene():
        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.object.delete()
        for m in list(bpy.data.materials):
            if m.users == 0:
                bpy.data.materials.remove(m)


    def material(name, rgb, rough=0.9):
        m = bpy.data.materials.new(name)
        try:
            m.use_nodes = True
        except Exception:
            pass
        m.diffuse_color = (rgb[0], rgb[1], rgb[2], 1)
        if m.node_tree:
            for n in m.node_tree.nodes:
                if n.type == 'BSDF_PRINCIPLED':
                    n.inputs["Base Color"].default_value = (rgb[0], rgb[1], rgb[2], 1)
                    n.inputs["Roughness"].default_value = rough
        return m


    def nodes_of(m):
        nt = m.node_tree
        bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        return nt, bsdf


    def tex_coords(nt, stretch=(1, 1, 1), per_object=False):
        """קואורדינטות של העצם עצמו; per_object נותן לכל עצם דוגמה שונה"""
        tc = nt.nodes.new('ShaderNodeTexCoord')
        mp = nt.nodes.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = stretch
        nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
        if per_object:
            oi = nt.nodes.new('ShaderNodeObjectInfo')
            mul = nt.nodes.new('ShaderNodeMath')
            mul.operation = 'MULTIPLY'
            mul.inputs[1].default_value = 37.0
            nt.links.new(oi.outputs['Random'], mul.inputs[0])
            nt.links.new(mul.outputs[0], mp.inputs['Location'])
        return mp.outputs['Vector']


    def ramp_node(nt, stops):
        r = nt.nodes.new('ShaderNodeValToRGB')
        els = r.color_ramp.elements
        while len(els) < len(stops):
            els.new(0.5)
        for el, (pos, rgb) in zip(els, stops):
            el.position = pos
            el.color = (rgb[0], rgb[1], rgb[2], 1)
        return r


    def textured(name, stops, scale, bump_scale, bump, rough=0.9,
                 stretch=(1, 1, 1), per_object=False, detail=8.0):
        """חומר עם גוונים משתנים ומשטח מחוספס - בלי קבצי תמונה"""
        mid = stops[len(stops) // 2][1]
        m = material(name, mid, rough)
        try:
            nt, bsdf = nodes_of(m)
            vec = tex_coords(nt, stretch, per_object)
            n1 = nt.nodes.new('ShaderNodeTexNoise')
            n1.inputs['Scale'].default_value = scale
            n1.inputs['Detail'].default_value = detail
            nt.links.new(vec, n1.inputs['Vector'])
            r = ramp_node(nt, stops)
            nt.links.new(n1.outputs[0], r.inputs[0])
            nt.links.new(r.outputs[0], bsdf.inputs['Base Color'])
            n2 = nt.nodes.new('ShaderNodeTexNoise')
            n2.inputs['Scale'].default_value = bump_scale
            n2.inputs['Detail'].default_value = 10.0
            nt.links.new(vec, n2.inputs['Vector'])
            b = nt.nodes.new('ShaderNodeBump')
            b.inputs['Strength'].default_value = bump
            nt.links.new(n2.outputs[0], b.inputs['Height'])
            nt.links.new(b.outputs[0], bsdf.inputs['Normal'])
        except Exception as ex:
            print("textured material fallback:", name, ex)
        return m


    def wood_end_material():
        """חתך הגזיר: טבעות שנתיות"""
        m = material("Etz_Chatach", (0.62, 0.45, 0.26), 0.8)
        try:
            nt, bsdf = nodes_of(m)
            vec = tex_coords(nt, stretch=(1, 1, 0))
            w = nt.nodes.new('ShaderNodeTexWave')
            w.wave_type = 'RINGS'
            w.rings_direction = 'SPHERICAL'
            w.inputs['Scale'].default_value = 2.2
            w.inputs['Distortion'].default_value = 1.2
            w.inputs['Detail'].default_value = 3.0
            nt.links.new(vec, w.inputs['Vector'])
            r = ramp_node(nt, [(0.0, (0.22, 0.13, 0.06)), (1.0, (0.50, 0.36, 0.20))])
            nt.links.new(w.outputs[0], r.inputs[0])
            nt.links.new(r.outputs[0], bsdf.inputs['Base Color'])
            b = nt.nodes.new('ShaderNodeBump')
            b.inputs['Strength'].default_value = 0.25
            nt.links.new(w.outputs[0], b.inputs['Height'])
            nt.links.new(b.outputs[0], bsdf.inputs['Normal'])
        except Exception as ex:
            print("wood end fallback:", ex)
        return m


    def find_texture(name):
        for d in (TEXTURES_DIR, os.environ.get("MIZBEACH_TEXTURES", "")):
            f = os.path.join(d, name) if d else ""
            if f and os.path.isfile(f):
                return f
        return None


    def floor_material():
        """רצפת שיש אמיתי, מתמונות מצולמות"""
        f_diff = find_texture(SHAYISH + "_diff_2k.jpg")
        if not f_diff:
            print("lo nimtze'u kivtzei ha-shayish - ritzpa metzuyeret")
            return floor_material_metzuyar()
        m = material("Ritzpat_Shayish", COLOR_FLOOR, 0.35)
        try:
            nt, bsdf = nodes_of(m)
            s_ = 1.0 / SHAYISH_GODEL
            vec = tex_coords(nt, stretch=(s_, s_, s_))

            def image_node(path, data=False):
                n = nt.nodes.new('ShaderNodeTexImage')
                n.image = bpy.data.images.load(path, check_existing=True)
                if data:
                    n.image.colorspace_settings.name = 'Non-Color'
                nt.links.new(vec, n.inputs['Vector'])
                return n

            nt.links.new(image_node(f_diff).outputs['Color'], bsdf.inputs['Base Color'])
            f_rough = find_texture(SHAYISH + "_rough_2k.jpg")
            if f_rough:
                nt.links.new(image_node(f_rough, True).outputs['Color'],
                             bsdf.inputs['Roughness'])
            f_nor = find_texture(SHAYISH + "_nor_gl_2k.jpg")
            if f_nor:
                nm = nt.nodes.new('ShaderNodeNormalMap')
                nt.links.new(image_node(f_nor, True).outputs['Color'], nm.inputs['Color'])
                nt.links.new(nm.outputs[0], bsdf.inputs['Normal'])
        except Exception as ex:
            print("shayish fallback:", ex)
            return floor_material_metzuyar()
        return m


    def floor_material_metzuyar():
        """רצפת אבן מרוצפת"""
        m = material("Ritzpat_Even", COLOR_FLOOR, 0.85)
        try:
            nt, bsdf = nodes_of(m)
            vec = tex_coords(nt)
            br = nt.nodes.new('ShaderNodeTexBrick')
            br.inputs['Scale'].default_value = 0.22
            br.inputs['Color1'].default_value = (0.36, 0.30, 0.22, 1)
            br.inputs['Color2'].default_value = (0.29, 0.24, 0.18, 1)
            br.inputs['Mortar'].default_value = (0.10, 0.085, 0.07, 1)
            br.inputs['Mortar Size'].default_value = 0.012
            nt.links.new(vec, br.inputs['Vector'])
            nt.links.new(br.outputs['Color'], bsdf.inputs['Base Color'])
            b = nt.nodes.new('ShaderNodeBump')
            b.inputs['Strength'].default_value = 0.6
            b.invert = True
            nt.links.new(br.outputs['Fac'], b.inputs['Height'])
            nt.links.new(b.outputs[0], bsdf.inputs['Normal'])
        except Exception as ex:
            print("floor fallback:", ex)
        return m


    def soften(o, width=0.25):
        """עיגול קל של הפינות, כמו טיח אמיתי"""
        try:
            bv = o.modifiers.new("Pinot", 'BEVEL')
            bv.width = width * T
            bv.segments = 2
            bv.limit_method = 'ANGLE'
        except Exception:
            pass


    def box(name, x0, x1, y0, y1, z0, z1, mat):
        """תיבה לפי גבולות, בטפחים"""
        bpy.ops.mesh.primitive_cube_add(
            size=1,
            location=((x0 + x1) / 2 * T, (y0 + y1) / 2 * T, (z0 + z1) / 2 * T))
        o = bpy.context.active_object
        o.name = name
        o.scale = ((x1 - x0) * T, (y1 - y0) * T, (z1 - z0) * T)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        o.data.materials.append(mat)
        if soften_boxes[0]:
            soften(o)
        return o


    soften_boxes = [True]


    def box_uv(o, godel=4.0):
        """מיפוי אחיד של הטיח על כל הפאות: תמונה אחת לכל godel אמות, בלי מריחה"""
        bm = bmesh.new()
        bm.from_mesh(o.data)
        uv = bm.loops.layers.uv.verify()
        for f in bm.faces:
            n = f.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            a, b = [i for i in range(3) if i != ax]
            for lp in f.loops:
                lp[uv].uv = (lp.vert.co[a] / godel, lp.vert.co[b] / godel)
        bm.to_mesh(o.data)
        bm.free()


    def unite(name, objs, cutters=()):
        """מאחד כמה גופים לגוף אחד, בלי תפרים ביניהם; cutters - גופים שנחתכים ממנו"""
        base = objs[0]
        for o in list(objs[1:]) + [("cut", c) for c in cutters]:
            op = 'UNION'
            if isinstance(o, tuple):
                op, o = 'DIFFERENCE', o[1]
            m = base.modifiers.new("Ichud", 'BOOLEAN')
            m.operation = op
            m.solver = 'EXACT'
            m.object = o
            bpy.context.view_layer.objects.active = base
            bpy.ops.object.modifier_apply(modifier=m.name)
            bpy.data.objects.remove(o, do_unlink=True)
        bm = bmesh.new()
        bm.from_mesh(base.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0001)
        bmesh.ops.dissolve_limit(bm, angle_limit=0.01, verts=bm.verts, edges=bm.edges)
        bm.to_mesh(base.data)
        bm.free()
        base.name = name
        box_uv(base)
        soften(base)
        return base


    def mesh_object(name, verts, faces, mat):
        me = bpy.data.meshes.new(name)
        me.from_pydata([(x * T, y * T, z * T) for x, y, z in verts], [], faces)
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        o = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(o)
        o.data.materials.append(mat)
        return o


    clear_scene()
    c = COLOR_SID
    sid = textured("Sid", [(0.25, (c[0] * 0.86, c[1] * 0.85, c[2] * 0.80)),
                           (0.55, c), (0.80, (1.0, 1.0, 0.97))],
                   scale=1.2, bump_scale=45.0, bump=0.3, rough=0.92)
    sikra = textured("Sikra", [(0.3, (0.38, 0.02, 0.02)), (0.7, COLOR_SIKRA)],
                     scale=12.0, bump_scale=60.0, bump=0.1, rough=0.75)
    floor = floor_material()

    h = BASE / 2                       # 96 - חצי רוחב המזבח למטה
    b1 = h - YESOD_IN                  # 91 - חצי רוחב מעל היסוד
    b2 = b1 - SOVEV_IN                 # 86 - חצי רוחב מעל הסובב
    z_yesod = YESOD_H                  # 5
    z_sovev = z_yesod + SOVEV_H        # 35
    z_top = z_sovev + MAARACHA_H       # 53
    z_keren = z_top + KEREN_H          # 58

    soften_boxes[0] = False         # הכול מתאחד לגוף אחד, והעיגול בא אחר כך
    chalakim = []
    # ----- יסוד (ה"י): כל הצפון וכל המערב, אוכל בדרום ובמזרח,
    #       וקרן דרומית מזרחית אין לה יסוד -----
    chalakim.append(box("Yesod_Tzafon", -h, h, b1, h, 0, z_yesod, sid))
    chalakim.append(box("Yesod_Maarav", -h, -b1, -h, b1, 0, z_yesod, sid))
    chalakim.append(box("Yesod_Darom", -b1, -b1 + YESOD_DAROM, -h, -b1, 0, z_yesod, sid))
    chalakim.append(box("Yesod_Mizrach", b1, h, b1 - YESOD_MIZRACH, b1, 0, z_yesod, sid))

    # ----- גוף המזבח -----
    chalakim.append(box("Mizbeach_Ad_HaSovev", -b1, b1, -b1, b1, 0, z_sovev, sid))
    chalakim.append(box("Mizbeach_Elyon", -b2, b2, -b2, b2, z_sovev, z_top, sid))

    # ----- ארבע קרנות (ה"ח). חלולות מתוכן - אין הדבר ניכר מבחוץ -----
    k = KEREN_W
    for name, sx, sy in (("Keren_Tzfonit_Mizrachit", 1, 1),
                         ("Keren_Dromit_Mizrachit", 1, -1),
                         ("Keren_Tzfonit_Maaravit", -1, 1),
                         ("Keren_Dromit_Maaravit", -1, -1)):
        x0, x1 = sorted((sx * b2, sx * (b2 - k)))
        y0, y1 = sorted((sy * b2, sy * (b2 - k)))
        chalakim.append(box(name, x0, x1, y0, y1, z_top, z_keren, sid))
    # מקום הילוך הכהנים: אמה סביב, לפנים מאמת הקרנות - שקוע חצי טפח
    hil_out = b2 - KEREN_W            # 80
    hil_in = hil_out - HILUCH         # 74
    z_hil = z_top - HILUCH_SHAKUA
    chotchim = [box("Hiluch_Tzafon", -hil_out, hil_out, hil_in, hil_out, z_hil, z_top + 1, sid),
                box("Hiluch_Darom", -hil_out, hil_out, -hil_out, -hil_in, z_hil, z_top + 1, sid),
                box("Hiluch_Mizrach", hil_in, hil_out, -hil_in, hil_in, z_hil, z_top + 1, sid),
                box("Hiluch_Maarav", -hil_out, -hil_in, -hil_in, hil_in, z_hil, z_top + 1, sid)]
    chotech_hiluch = chotchim[0]
    for o in chotchim[1:]:
        mm = chotech_hiluch.modifiers.new("Ichud", 'BOOLEAN')
        mm.operation = 'UNION'
        mm.solver = 'EXACT'
        mm.object = o
        bpy.context.view_layer.objects.active = chotech_hiluch
        bpy.ops.object.modifier_apply(modifier=mm.name)
        bpy.data.objects.remove(o, do_unlink=True)
    # היסוד, גוף המזבח והקרנות - גוף אחד, כמו מזבח בנוי
    unite("Mizbeach", chalakim, cutters=[chotech_hiluch])

    # ----- חוט הסיקרא (ה"ט): באמצע גובה המזבח, כ"ט טפחים מן הארץ -----
    z_sikra = z_sovev - SIKRA_BELOW_SOVEV          # 29
    e = 0.04                                        # בליטה זעירה, לצורך התצוגה בלבד
    box("Chut_HaSikra", -b1 - e, b1 + e, -b1 - e, b1 + e,
        z_sikra - SIKRA_W / 2, z_sikra + SIKRA_W / 2, sikra)
    soften_boxes[0] = True

    # ----- הכבש (הי"ג): בדרום המזבח -----
    y_foot = -h - KEVESH_GROUND        # תחילת הכבש בארץ
    y_edge = -h                        # סוף האחיזה בארץ, מצד המזבח
    y_step1 = -b1 - KEVESH_GAP      # שלב ראשון: פורח אמה על היסוד
    y_end = -b2 - KEVESH_GAP        # שלב שני: פורח אמה על הסובב - ראש הכבש
    xl = KEVESH_X - KEVESH_W / 2
    xr = KEVESH_X + KEVESH_W / 2

    # חתך הכבש (צפון-דרום, גובה): מדרגה מעל היסוד ומדרגה מעל הסובב
    profile = [(y_foot, 0), (y_edge, 0), (y_edge, z_yesod),
               (y_step1, z_yesod), (y_step1, z_sovev),
               (y_end, z_sovev), (y_end, KEVESH_H)]
    n = len(profile)
    verts = [(xl, y, z) for y, z in profile] + [(xr, y, z) for y, z in profile]
    faces = [tuple(range(n)), tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, j + n, i + n))
    kevesh_obj = mesh_object("Kevesh", verts, faces, sid)
    box_uv(kevesh_obj)
    soften(kevesh_obj)

    # ----- הכבשים הקטנים לסובב: יציאה מן הכבש בגובה הסובב -----
    # הכבש בלי הכבשים הקטנים נשאר לעיל ("Kevesh"); כאן נבנה הכבש עם הכבשים הקטנים כגוף אחד,
    # והצופה מציג אחד מהשניים לפי כפתור ההצגה.
    def gova_kevesh(y):
        return KEVESH_H * (y - y_foot) / (y_end - y_foot)

    y_katan_end = -b1 - KATAN_GAP        # קצה הסובב, מובדל מעט מן המזבח
    y_katan_start = y_katan_end - KATAN_ORECH
    # באזור ההתרחבות פניו בשווה עם הכבש הגדול; משם מתחיל הפיצול בשיפוע מתון עד הסובב
    y_pitzul = y_katan_start + KATAN_HITRACHVUT
    kp = [(y_katan_start, 0), (y_katan_end, 0), (y_katan_end, z_sovev),
          (y_pitzul, gova_kevesh(y_pitzul)), (y_katan_start, gova_kevesh(y_katan_start))]
    chalakim = [mesh_object("Kevesh_Im_Katanim", verts, faces, sid)]
    for side in KATAN_TZDADIM:
        xa, xb = sorted((side * (KEVESH_W / 2 - 0.5), side * (KEVESH_W / 2 + KATAN_W)))
        m_ = len(kp)
        kv = [(xa, y, z) for y, z in kp] + [(xb, y, z) for y, z in kp]
        kf = [tuple(range(m_)), tuple(range(m_, 2 * m_))]
        for i in range(m_):
            j = (i + 1) % m_
            kf.append((i, j, j + m_, i + m_))
        katan = mesh_object("Katan", kv, kf, sid)
        # חיתוך משולש בתחילתו: הדופן החיצון יוצא בהדרגה מדופן הכבש
        x_in = side * KEVESH_W / 2
        x_far = side * (KEVESH_W / 2 + KATAN_W + 2)
        y_tip = y_katan_start
        y_far = y_tip + KATAN_HITRACHVUT * (KATAN_W + 2) / KATAN_W
        tri = [(x_in, y_tip - 0.01), (x_far, y_far), (x_far, y_tip - 6)]
        cv = [(x, y, -2) for x, y in tri] + [(x, y, z_sovev + 10) for x, y in tri]
        cf = [(0, 1, 2), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)]
        chotech = mesh_object("Chotech", cv, cf, sid)
        m = katan.modifiers.new("Chituch", 'BOOLEAN')
        m.operation = 'DIFFERENCE'
        m.solver = 'EXACT'
        m.object = chotech
        bpy.context.view_layer.objects.active = katan
        bpy.ops.object.modifier_apply(modifier=m.name)
        bpy.data.objects.remove(chotech, do_unlink=True)
        chalakim.append(katan)
    unite("Kevesh_Im_Katanim", chalakim)
    print("Kevashim ktanim: orech %.2f amot, mathilim be-gova %.1f tefachim"
          % ((y_katan_end - y_katan_start) / AMAH, gova_kevesh(y_katan_start)))

    # ----- התפוח: במרכז המזבח -----
    efer = textured("Efer", [(0.30, (0.012, 0.012, 0.012)), (0.55, COLOR_EFER),
                             (0.78, (0.07, 0.065, 0.06)), (0.95, (0.22, 0.21, 0.20))],
                    scale=26.0, bump_scale=70.0, bump=1.0, rough=1.0, detail=12.0)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=1,
                                         location=(0, 0, z_top * T))
    tap = bpy.context.active_object
    tap.name = "Tapuach"
    tap.scale = (TAPUACH_R * T, TAPUACH_R * T, TAPUACH_H * T)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    tap.data.materials.append(efer)
    try:
        bpy.ops.object.shade_smooth()
        tex = bpy.data.textures.new("Efer_Noise", 'CLOUDS')
        tex.noise_scale = 0.9
        tex.noise_depth = 4
        dm = tap.modifiers.new("Gabshushi", 'DISPLACE')
        dm.texture = tex
        dm.strength = 3.0 * T
        tex2 = bpy.data.textures.new("Efer_Noise_Dak", 'CLOUDS')
        tex2.noise_scale = 0.12
        dm2 = tap.modifiers.new("Gargirim", 'DISPLACE')
        dm2.texture = tex2
        dm2.strength = 0.6 * T
    except Exception:
        pass

    # ----- המערכה הגדולה: במזרח המזבח, באמצע שבין צפון לדרום -----
    c = COLOR_ETZ
    etz = textured("Etz_Klipa", [(0.25, (c[0] * 0.30, c[1] * 0.28, c[2] * 0.28)),
                                 (0.55, c), (0.85, (c[0] * 1.9, c[1] * 1.8, c[2] * 1.7))],
                   scale=5.0, bump_scale=9.0, bump=0.9, rough=0.9,
                   stretch=(6.0, 6.0, 0.35), per_object=True)
    etz_chatach = wood_end_material()
    gezer_count = [0]
    gezer_shem = ["GezerG_"]     # G = המערכה הגדולה, K = קטורת, T = קיום האש


    def gezer(axis, a0, a1, c, layer, koter):
        """גזיר עץ. axis='X': מונח ממזרח למערב, מ-a0 עד a1, במקום c בציר צפון-דרום.
        axis='Y': מונח מצפון לדרום, מ-a0 עד a1, במקום c בציר מזרח-מערב."""
        r = koter / 2
        z = z_top + r + layer * koter
        mid = (a0 + a1) / 2
        if axis == 'X':
            loc, rot = (mid * T, c * T, z * T), (0, 1.5707963, 0)
        else:
            loc, rot = (c * T, mid * T, z * T), (1.5707963, 0, 0)
        # אי-סדירות קלה, כמו גזירי עץ אמיתיים
        a0 += random.uniform(-0.3, 0.3)
        a1 += random.uniform(-0.3, 0.3)
        mid = (a0 + a1) / 2
        if axis == 'X':
            loc = (mid * T, c * T, z * T)
        else:
            loc = (c * T, mid * T, z * T)
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=r * T,
                                            depth=abs(a1 - a0) * T,
                                            location=loc, rotation=rot)
        o = bpy.context.active_object
        gezer_count[0] += 1
        o.name = gezer_shem[0] + "%03d" % gezer_count[0]
        o.data.materials.append(etz)
        o.data.materials.append(etz_chatach)
        for poly in o.data.polygons:
            if abs(poly.normal.z) > 0.9:          # שני קצוות הגזיר
                poly.material_index = 1
        o.rotation_euler.rotate_axis('Z', random.uniform(0, 6.28))
        try:
            bpy.ops.object.shade_auto_smooth()
        except Exception:
            pass
        return o


    def maaracha(x_west, x_east, y_mid, n, koter, revach, shchavot,
                 chalon=0, chalon_omek=0):
        """מערכת גזירים שתי וערב. chalon = רוחב החלון במזרח בגזירים (0 = בלי חלון)"""
        ys = [y_mid + (i - (n - 1) / 2) * revach for i in range(n)]
        first_mid = (n - chalon) // 2
        middle = range(first_mid, first_mid + chalon)
        y_half = (n - 1) / 2 * revach + koter / 2 + koter * 0.2
        chalon_half = chalon * revach / 2
        n_cross = max(2, int((x_east - x_west) // revach))
        step = (x_east - x_west - koter * 1.2) / (n_cross - 1)
        xs = [x_east - koter * 0.6 - j * step for j in range(n_cross)]
        for layer in range(shchavot):
            if layer % 2 == 0:                       # שכבה ממזרח למערב
                for i, y in enumerate(ys):
                    e_ = x_east
                    if chalon and i in middle and layer == 2:   # החלל שמאחורי החלון
                        e_ = x_east - chalon_omek
                    gezer('X', x_west, e_, y, layer, koter)
            else:                                    # שכבה מצפון לדרום
                for x in xs:
                    if chalon and layer == 1 and x > x_east - chalon_omek:  # פתח החלון
                        gezer('Y', y_mid - y_half, y_mid - chalon_half, x, layer, koter)
                        gezer('Y', y_mid + chalon_half, y_mid + y_half, x, layer, koter)
                    else:
                        gezer('Y', y_mid - y_half, y_mid + y_half, x, layer, koter)


    maaracha_edge = b2 - KEREN_W - HILUCH          # 74: גבול מקום המערכה

    # המערכה הגדולה. קצה מערבי אחיד; מפני שהתפוח עגול רק הפנימיים נוגעים בו
    maaracha(TAPUACH_R - NOGEA_BATAPUACH, maaracha_edge - MAARACHA_RACHOK, 0,
             GEZIRIM_BESHURA, GEZER_KOTER, GEZER_REVACH, SHCHAVOT,
             chalon=CHALON_GEZIRIM, chalon_omek=CHALON_OMEK)

    # ----- מערכה שנייה של קטורת: כנגד קרן מערבית דרומית -----
    gezer_shem[0] = "GezerK_"
    kx_west = -maaracha_edge + KETORET_MIN_HILUCH
    ky_south = -b2 + KEREN_W + KETORET_MIN_HAKEREN
    k_revach = (KETORET_GODEL - KETORET_KOTER) / (KETORET_GEZIRIM - 1)
    maaracha(kx_west, kx_west + KETORET_GODEL, ky_south + KETORET_GODEL / 2,
             KETORET_GEZIRIM, KETORET_KOTER, k_revach, KETORET_SHCHAVOT)

    # ----- מערכה שלישית לקיום האש: בצפון מערב, כנגד מערכת הקטורת -----
    gezer_shem[0] = "GezerT_"
    tx_west = -maaracha_edge + KIYUM_MIN_HILUCH
    ty_north = b2 - KEREN_W - KIYUM_MIN_HAKEREN
    maaracha(tx_west, tx_west + KETORET_GODEL, ty_north - KETORET_GODEL / 2,
             KETORET_GEZIRIM, KETORET_KOTER, k_revach, KETORET_SHCHAVOT)

    # ----- בית המטבחיים: לצפון המזבח (העיצוב לפי הסרט) -----
    soften_boxes[0] = True
    bm_even    = material("BM_Even",    (0.84, 0.86, 0.88), 0.6)    # אבן העמודים - לבנה-תכלכלה כבסרט
    bm_erez    = material("BM_Erez",    (0.30, 0.22, 0.13), 0.8)    # ארז כהה
    bm_barzel  = material("BM_Barzel",  (0.58, 0.60, 0.63), 0.2)   # ברזל בצבע כסף, שיבלוט (לפי הוראתך)
    bm_shayish = material("BM_Shayish", (0.86, 0.86, 0.85), 0.3)    # שיש


    def bm_join(name, objs):
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        o = bpy.context.active_object
        o.name = name
        return o


    def bm_frustum(name, cx, cy, w0, w1, z0, z1, mat, rach=True):
        """תיבה מצטמצמת (רחבה למטה, צרה למעלה), בטפחים"""
        v = []
        for w, z in ((w0, z0), (w1, z1)):
            r = w / 2
            v += [(cx - r, cy - r, z), (cx + r, cy - r, z), (cx + r, cy + r, z), (cx - r, cy + r, z)]
        f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        o = mesh_object(name, v, f, mat)
        if rach:
            soften(o)
        return o


    def bm_vav(px, py, pz, dx, dy):
        """וו של ברזל בצורת S, כבתמונה מן הסרט ששלחת (14.12): ה-S עומד בניצב לפאה ובולט ממנה החוצה.
        הקשת העליונה נתלית בעץ (קצהה נעוץ בו), והקשת התחתונה פתוחה כלפי חוץ ומעלה, לתלות בה.
        (px,py) = נקודה על הפאה, (dx,dy) = כיוון הפאה החוצה; pz = ראש ה-S"""
        H = BM_VAV_GOVA
        r = H / 4                     # רדיוס כל אחת משתי הקשתות
        d0 = BM_VAV_BOLET             # צד ה-S הקרוב נוגע בעץ
        cz = pz - r                   # מרכז הקשת העליונה
        def pt(x, w):
            u = d0 + (r - x)          # x של האות S: ימין = צמוד לעץ, שמאל = הרחוק מן העץ
            return ((px + dx * u) * T, (py + dy * u) * T, w * T, 1)
        pts = []
        for ang in range(-20, 271, 18):                 # קשת עליונה
            a = math.radians(ang)
            pts.append(pt(r * math.cos(a), cz + r * math.sin(a)))
        for ang in range(90 - 18, -201, -18):           # קשת תחתונה
            a = math.radians(ang)
            pts.append(pt(r * math.cos(a), cz - 2 * r + r * math.sin(a)))
        tip = pts[0]
        pin = [((px - dx * 0.5) * T, (py - dy * 0.5) * T, tip[2], 1), tip]   # קצה הקשת העליונה נעוץ בעץ
        cu = bpy.data.curves.new("vav", 'CURVE')
        cu.dimensions = '3D'
        cu.bevel_depth = BM_VAV_OVI / 2 * T
        cu.bevel_resolution = 1
        cu.use_fill_caps = True
        for seq in (pts, pin):
            sp = cu.splines.new('POLY')
            sp.points.add(len(seq) - 1)
            for i, c in enumerate(seq):
                sp.points[i].co = c
        o = bpy.data.objects.new("bm_v", cu)
        bpy.context.collection.objects.link(o)
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.convert(target='MESH')
        o = bpy.context.active_object
        o.data.materials.clear()
        o.data.materials.append(bm_barzel)
        try:
            bpy.ops.object.shade_smooth()
        except Exception:
            pass
        return o


    y_tabaot0 = b1 + YESOD_IN + BM_MIN_HAMIZBEACH          # כותל המזבח בצפון = 96
    y_shulchanot0 = y_tabaot0 + BM_TABAOT
    y_mitbach0 = y_shulchanot0 + BM_SHULCHANOT_RC
    y_amza = y_mitbach0 + BM_MITBACH_RC / 2                # אמצע בית המטבחיים
    n_beshura = BM_AMUDIM // BM_SHUROT
    xs_amudim = [(i - (n_beshura - 1) / 2) * BM_REVACH for i in range(n_beshura)]
    ys_amudim = [y_amza + (j - (BM_SHUROT - 1) / 2) * BM_REVACH_SHUROT for j in range(BM_SHUROT)]
    n = 0
    for ay in ys_amudim:
        for ax in xs_amudim:
            n += 1
            # עמוד אבן מרובע ומדורג: שתי מדרגות בסיס, גוף מצטמצם, טבעת, וכותרת
            G, W0, W1 = BM_AMUD_GOVA, BM_AMUD_BASIS, BM_AMUD_ROSH
            hb = 0.6
            parts = [box("bm_b1", ax - W0 / 2, ax + W0 / 2, ay - W0 / 2, ay + W0 / 2, 0, 0.9, bm_even),
                     box("bm_b2", ax - W0 / 2 + hb, ax + W0 / 2 - hb, ay - W0 / 2 + hb, ay + W0 / 2 - hb, 0.9, 1.6, bm_even),
                     bm_frustum("bm_g", ax, ay, W0 - 2 * hb - 0.6, W1, 1.6, G - 1.0, bm_even)]
            z_t = 1.6 + (G - 2.6) * 0.62            # טבעת בולטת בשליש העליון
            wt = (W0 - 2 * hb - 0.6) + (W1 - (W0 - 2 * hb - 0.6)) * 0.62 + 0.6
            parts.append(box("bm_t", ax - wt / 2, ax + wt / 2, ay - wt / 2, ay + wt / 2, z_t, z_t + 0.45, bm_even))
            parts.append(box("bm_k", ax - W1 / 2 - 0.4, ax + W1 / 2 + 0.4, ay - W1 / 2 - 0.4, ay + W1 / 2 + 0.4,
                             G - 1.0, G, bm_even))
            bm_join("BM_Amud_%d" % n, parts)
            # רביע של ארז על גבי העמוד (רחב מן הכותרת, כבסרט)
            e = BM_EREZ_RIBUA / 2
            z_e0, z_e1 = G, G + BM_EREZ_GOVA
            rv = box("BM_Erez_%d" % n, ax - e, ax + e, ay - e, ay + e, z_e0, z_e1, bm_erez)
            box_uv(rv, godel=1.5)       # סיבי העץ לרוחב הפאות (הטקסטורה בתצוגה)
            # ווים של ברזל: שלשה סדרים זה על גב זה, בכל אחת מארבע הפאות
            hooks = []
            for sd in range(BM_SDARIM):
                for k in range(BM_VAVIM_BAPEA):
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        # בכל פאה הסדרים מוסטים זה מזה באלכסון, כמו בסרט
                        u = (k + 0.5) / BM_VAVIM_BAPEA - 0.5          # -0.25 / +0.25
                        u = u * 0.9 + (sd - 1) * 0.12
                        off = u * BM_EREZ_RIBUA
                        pz = z_e0 + BM_EREZ_GOVA * (0.38 + 0.24 * sd)
                        px = ax + dx * e + (dy != 0) * off
                        py = ay + dy * e + (dx != 0) * off
                        hooks.append(bm_vav(px, py, pz, dx, dy))
            bm_join("BM_Vavim_%d" % n, hooks)

    # שמונה שולחנות של שיש, זוגות זוגות כנגד העמודים
    if BM_SHULCHANOT_BEIN_HAAMUDIM:
        y_zug = y_amza
    else:
        y_zug = y_shulchanot0 + BM_SHULCHANOT_RC / 2
    sL, sR, sG = BM_SHULCHAN_ORECH / 2, BM_SHULCHAN_ROCHAV / 2, BM_SHULCHAN_GOVA
    m = 0
    for sx in xs_amudim:
        for j in (-0.5, 0.5):
            m += 1
            sy = y_zug + j * BM_SHULCHAN_REVACH
            tl = 1.4                                   # עובי הטבלה
            parts = [box("bm_s", sx - sL, sx + sL, sy - sR, sy + sR, sG - tl, sG, bm_shayish)]
            parts[0].modifiers["Pinot"].width = 0.5 * T     # שפה מעוגלת
            for lx in (sx - sL + 1.6, sx + sL - 1.6):
                for ly in (sy - sR + 1.6, sy + sR - 1.6):
                    # רגל רחבה מעט למעלה ולמטה, כבסרט
                    soften_boxes[0] = False
                    parts.append(bm_frustum("bm_r", lx, ly, 1.7, 1.3, 0.4, sG - tl - 0.7, bm_shayish, False))
                    parts.append(box("bm_rk", lx - 0.95, lx + 0.95, ly - 0.95, ly + 0.95, sG - tl - 0.7, sG - tl, bm_shayish))
                    parts.append(box("bm_rt", lx - 0.9, lx + 0.9, ly - 0.9, ly + 0.9, 0, 0.4, bm_shayish))
                    soften_boxes[0] = True
            bm_join("BM_Shulchan_%d" % m, parts)

    print("Beit HaMitbachayim: amudim be-y=%s amot, shulchanot be-y=%.1f amot, kotel tzefoni be-y=%.1f amot"
          % ([round(y / AMAH, 2) for y in ys_amudim], y_zug / AMAH, (y_mitbach0 + BM_MITBACH_RC + 8 * AMAH) / AMAH))

    # ----- הטבעות: ששה סדרים של ארבע ארבע, במקום הטבעות -----
    tabaot = []
    for i in range(TABAOT_SDARIM):
        ty = y_tabaot0 + BM_TABAOT * (i + 0.5) / TABAOT_SDARIM
        for k in range(TABAOT_BESEDER):
            tx = (k - (TABAOT_BESEDER - 1) / 2) * TABAOT_REVACH_X
            # קשת חצי עיגול שעומדת על הרצפה; החצי התחתון נעוץ ברצפה
            bpy.ops.mesh.primitive_torus_add(major_radius=TABAOT_KESHET_R * T, minor_radius=TABAOT_OVI / 2 * T,
                                             major_segments=24, minor_segments=8,
                                             location=(tx * T, ty * T, 0), rotation=(math.radians(90), 0, 0))
            o = bpy.context.active_object
            bm = bmesh.new()
            bm.from_mesh(o.data)
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if (o.matrix_world @ v.co).z < -TABAOT_OVI * T], context='VERTS')
            bm.to_mesh(o.data)
            bm.free()
            o.data.materials.append(bm_barzel)
            try:
                bpy.ops.object.shade_smooth()
            except Exception:
                pass
            tabaot.append(o)
    bm_join("TB_Tabaot", tabaot)
    print("Tabaot: %d sdarim shel %d, be-y %.1f-%.1f amot" % (TABAOT_SDARIM, TABAOT_BESEDER,
          y_tabaot0 / AMAH, (y_tabaot0 + BM_TABAOT) / AMAH))

    # ----- רצפה (רקע בלבד) -----
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, -15, 0))
    bpy.context.active_object.name = "Ritzpa"
    bpy.context.active_object.data.materials.append(floor)

    # ----- אור: שמש נמוכה וחמה של בוקר, ושמיים -----
    bpy.ops.object.light_add(type='SUN', location=(60, -40, 60))
    sun = bpy.context.active_object
    sun.name = "Shemesh"
    sun.data.energy = 3.2
    sun.data.color = (1.0, 0.86, 0.68)
    sun.data.angle = math.radians(2.0)            # צללים מעט רכים
    sun.rotation_euler = (math.radians(62), 0.0, math.radians(55))   # מאירה ממזרח-דרום
    world = bpy.context.scene.world or bpy.data.worlds.new("World")
    bpy.context.scene.world = world
    try:
        world.use_nodes = True
    except Exception:
        pass
    if world.node_tree and "Background" in world.node_tree.nodes:
        wnt = world.node_tree
        bg = wnt.nodes["Background"]
        bg.inputs[0].default_value = (0.50, 0.62, 0.85, 1)
        bg.inputs[1].default_value = 0.6
        try:   # שמיים מדורגים: בהירים באופק, כחולים למעלה
            tc = wnt.nodes.new('ShaderNodeTexCoord')
            sep = wnt.nodes.new('ShaderNodeSeparateXYZ')
            wnt.links.new(tc.outputs['Generated'], sep.inputs[0])
            r = ramp_node(wnt, [(0.0, (0.95, 0.80, 0.66)), (0.12, (0.80, 0.80, 0.85)),
                                (0.6, (0.30, 0.48, 0.80))])
            wnt.links.new(sep.outputs['Z'], r.inputs[0])
            wnt.links.new(r.outputs[0], bg.inputs[0])
        except Exception as ex:
            print("sky fallback:", ex)

    # ----- מצלמה: מבט מדרום-מערב -----
    bpy.ops.object.empty_add(location=(2, -8, 7))
    target = bpy.context.active_object
    target.name = "Camera_Target"
    bpy.ops.object.camera_add(location=(52, -62, 36))
    cam = bpy.context.active_object
    cam.name = "Matzlema"
    cam.data.clip_end = 2000
    con = cam.constraints.new(type='TRACK_TO')
    con.target = target
    con.track_axis = 'TRACK_NEGATIVE_Z'
    con.up_axis = 'UP_Y'
    bpy.context.scene.camera = cam

    print("Mizbeach: gova %d tefachim, maaracha be-gova %d, chut ha-sikra be-gova %d"
          % (z_keren, z_top, z_sikra))
    print("Kevesh: orech %.2f amot, gova %d tefachim"
          % ((y_end - y_foot) / AMAH, KEVESH_H))

    # ----- תצוגה: צבעים אמיתיים בחלון התלת-ממד, ולבן שנשאר לבן -----
    try:
        bpy.context.scene.view_settings.view_transform = 'AgX'
        bpy.context.scene.view_settings.look = 'AgX - Medium High Contrast'
        bpy.context.scene.view_settings.exposure = 0.0
    except Exception:
        pass
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                for space in area.spaces:
                    if space.type == 'VIEW_3D':
                        space.shading.type = 'MATERIAL'


# ======================================================================
# חלק ב: ההיכל (לשעבר heichal_02.py)
# ======================================================================
def heichal():
    # ההיכל - שלב א: המעטפת מבחוץ, האולם, הקודש וקודש הקדשים, הכלים
    # גרסה 02 (8.12.2026): שיש תכלכל בעורקים כגלים; הפנים והמנורה כבסרט "אל המקדש בעקבות התמיד" (חלק ב, 4:20-9:00, 16:20-18:00).
    # המרקמים: make_textures.py יוצר אותם לתיקייה textures_heichal (משתנה הסביבה HEICHAL_TEXTURES).
    # המידות: רמב"ם הלכות בית הבחירה פרקים ג, ד, ו (ומשנה מידות פרקים ג-ד במקום שצוין).
    # העיצוב החיצוני: כדגם בית המקדש שבמוזיאון ישראל (הכרעת ידידיה 8.12.2026) -
    # שיש לבן, חצאי עמודים בחזית (שני הפנימיים ורדרדים), כותרות זהב, אפריז זהב, וחודי זהב בראש.
    #
    # יחידה אחת = אמה. ציר X = מזרח, Y = צפון, Z = גובה.
    # נקודת האפס = מרכז המזבח, על רצפת העזרה (כמו mizbeach_12.py ו-beit_hamoked_01.py).
    #
    # שלב ב (עוד לא נבנה): 38 התאים, המסיבה, המהלך על גגות התאים והעלייה. בשלב הזה הם בנוי אטום.
    #
    # שמות העצמים: HK_...  קבוצות להצגה והסתרה:
    #   HK_Guf     הבניין עד גובה תקרת הקודש
    #   HK_Elyon   כל מה שמעל תקרת הקודש (מסתירים כדי לראות את הפנים)
    #   HK_Maalot  י"ב המעלות
    #   HK_Delatot דלתות השער הגדול והפשפשים
    #   HK_Parochet שתי הפרוכות
    #   HK_Kelim   המנורה, השולחן, מזבח הזהב, שולחנות האולם, אבן השתייה

    import bpy
    import math
    import os
    from mathutils import Vector

    STANDALONE = True   # כל חלק נבנה בסצנה ריקה; החלקים הקודמים שמורים בצד (ראו build למטה)

    # ===================================================================== מקום
    MIZBEACH = 32.0
    # רמב"ם ה, יב: "מן האולם ולמזבח שתים ועשרים... המזבח שלושים ושתים"
    BEIN_ULAM_LAMIZBEACH = 22.0
    XE = -(MIZBEACH / 2 + BEIN_ULAM_LAMIZBEACH)        # -38: פני חזית האולם (מזרח)
    # רמב"ם ה, יג-טו: מן הכותל הצפוני עד המזבח 60.5; רוחב העזרה 135 (ה, ד).
    # --- חשבון, לא מפורש: ציר ההיכל באמצע רוחב העזרה (כמודל הקודם) ---
    KOTEL_TZAFON_Y = MIZBEACH / 2 + 60.5               # 76.5
    CY = KOTEL_TZAFON_Y - 135.0 / 2                    # +9: ציר ההיכל, 9 אמות צפונה ממרכז המזבח

    # ===================================================================== מידות מפורשות
    ORECH = 100.0          # ד, ג: מאה על מאה ברום מאה
    ROCHAV_ULAM = 100.0    # ד, ה; ד, ט: רחב מלפניו
    ROCHAV_GUF = 70.0      # ד, ט: וצר מאחוריו
    # חשבון האורך ממזרח למערב (ד, ד):
    KOTEL_ULAM = 5.0
    ULAM = 11.0
    KOTEL_SHAAR = 6.0      # כותל ההיכל שבו השער
    KODESH = 40.0
    BEIN_PAROCHOT = 1.0    # אמה טרקסין; בבית שני שתי פרוכות
    KK = 20.0              # קודש הקדשים
    # ממערב לו: כותל 6, תא 6, כותל 5 (שלב ב) - יחד 17
    ROCHAV_PNIM = 20.0     # רוחב הקודש וקודש הקדשים (ד, ה)
    # חשבון הרום (ד, ג): 6 אוטם, 40 כתלים, 1 כיור, 2 בית דילפא, 1 תקרה, 1 מעזיבה,
    #                    40 עלייה, 1, 2, 1, 1, 3 מעקה, 1 כלה עורב
    OTEM = 6.0             # גם ו, ד-ה: רצפת ההיכל גבוהה 6 מעזרת הכהנים (י"ב מעלות)
    GOVA_KODESH = 40.0
    Z_RITZPA = OTEM                         # 6
    Z_TIKRA = OTEM + GOVA_KODESH            # 46: תקרת הקודש
    Z_ALIYA = Z_TIKRA + 5.0                 # 51: רצפת העלייה
    Z_GAG = Z_ALIYA + 40.0 + 5.0            # 96: פני הגג
    MAAKE = 3.0                             # 96 עד 99
    KALE_OREV = 1.0                         # 99 עד 100
    # פתח האולם (ד, ח): רוחב 20, גובה 40, בלי דלתות
    PETACH_ULAM_W, PETACH_ULAM_H = 20.0, 40.0
    # חמש מלתראות (ד, ח). האורכים לפי משנה מידות ג, ז: התחתונה עודפת על הפתח אמה מכל צד,
    # וכל אחת עודפת על שתחתיה אמה מכל צד (22 עד 30), ונדבך של אבנים בין כל אחת ואחת.
    MALTERAOT = 5
    # השער הגדול (ד, ו): רוחב 10, גובה 20, ארבע דלתות
    SHAAR_W, SHAAR_H = 10.0, 20.0
    # י"ב מעלות (ו, ד): רום מעלה חצי אמה ושלחה חצי אמה
    MAALA = 0.5
    # הכרעת ידידיה (מסמך המידות): 20 למעלה, 32 למטה, עולים משלושה צדדים
    MAALOT = 12

    # ===================================================================== ערכים זמניים - לאישור
    ULAM_ROCHAV_PNIM = 90.0     # חלל האולם מצפון לדרום (100 פחות כותל 5 מכל צד)
    Z_TIKRAT_ULAM = 91.0        # גובה חלל האולם - לא נאמר; זמני
    PISHPASH_W, PISHPASH_H = 2.5, 6.0    # מסמך המידות (לאישור)
    PISHPASH_MIN_HATZIR = 19.0           # מרכז הפשפש מן הציר: כנגד התא (כותל 6 + חצי תא)
    OVI_DELET = 0.3
    # הכלים (מסמך המידות - אישרת): השולחן והמנורה 6 אמות מן הפרוכת ו-5 מן הציר; המזבח 11 מן הפרוכת
    KLI_MIN_HAPAROCHET = 6.0
    KLI_MIN_HATZIR = 5.0
    MIZBEACH_ZAHAV_MIN_HAPAROCHET = 11.0
    KANIM_YESHARIM = True       # קני המנורה ישרים באלכסון (כציור הרמב"ם בפירוש המשנה). False = מעוגלים. לאישור
    EVEN_SHTIYA = (3.0, 2.0)    # אורך ורוחב אבן השתייה - לא נאמר; זמני
    EVEN_SHTIYA_H = 0.125       # שלוש אצבעות (משנה יומא ה, ב)
    ZAHAV_BIFNIM = True         # כותלי הקודש וקודש הקדשים טוחים בזהב (משנה מידות ד, א). לאישור

    # ----- עיצוב חיצוני כדגם מוזיאון ישראל (קישוט - אינו מן המקור) -----
    BLITAT_MASAD = 1.0          # המסד (כנגד האוטם) בולט אמה מן הכותל, והעמודים עומדים עליו
    AMUD_R = 2.2                # רדיוס חצאי העמודים שבחזית
    AMUD_BOLET = 1.0            # כמה העמוד בולט מפני הכותל
    AMUD_Y = (27.0, 47.3)       # מרחק העמודים מן הציר: הפנימיים (ורדרדים) והחיצוניים
    Z_KOTERET = 73.0            # ראש גוף העמוד; הכותרת עד 80
    Z_ARCHITRAV = 80.0
    Z_AFRIZ = 84.0              # אפריז הזהב 84 עד 89
    Z_KARKOV = 89.0             # הכרכוב 89 עד 96
    UMNA_W, UMNA_BOLET = 3.0, 0.5       # אומנות שטוחות בצדי הבניין
    CHOD_REVACH = 2.5           # רווח בין חודי כלה עורב

    C_SHAYISH = (0.85, 0.92, 0.96)
    C_MASAD = (0.78, 0.86, 0.91)
    C_VAROD = (0.80, 0.52, 0.45)
    C_ZAHAV = (0.86, 0.63, 0.18)
    C_PAROCHET = (0.36, 0.07, 0.11)
    C_ETZ = (0.30, 0.19, 0.10)
    C_RITZPA = (0.95, 0.94, 0.92)

    # ===================================================================== חישובי מקום
    XW = XE - ORECH                         # -138: הכותל המערבי מבחוץ
    X_ULAM_E = XE - KOTEL_ULAM              # -43: פני כותל האולם מבפנים
    X_ULAM_W = X_ULAM_E - ULAM              # -54: קו סוף האולם = פני כותל השער
    X_KODESH_E = X_ULAM_W - KOTEL_SHAAR     # -60
    X_PAROCHET = X_KODESH_E - KODESH        # -100
    X_KK_E = X_PAROCHET - BEIN_PAROCHOT     # -101
    X_KK_W = X_KK_E - KK                    # -121
    HU = ROCHAV_ULAM / 2                    # 50
    HG = ROCHAV_GUF / 2                     # 35
    HP = ROCHAV_PNIM / 2                    # 10

    groups = {}
    mats = {}


    def mat(name, rgb, rough=0.6, metal=0.0):
        if name in mats:
            return mats[name]
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        m.diffuse_color = (rgb[0], rgb[1], rgb[2], 1)
        bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        bsdf.inputs['Base Color'].default_value = (rgb[0], rgb[1], rgb[2], 1)
        bsdf.inputs['Roughness'].default_value = rough
        bsdf.inputs['Metallic'].default_value = metal
        mats[name] = m
        return m


    TEX_DIR = os.path.join(TEXTURES, "heichal")
    ARIACH = {}       # גודל אריח המרקם באמות, לפי שם החומר


    def mat_tex(name, rgb, img, tile, rough=0.5, metal=0.0, nor=None):
        """חומר עם מרקם תמונה. אם הקובץ חסר - נשאר צבע אחיד."""
        m = mat(name, rgb, rough, metal)
        ARIACH[name] = tile
        path = os.path.join(TEX_DIR, img)
        if os.path.exists(path):
            nt = m.node_tree
            bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
            t = nt.nodes.new('ShaderNodeTexImage')
            t.image = bpy.data.images.load(path)
            nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
            if nor and os.path.exists(os.path.join(TEX_DIR, nor)):
                tn = nt.nodes.new('ShaderNodeTexImage')
                tn.image = bpy.data.images.load(os.path.join(TEX_DIR, nor))
                tn.image.colorspace_settings.name = 'Non-Color'
                nm = nt.nodes.new('ShaderNodeNormalMap')
                nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
                nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
        return m


    def cyl_uv(o, cx, cy, tile):
        """מיפוי גלילי לעמוד: סביב ההיקף ולגובה"""
        uv = o.data.uv_layers.active or o.data.uv_layers.new()
        me = o.data
        for poly in me.polygons:
            ang = [math.atan2(me.vertices[me.loops[li].vertex_index].co.y - cy,
                              me.vertices[me.loops[li].vertex_index].co.x - cx) for li in poly.loop_indices]
            wrap = max(ang) - min(ang) > math.pi
            for li, a in zip(poly.loop_indices, ang):
                if wrap and a < 0:
                    a += 2 * math.pi
                v = me.vertices[me.loops[li].vertex_index].co
                uv.data[li].uv = (a / (2 * math.pi), v.z / tile)


    def box_uv(o):
        """מיפוי קופסה לפי מידות העולם, כדי שהמרקם לא יימרח. מדלג על חומרי העמודים (מיפוי גלילי)."""
        me = o.data
        uv = me.uv_layers.active or me.uv_layers.new()
        for poly in me.polygons:
            name = me.materials[poly.material_index].name if me.materials else ""
            if name in ("HK_Amud", "HK_Shayish_Varod"):
                continue
            tile = ARIACH.get(name, 4.0)
            n = poly.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            for li in poly.loop_indices:
                c = me.vertices[me.loops[li].vertex_index].co
                if ax == 0:
                    u, v = c.y, c.z
                elif ax == 1:
                    u, v = c.x, c.z
                else:
                    u, v = c.x, c.y
                uv.data[li].uv = (u / tile, v / tile)


    def reg(o, group):
        if group:
            groups.setdefault(group, []).append(o)
        return o


    def box(group, x0, x1, y0, y1, z0, z1, m):
        if x1 < x0: x0, x1 = x1, x0
        if y1 < y0: y0, y1 = y1, y0
        bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
        o = bpy.context.active_object
        o.scale = (x1 - x0, y1 - y0, z1 - z0)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        o.data.materials.append(m)
        return reg(o, group)


    def cone(group, x, y, z0, z1, r0, r1, m, seg=24, rot_z=0.0):
        bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r0, radius2=r1, depth=z1 - z0,
                                        location=(x, y, (z0 + z1) / 2), rotation=(0, 0, rot_z))
        o = bpy.context.active_object
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        o.data.materials.append(m)
        return reg(o, group)


    def rod(group, p0, p1, r, m, seg=12):
        """גליל בין שתי נקודות"""
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=d.length, location=(p0 + p1) / 2)
        o = bpy.context.active_object
        o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        o.data.materials.append(m)
        return reg(o, group)


    def join(objs, name):
        objs = [o for o in objs if o]
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        o = bpy.context.active_object
        o.name = name
        return o


    def boolean(target, other, op):
        md = target.modifiers.new("B", 'BOOLEAN')
        md.operation = op
        md.solver = 'EXACT'
        md.use_self = True
        md.object = other
        bpy.context.view_layer.objects.active = target
        bpy.ops.object.modifier_apply(modifier=md.name)
        bpy.data.objects.remove(other, do_unlink=True)


    def tzurat_t(group, e, z0, z1, m):
        """גוש בצורת הבניין (אולם רחב וגוף צר), מורחב e מכל צד. מחזיר שני עצמים."""
        a = box(group, X_ULAM_W - e, XE + e, CY - HU - e, CY + HU + e, z0, z1, m)
        b = box(group, XW - e, X_ULAM_W + e, CY - HG - e, CY + HG + e, z0, z1, m)
        return [a, b]


    if STANDALONE:
        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.object.delete()

    # שיש תכלכל, עורקיו כגלי הים (הכרעת ידידיה 8.12.2026, כדגם מוזיאון ישראל)
    M_SHAYISH = mat_tex("HK_Shayish", C_SHAYISH, "shayish_tchelet.jpg", 44.0, 0.35)
    M_AMUD = mat_tex("HK_Amud", C_SHAYISH, "shayish_tchelet.jpg", 40.0, 0.3)
    M_EVEN = mat("HK_Even", (0.95, 0.95, 0.93), 0.3)
    M_MASAD = mat_tex("HK_Masad", C_MASAD, "shayish_tchelet.jpg", 44.0, 0.45)
    M_VAROD = mat_tex("HK_Shayish_Varod", C_VAROD, "shayish_varod.jpg", 14.0, 0.3)
    M_ZAHAV = mat("HK_Zahav", C_ZAHAV, 0.3, 1.0)
    # כבסרט: כותלי הקודש והדלתות זהב מפותח בשריגים
    M_PITUACH = mat_tex("HK_Zahav_Pituach", C_ZAHAV, "zahav_pituach.jpg", 5.0, 0.32, 1.0, nor="zahav_pituach_nor.jpg")
    M_PAROCHET = mat_tex("HK_Parochet", C_PAROCHET, "parochet.jpg", 10.0, 0.9)
    M_ETZ = mat("HK_Etz", C_ETZ, 0.7)
    M_RITZPA = mat_tex("HK_Ritzpa", C_RITZPA, "ritzpa.jpg", 4.0, 0.15)     # מרצפות של 2 אמות, כבסרט
    M_LECHEM = mat("HK_Lechem", (0.78, 0.60, 0.36), 0.8)

    # ===================================================================== גוף הבניין (עד תקרת הקודש)
    a, b = tzurat_t(None, 0, 0, Z_TIKRA, M_SHAYISH)
    boolean(a, b, 'UNION')
    guf = a
    chalalim = [
        box(None, X_ULAM_W, X_ULAM_E, CY - ULAM_ROCHAV_PNIM / 2, CY + ULAM_ROCHAV_PNIM / 2, Z_RITZPA, Z_TIKRA + 1, M_SHAYISH),   # האולם
        box(None, X_ULAM_E - 0.1, XE + 3, CY - PETACH_ULAM_W / 2, CY + PETACH_ULAM_W / 2, Z_RITZPA, Z_RITZPA + PETACH_ULAM_H + 1, M_SHAYISH),  # פתח האולם
        box(None, X_KODESH_E - 0.1, X_ULAM_W + 0.1, CY - SHAAR_W / 2, CY + SHAAR_W / 2, Z_RITZPA, Z_RITZPA + SHAAR_H, M_SHAYISH),  # השער הגדול
        box(None, X_KK_W, X_KODESH_E, CY - HP, CY + HP, Z_RITZPA, Z_TIKRA + 1, M_SHAYISH),   # הקודש, האמה וקודש הקדשים
    ]
    for s in (1, -1):   # שקעי הפשפשים בכותל שבין האולם להיכל
        yc = CY + s * PISHPASH_MIN_HATZIR
        chalalim.append(box(None, X_ULAM_W - 0.8, X_ULAM_W + 0.1, yc - PISHPASH_W / 2, yc + PISHPASH_W / 2,
                            Z_RITZPA, Z_RITZPA + PISHPASH_H, M_SHAYISH))
    for c in chalalim:
        boolean(guf, c, 'DIFFERENCE')
    guf.name = "HK_Guf_Kotel"
    reg(guf, "HK_Guf")

    # המסד שכנגד האוטם - בולט מעט (קישוט)
    for o in tzurat_t("HK_Guf", BLITAT_MASAD, 0, OTEM, M_MASAD):
        pass

    # רצפות
    box("HK_Guf", X_ULAM_W, XE, CY - ULAM_ROCHAV_PNIM / 2, CY + ULAM_ROCHAV_PNIM / 2, Z_RITZPA, Z_RITZPA + 0.02, M_RITZPA)
    box("HK_Guf", X_KK_W, X_ULAM_W, CY - HP, CY + HP, Z_RITZPA, Z_RITZPA + 0.02, M_RITZPA)

    # ציפוי הזהב שבפנים (מידות ד, א) - לוחות דקים על הכתלים
    if ZAHAV_BIFNIM:
        t = 0.04
        for s in (1, -1):
            box("HK_Guf", X_KK_W, X_KODESH_E, CY + s * HP, CY + s * (HP - t), Z_RITZPA, Z_TIKRA, M_PITUACH)
        box("HK_Guf", X_KK_W, X_KK_W + t, CY - HP, CY + HP, Z_RITZPA, Z_TIKRA, M_PITUACH)
        for s in (1, -1):   # כותל השער מבפנים, משני צדי השער ומעליו
            box("HK_Guf", X_KODESH_E - t, X_KODESH_E, CY + s * SHAAR_W / 2, CY + s * HP, Z_RITZPA, Z_TIKRA, M_PITUACH)
        box("HK_Guf", X_KODESH_E - t, X_KODESH_E, CY - SHAAR_W / 2, CY + SHAAR_W / 2, Z_RITZPA + SHAAR_H, Z_TIKRA, M_PITUACH)

    # ===================================================================== החלק העליון (מעל תקרת הקודש)
    a, b = tzurat_t(None, 0, Z_TIKRA, Z_GAG, M_SHAYISH)
    boolean(a, b, 'UNION')
    elyon = a
    boolean(elyon, box(None, X_ULAM_W, X_ULAM_E, CY - ULAM_ROCHAV_PNIM / 2, CY + ULAM_ROCHAV_PNIM / 2,
                       Z_TIKRA - 1, Z_TIKRAT_ULAM, M_SHAYISH), 'DIFFERENCE')
    elyon.name = "HK_Elyon_Kotel"
    reg(elyon, "HK_Elyon")
    if ZAHAV_BIFNIM:   # תקרת הקודש
        box("HK_Elyon", X_KK_W, X_KODESH_E, CY - HP, CY + HP, Z_TIKRA, Z_TIKRA + 0.04, M_PITUACH)

    # האנטבלטורה: ארכיטרב, אפריז זהב, כרכוב
    tzurat_t("HK_Elyon", 0.6, Z_ARCHITRAV, Z_AFRIZ, M_SHAYISH)
    tzurat_t("HK_Elyon", 0.45, Z_AFRIZ, Z_KARKOV, M_PITUACH)
    tzurat_t("HK_Elyon", 1.0, Z_KARKOV, Z_KARKOV + 1.5, M_SHAYISH)
    tzurat_t("HK_Elyon", 1.6, Z_KARKOV + 1.5, Z_KARKOV + 3.5, M_SHAYISH)
    tzurat_t("HK_Elyon", 2.0, Z_KARKOV + 3.5, Z_GAG, M_SHAYISH)
    tzurat_t("HK_Elyon", 1.9, Z_GAG - 0.5, Z_GAG + 0.05, M_SHAYISH)      # פני הגג

    # המעקה (3 אמות) וכלה עורב (אמה) - ד, ג. כדגם: חודי זהב.
    def maake_vechodim():
        e = 2.0 - 0.5          # ציר המעקה, מעט פנימה משפת הכרכוב
        pts = [(XE + e, CY - HU - e), (XE + e, CY + HU + e), (X_ULAM_W - e, CY + HU + e), (X_ULAM_W - e, CY + HG + e),
               (XW - e, CY + HG + e), (XW - e, CY - HG - e), (X_ULAM_W - e, CY - HG - e), (X_ULAM_W - e, CY - HU - e)]
        chodim = []
        n = len(pts)
        for i in range(n):
            (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % n]
            ex = 0.5 if abs(y1 - y0) < 1e-6 else -0.5     # קטעים לאורך X מכסים את הפינות; האחרים נעצרים לפניהן
            box("HK_Elyon", min(x0, x1) - 0.5, max(x0, x1) + 0.5, min(y0, y1) + (-0.5 if ex > 0 else 0.5),
                max(y0, y1) + (0.5 if ex > 0 else -0.5), Z_GAG, Z_GAG + MAAKE, M_SHAYISH)
            L = math.hypot(x1 - x0, y1 - y0)
            k = max(1, round(L / CHOD_REVACH))
            for j in range(k):
                f = j / k
                chodim.append(cone(None, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, Z_GAG + MAAKE, Z_GAG + MAAKE + KALE_OREV,
                                   0.62, 0.0, M_ZAHAV, seg=4, rot_z=math.pi / 4))
        o = join(chodim, "HK_Kale_Orev")
        reg(o, "HK_Elyon")


    maake_vechodim()

    # חמש המלתראות שמעל פתח האולם - זהב (כהכרעתך במסמך המידות)
    for i in range(MALTERAOT):
        hw = PETACH_ULAM_W / 2 + 1 + i
        z = Z_RITZPA + PETACH_ULAM_H + 2 * i
        box("HK_Elyon", XE - 0.5, XE + 0.35, CY - hw, CY + hw, z, z + 1, M_ZAHAV)


    # ===================================================================== העמודים והאומנות (קישוט כדגם)
    def amud(y, face, m, axis='E'):
        """חצי עמוד על פני כותל. axis='E': על החזית המזרחית; 'N'/'S': על צד האולם (אז y הוא X)."""
        if axis == 'E':
            cx, cy = XE - (AMUD_R - AMUD_BOLET), y
        elif axis == 'N':
            cx, cy = y, CY + HU - (AMUD_R - AMUD_BOLET)
        else:
            cx, cy = y, CY - HU + (AMUD_R - AMUD_BOLET)
        r = AMUD_R
        box("HK_Guf", cx - r - 0.3, cx + r + 0.3, cy - r - 0.3, cy + r + 0.3, OTEM, OTEM + 1.0, M_SHAYISH)        # בסיס
        for o in (cone("HK_Guf", cx, cy, OTEM + 1.0, OTEM + 1.8, r + 0.25, r, m, seg=28),
                  cone("HK_Guf", cx, cy, OTEM + 1.8, Z_TIKRA - 0.01, r, r * 0.96, m, seg=28),
                  cone("HK_Elyon", cx, cy, Z_TIKRA, Z_KOTERET, r * 0.96, r * 0.9, m, seg=28)):
            cyl_uv(o, cx, cy, 14.0 if m is M_VAROD else 40.0)
        # כותרת זהב
        cone("HK_Elyon", cx, cy, Z_KOTERET, Z_KOTERET + 0.8, r * 0.9 + 0.3, r * 0.9 + 0.3, M_ZAHAV, seg=28)
        cone("HK_Elyon", cx, cy, Z_KOTERET + 0.8, Z_ARCHITRAV - 1.0, r * 0.95, r + 0.9, M_ZAHAV, seg=28)
        box("HK_Elyon", cx - r - 1.0, cx + r + 1.0, cy - r - 1.0, cy + r + 1.0, Z_ARCHITRAV - 1.0, Z_ARCHITRAV, M_ZAHAV)


    for s in (1, -1):
        amud(CY + s * AMUD_Y[0], 'E', M_VAROD)
        amud(CY + s * AMUD_Y[1], 'E', M_AMUD)

    _umna_n = [0]


    def umna(x0, x1, y0, y1):
        _umna_n[0] += 1
        dz = 0.03 * (_umna_n[0] % 2)          # שלא יהיו פנים חופפים בפינות
        box("HK_Guf", x0, x1, y0, y1, OTEM, Z_TIKRA, M_SHAYISH)
        box("HK_Elyon", x0, x1, y0, y1, Z_TIKRA, Z_ARCHITRAV - 1.5, M_SHAYISH)
        e = 0.25 - dz
        box("HK_Elyon", x0 - e, x1 + e, y0 - e, y1 + e, Z_ARCHITRAV - 1.5 - dz, Z_ARCHITRAV - dz, M_ZAHAV)


    # בדגם צדי הבניין חלקים; אומנות רק בפינות
    for s in (1, -1):
        yf = CY + s * HG                                  # פינות הגוף במערב
        umna(XW, XW + UMNA_W, yf, yf + s * UMNA_BOLET)
        umna(XW - UMNA_BOLET, XW, yf - s * UMNA_W, yf)
        yu = CY + s * HU                                  # צדי האולם
        umna(X_ULAM_W, X_ULAM_W + UMNA_W, yu, yu + s * UMNA_BOLET)
        umna(X_ULAM_W - UMNA_BOLET, X_ULAM_W, yu - s * UMNA_W, yu)   # כתפי האולם הפונות מערבה
    # מסגרת פתח האולם כדגם: מסגרות מדורגות, זו בתוך זו
    MISGAROT = 4
    for k in range(MISGAROT):
        w0, w1 = 1.1 * k, 1.1 * (k + 1)
        d = 0.2 * (k + 1)
        for s in (1, -1):
            y0 = CY + s * (PETACH_ULAM_W / 2 + w0)
            box("HK_Guf", XE, XE + d, y0, y0 + s * 1.1, OTEM, Z_TIKRA, M_SHAYISH)
            box("HK_Elyon", XE, XE + d, y0, y0 + s * 1.1, Z_TIKRA, Z_TIKRA + 2 * MALTERAOT + 0.5 + w0, M_SHAYISH)
        hw = PETACH_ULAM_W / 2 + w1
        zt = Z_TIKRA + 2 * MALTERAOT + 0.5
        box("HK_Elyon", XE, XE + d, CY - hw, CY + hw, zt + w0, zt + w1, M_SHAYISH)

    # ===================================================================== י"ב המעלות
    maalot = []
    for j in range(1, MAALOT + 1):
        e = MAALA * (MAALOT + 1 - j)          # j=12: שפה של חצי אמה בגובה רצפת האולם; j=1: 6 אמות
        hw = PETACH_ULAM_W / 2 + e            # 10.5 למעלה ... 16 למטה (רוחב 32)
        maalot.append(box(None, XE, XE + e, CY - hw, CY + hw, MAALA * (j - 1), MAALA * j + (0.02 if j == MAALOT else 0), M_SHAYISH))
    reg(join(maalot, "HK_Maalot_Ulam"), "HK_Maalot")

    # ===================================================================== הדלתות
    # ארבע דלתות לשער הגדול (ד, ו): שתיים בחוץ ושתיים בפנים. מוצגות פתוחות.
    # משנה מידות ד, א: החיצונות נפתחות לתוך הפתח לכסות עוביו של כותל, והפנימיות לתוך הבית לכסות אחר הדלתות.
    LEAF = SHAAR_W / 2
    for s in (1, -1):
        ys = CY + s * SHAAR_W / 2
        box("HK_Delatot", X_ULAM_W - LEAF, X_ULAM_W, ys, ys - s * OVI_DELET, Z_RITZPA, Z_RITZPA + SHAAR_H, M_PITUACH)
        box("HK_Delatot", X_KODESH_E - OVI_DELET, X_KODESH_E, ys, ys + s * LEAF, Z_RITZPA, Z_RITZPA + SHAAR_H, M_PITUACH)
        yc = CY + s * PISHPASH_MIN_HATZIR      # הפשפשים - סגורים
        box("HK_Delatot", X_ULAM_W - 0.6, X_ULAM_W - 0.45, yc - PISHPASH_W / 2, yc + PISHPASH_W / 2,
            Z_RITZPA, Z_RITZPA + PISHPASH_H, M_PITUACH)

    # ===================================================================== הפרוכות
    for x in (X_PAROCHET, X_KK_E):
        box("HK_Parochet", x - 0.04, x + 0.04, CY - HP, CY + HP, Z_RITZPA, Z_TIKRA, M_PAROCHET)


    # ===================================================================== הכלים
    T = 1.0 / 6.0     # טפח


    def menora(x, y):
        """ג, י: גובה המנורה 18 טפחים. ג, יב: נרותיה בין הצפון לדרום (שורת הקנים מצפון לדרום).
        הצורה כבסרט: קנים ישרים באלכסון היוצאים מן הקנה האמצעי, כפתור בכל מוצא, גביעים מעוטרים בראש."""
        parts = []
        z0 = Z_RITZPA
        H = 18 * T
        ZG = H - 3.2 * T                                         # מכאן ולמעלה הגביע והנר
        parts.append(cone(None, x, y, z0, z0 + 0.5 * T, 2.6 * T, 2.6 * T, M_ZAHAV, seg=24))    # הבסיס
        parts.append(cone(None, x, y, z0 + 0.5 * T, z0 + 1.6 * T, 2.2 * T, 0.6 * T, M_ZAHAV, seg=24))
        parts.append(rod(None, (x, y, z0 + 1.6 * T), (x, y, z0 + ZG), 0.36 * T, M_ZAHAV))       # הקנה האמצעי
        for k, zk in enumerate((4.0 * T, 6.0 * T, 8.0 * T)):   # שלושה זוגות קנים
            d = (3 - k) * 2.6 * T                                 # החיצוני יוצא מלמטה
            bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.62 * T, location=(x, y, z0 + zk))
            kaf = bpy.context.active_object; kaf.data.materials.append(M_ZAHAV); parts.append(kaf)     # הכפתור
            for s in (1, -1):
                p0 = (x, y, z0 + zk)
                p2 = (x, y + s * d, z0 + ZG)
                if KANIM_YESHARIM:
                    parts.append(rod(None, p0, p2, 0.3 * T, M_ZAHAV))
                else:
                    N = 10
                    prev = p0
                    for i in range(1, N + 1):
                        a = (math.pi / 2) * i / N
                        cur = (x, y + s * d * (1 - math.cos(a)), z0 + zk + (ZG - zk) * math.sin(a))
                        parts.append(rod(None, prev, cur, 0.3 * T, M_ZAHAV, seg=8))
                        prev = cur
        for k in range(-3, 4):                                   # שבעת הגביעים והנרות
            yk = y + k * 2.6 * T
            zz = z0 + ZG
            for (h0, h1, r0, r1) in ((0, 0.5, 0.45, 0.8), (0.5, 0.9, 0.8, 0.55), (0.9, 1.4, 0.55, 0.85), (1.4, 1.8, 0.85, 0.6),
                                     (1.8, 2.3, 0.6, 0.9), (2.3, 3.2, 0.9, 1.0)):
                parts.append(cone(None, x, yk, zz + h0 * T, zz + h1 * T, r0 * T, r1 * T, M_ZAHAV, seg=12))
        reg(join(parts, "HK_Menora"), "HK_Kelim")
        # ג, יא: אבן לפני המנורה ובה שלוש מעלות. כבסרט: שלוש מעלות עגולות של שיש. המידה והצד (ממזרח) זמניים.
        even = []
        for i in range(3):
            even.append(cone(None, x + 9 * T, y, z0 + i * 1.5 * T, z0 + (i + 1) * 1.5 * T,
                             (5.5 - 1.5 * i) * T, (5.5 - 1.5 * i) * T, M_EVEN, seg=32))
        reg(join(even, "HK_Even_Menora"), "HK_Kelim")


    def shulchan(x, y, m, name, L=12 * T, W=6 * T, Hs=9 * T, lechem=False):
        """ג, יב: השולחן אורכו 12 טפחים ורוחבו 6, ואורכו לאורך הבית. גובהו אמה וחצי (9 טפחים)."""
        parts = [box(None, x - L / 2, x + L / 2, y - W / 2, y + W / 2, Z_RITZPA + Hs - T, Z_RITZPA + Hs, m)]
        for sx in (1, -1):
            for sy in (1, -1):
                lx, ly = x + sx * (L / 2 - 0.6 * T), y + sy * (W / 2 - 0.6 * T)
                parts.append(box(None, lx - 0.4 * T, lx + 0.4 * T, ly - 0.4 * T, ly + 0.4 * T, Z_RITZPA, Z_RITZPA + Hs - T, m))
        parts.append(box(None, x - L / 2 + 0.3 * T, x + L / 2 - 0.3 * T, y - W / 2 + 0.3 * T, y + W / 2 - 0.3 * T,
                         Z_RITZPA + Hs - 2 * T, Z_RITZPA + Hs - T, m))          # המסגרת
        if lechem:      # כבסרט: שני סדרים של לחם הפנים, שש בכל סדר
            for sx in (1, -1):
                for i in range(6):
                    parts.append(box(None, x + sx * 0.28 * L - 0.17 * L, x + sx * 0.28 * L + 0.17 * L, y - W * 0.4, y + W * 0.4,
                                     Z_RITZPA + Hs + i * 0.75 * T + 0.1 * T, Z_RITZPA + Hs + (i + 1) * 0.75 * T, M_LECHEM))
        reg(join(parts, name), "HK_Kelim")


    def mizbeach_zahav(x, y):
        """ג, יז: מזבח הקטורת אמה על אמה. גובהו אמתיים (שמות ל, ב)."""
        parts = [box(None, x - 0.5, x + 0.5, y - 0.5, y + 0.5, Z_RITZPA, Z_RITZPA + 2.0, M_ZAHAV),
                 box(None, x - 0.56, x + 0.56, y - 0.56, y + 0.56, Z_RITZPA + 1.85, Z_RITZPA + 1.98, M_ZAHAV)]   # הזר
        for sx in (1, -1):
            for sy in (1, -1):
                parts.append(box(None, x + sx * 0.5, x + sx * 0.36, y + sy * 0.5, y + sy * 0.36,
                                 Z_RITZPA + 2.0, Z_RITZPA + 2.18, M_ZAHAV))       # הקרנות
        for i in range(9):          # הזר כבסרט: שורת חודים קטנים סביב
            f = -0.5 + (i + 0.5) / 9
            for (px, py) in ((x + f, y - 0.53), (x + f, y + 0.53), (x - 0.53, y + f), (x + 0.53, y + f)):
                parts.append(cone(None, px, py, Z_RITZPA + 2.0, Z_RITZPA + 2.07, 0.04, 0.0, M_ZAHAV, seg=4))
        reg(join(parts, "HK_Mizbeach_Zahav"), "HK_Kelim")


    XK = X_PAROCHET + KLI_MIN_HAPAROCHET                    # -94
    menora(XK, CY - KLI_MIN_HATZIR)                         # א, ז: המנורה בדרום
    shulchan(XK, CY + KLI_MIN_HATZIR, M_ZAHAV, "HK_Shulchan", lechem=True)   # השולחן בצפון
    mizbeach_zahav(X_PAROCHET + MIZBEACH_ZAHAV_MIN_HAPAROCHET, CY)   # ג, יז: משוך מבין השולחן והמנורה לחוץ
    # ג, טז: שני שולחנות באולם מבפנים על פתח הבית, של שיש ושל זהב. הצד זמני: השיש בצפון.
    shulchan(X_ULAM_W + 2.0, CY + SHAAR_W / 2 + 2.5, M_SHAYISH, "HK_Shulchan_Shayish")
    shulchan(X_ULAM_W + 2.0, CY - SHAAR_W / 2 - 2.5, M_ZAHAV, "HK_Shulchan_Zahav_Ulam")
    # ד, א: אבן השתייה בקודש הקדשים במערבו
    box("HK_Kelim", X_KK_W + 2.0, X_KK_W + 2.0 + EVEN_SHTIYA[1], CY - EVEN_SHTIYA[0] / 2, CY + EVEN_SHTIYA[0] / 2,
        Z_RITZPA, Z_RITZPA + EVEN_SHTIYA_H, M_MASAD).name = "HK_Even_Shtiya"

    # כבסרט: שרשרות זהב תלויות באולם (משנה מידות ג, ח: שרשרות של זהב קבועות בתקרת האולם). המקום והמספר זמניים.
    sharsharot = []
    for s in (1, -1):
        for dy in (8.0, 11.0):
            xs, ys = (X_ULAM_W + X_ULAM_E) / 2, CY + s * (SHAAR_W / 2 + dy)
            for i in range(int((Z_TIKRAT_ULAM - Z_RITZPA - 3.0) / 0.6)):
                z = Z_TIKRAT_ULAM - 0.3 - i * 0.6
                sharsharot.append(box(None, xs - (0.14 if i % 2 else 0.04), xs + (0.14 if i % 2 else 0.04),
                                      ys - (0.04 if i % 2 else 0.14), ys + (0.04 if i % 2 else 0.14), z - 0.36, z, M_ZAHAV))
    reg(join(sharsharot, "HK_Sharsharot"), "HK_Elyon")

    # ===================================================================== איחוד לקבוצות
    final = {}
    for g, objs in groups.items():
        by_named = [o for o in objs if o.name.startswith("HK_")]
        rest = [o for o in objs if not o.name.startswith("HK_")]
        if g in ("HK_Kelim",):
            continue                      # הכלים נשארים עצמים נפרדים
        if rest:
            if g in ("HK_Guf", "HK_Elyon"):
                # הכותל (תוצאת חיתוך) נשאר נפרד; שאר החלקים מאוחדים
                j = join(rest, g + "_Pratim")
            else:
                j = join(rest, g)
            final[g] = j
    bpy.ops.object.select_all(action='DESELECT')
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.name.startswith("HK_"):
            box_uv(o)
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.name.startswith("HK_"):   # רק ההיכל (המזבח עגול ומוחלק)
            for p in o.data.polygons:
                p.use_smooth = False
    print("HEICHAL: %d objects, %d faces" % (len([o for o in bpy.data.objects if o.name.startswith('HK_')]),
                                             sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')))


# ======================================================================
# חלק ג: בית המוקד (לשעבר beit_hamoked_03.py)
# ======================================================================
def beit_hamoked():
    # בית המוקד - שלב א: הבניין מבחוץ ומבפנים, בדמיון לסרט "קול הלשון - אל המקדש בעקבות התמיד"
    # מקורות: רמב"ם הלכות בית הבחירה ה, ט-י; ח, ה-ו. משנה מידות א, ו-ט. תמיד א, א.
    #
    # יחידה אחת ב-Blender = אמה. כל המידות כאן באמות.
    # ציר X = מזרח, ציר Y = צפון, ציר Z = גובה. נקודת האפס = מרכז המזבח, על רצפת העזרה
    # (אותה נקודת אפס של סקריפט המזבח, כדי ששני החלקים יתחברו לקובץ אחד).
    #
    # גרסה 02 (8.12.2026): נבנה מחדש לפי תמונות הסרט (דקות 5:10, 6:50-9:15, 10:45, 11:40-13:10).
    # מה נלקח מהסרט: גג קמרון מרובע (לא כיפה עגולה), פסי זהב ושתי שורות חלונות מבחוץ,
    # וילון ומעלות עם מעקות בפתח החיל, שני שערי זהב גדולים, ארבע לשכות בגדלים שונים,
    # רובדים מדורגים משני צדי המדורה, המדורה באמצע, מקום המפתחות ליד הלשכה הצפונית מערבית.
    # מה נשאר לפי הכרעותיך: מידות הבניין (36 על 28, גובה 28) ומקומו. הסרט עצמו כמעט ריבועי,
    # ולכן תכנית הפנים של הסרט הותאמה כאן למלבן שלך.

    import bpy
    import bmesh
    import math
    import os
    from mathutils import Vector

    STANDALONE = True   # כל חלק נבנה בסצנה ריקה; החלקים הקודמים שמורים בצד (ראו build למטה)
    TEX_DIR = os.path.join(TEXTURES, "moked")

    # ===== מקום הבניין ביחס למזבח =====
    MIZBEACH = 32.0
    # רמב"ם בית הבחירה ה, יג-טו: מן הכותל הצפוני - 8 עד בית המטבחיים, 12.5 בית המטבחיים,
    # 8 השולחנות, 24 הטבעות, 8 עד המזבח. סך הכול 60.5 אמה מן הכותל הצפוני עד המזבח.
    KOTEL_TZAFON_Y = MIZBEACH / 2 + 8 + 12.5 + 8 + 24 + 8            # 76.5 צפונה ממרכז המזבח
    # רמב"ם בית הבחירה ה, יב: ממערב - 11 אחורי ההיכל, 100 ההיכל, 22 בין האולם למזבח.
    KOTEL_MAARAV_X = -(MIZBEACH / 2 + 22 + 100 + 11)                # 149 מערבה ממרכז המזבח
    # --- לאישור (מסמך המידות): מרכז בית המוקד 75 אמה מן הכותל המערבי, מול גוף ההיכל.
    #     (בסרט הוא סמוך יותר לחזית האולם; כאן נשארה הכרעתך.)
    MOKED_MIN_HAMAARAV = 75.0

    # ===== מידות הבניין - הכרעתך במסמך המידות =====
    ORECH   = 36.0     # ממזרח למערב
    ROCHAV  = 28.0     # מצפון לדרום
    GOVA    = 28.0     # גובה הכתלים
    CHELEK_BAAZARA = 0.5        # רמב"ם ה, ט-י: חציו בעזרה וחציו בחיל

    # ===== ערכים זמניים - אינם מפורשים במקור (נקבעו לפי הסרט או לפי העין), ממתינים להכרעתך =====
    OVI_KOTEL    = 1.5          # עובי כותלי בית המוקד
    PETACH_W     = 10.0         # שני הפתחים (לעזרה ולחיל): כמידת שערי העזרה, רמב"ם ה, ה
    PETACH_H     = 20.0
    GAG_GOVA     = 6.6          # גובה הקמרון שמעל הכתלים
    CHALON_W     = 1.2          # חלונות מקושתים, שורה עליונה סביב כל הבניין
    CHALON_Z0    = 21.9
    CHALON_Z1    = 24.6         # ועליו קשת
    CHALONOT_NS  = 11           # מספר החלונות בכותל הצפוני ובכותל הדרומי
    CHALONOT_EW  = 9            # מספר החלונות בכותל המזרחי ובכותל המערבי
    CHALON_TACHTON = (2.2, 4.8) # שורה תחתונה של חלונות קטנים, רק בחצי שבחיל (כבסרט)
    KARKOV_Z     = 20.3         # כרכוב הזהב שבפנים, בגובה ראש השערים
    LISHKA_H     = 12.0         # גובה ארבע הלשכות (בסרט: כשלושה חמישיות מגובה השער)
    LISHKA_OVI   = 0.6
    LISHKA_PETACH = (3.0, 6.6)  # פתח הלשכה: רוחב וגובה
    # מקום ארבע הלשכות בתוך הבית, כבסרט (שם אינן שוות): (מן הכותל המערבי, עד, מן הכותל הדרומי, עד)
    # רמב"ם ה, י; מידות א, ו.
    LISHKOT = {
        # שם: (w0, w1, s0, s1, צד הפתח, מקום אמצע הפתח מדרום, סולם)
        "Telaim": (0.0, 6.5, 0.0, 12.5, 'E', 3.2, 1),     # מערבית דרומית: לשכת טלאי קרבן - ארוכה
        "Tevila": (0.0, 11.0, 17.0, 25.0, 'E', 22.6, -1), # צפונית מערבית: בה יורדים לבית הטבילה - גדולה
        "Avanim": (25.5, 33.0, 17.0, 25.0, 'W', 21.0, 0), # מזרחית צפונית: אבני המזבח שגנזו בני חשמונאי
        "Lechem": (28.0, 33.0, 0.0, 5.5, 'W', 2.75, 0),   # דרומית מזרחית: עושי לחם הפנים - קטנה
    }
    # הרובדים (רמב"ם ח, ה; מידות א, ח): בסרט - מדרגות אבן רחבות משני צדי המדורה, עולות אל כותל המערב ואל כותל המזרח
    ROVED_ROM    = 0.35         # רום כל רובד
    # הכרעתך (8.12, סימון על תמונה): רובדים רק בשקעים שבין הלשכות - מקו חזית הלשכות הצפוניות ועד הכותל.
    # בשאר הרצפה שסביב המדורה: פרחי כהונה, "איש כסתו בארץ" (תמיד א, א) - מצעים על הרצפה.
    ROVED_MAARAV = LISHKOT["Tevila"][1]    # חזית הרובדים המערביים: בקו חזית הלשכה הצפונית מערבית (11 מכותל המערב)
    ROVED_MIZRACH = LISHKOT["Avanim"][0]   # חזית הרובדים המזרחיים: בקו חזית הלשכה המזרחית צפונית (25.5 מכותל המערב)
    ROVED_SHELACH = 1.35        # עומק רובד בקירוב (מקום משכב אחד); מתחלק שווה בכל קטע - זמני
    ROVED_TZAFON = 17.0         # הרובדים נמשכים צפונה עד קו הלשכות הצפוניות (מן הסימון שלך)
    ARETZ_MAARAV = 14.6         # מצעי פרחי הכהונה שבמערב: מחזית הרובדים עד 14.6 מכותל המערב - זמני, לפי הסרט
    ARETZ_MIZRACH = 18.4        # מצעי פרחי הכהונה שבמזרח: מ-18.4 מכותל המערב עד חזית הרובדים - זמני, לפי הסרט
    TURIM = ((5.5, 9.33), (9.33, 13.17), (13.17, 17.0), (17.0, 20.2))   # טורי המשכבים, מדרום לצפון
    MEDURA       = (16.5, 11.2) # המדורה: באמצע שבין מזרח למערב, מעט דרומה מן האמצע (בחצי הקדוש)
    MEDURA_R     = 1.75
    MAFTECHOT    = (12.5, 20.8) # מקום המפתחות (מידות א, ט): בסרט - ברצפה, לפני הלשכה הצפונית מערבית
    CHEIL_NAMUCH = 16.0         # החיל נמוך מרצפת העזרה 16 אמה (רמב"ם ו, ב-ג: 12 מעלות, 15 מעלות, ואמה ושלוש מעלות)
    MAALOT_W     = 11.0         # המעלות שמן החיל אל הפתח הצפוני
    MAALA        = 0.5          # רום מעלה ושלחה
    KOTEL_AZARA_OVI = 3.0       # כותל העזרה (הכרעתך: 3 אמות)
    KOTEL_AZARA_H   = 22.0      # גובה כותל העזרה - זמני, לפי העין בסרט
    KOTEL_AZARA_ORECH = 14.0    # כמה מכותל העזרה מוצג מכל צד (רק להמחשת "חציו בפנים")

    # ===== צבעים =====
    C_SHAYISH = (0.86, 0.85, 0.83)   # שיש לבן - כתלים, לשכות, רובדים
    C_LUACH   = (0.66, 0.69, 0.76)   # לוחות שיש אפרפר-כחלחל שבכתלים
    C_ZAHAV   = (0.83, 0.60, 0.18)
    C_KACHOL  = (0.02, 0.04, 0.20)   # הפס הכחול שבו החלונות, והתקרה
    C_KEHE    = (0.05, 0.05, 0.09)   # מסגרות השערים
    C_VILON   = (0.055, 0.03, 0.13)   # וילון החיל - סגול כהה
    C_MATZA   = (0.80, 0.82, 0.86)
    C_KSUT    = (0.60, 0.67, 0.80)
    C_BEGED   = (0.80, 0.74, 0.62)
    C_PECHAM  = (0.03, 0.025, 0.02)
    C_NECHOSHET = (0.45, 0.28, 0.12)

    # ---------------------------------------------------------------- חישובי מקום
    CX = KOTEL_MAARAV_X + MOKED_MIN_HAMAARAV          # מרכז הבניין ממזרח למערב
    X0, X1 = CX - ORECH / 2, CX + ORECH / 2
    Y0 = KOTEL_TZAFON_Y - ROCHAV * CHELEK_BAAZARA      # הכותל הדרומי (בתוך העזרה)
    Y1 = Y0 + ROCHAV                                   # הכותל הצפוני (בחיל)
    CY = (Y0 + Y1) / 2
    B = OVI_KOTEL
    IX0, IX1, IY0, IY1 = X0 + B, X1 - B, Y0 + B, Y1 - B   # החלל הפנימי
    IW, IS = IX1 - IX0, IY1 - IY0                      # 33 על 25
    KAV = KOTEL_TZAFON_Y                               # קו כותל העזרה: מדרום לו קודש, מצפון לו חול
    MX, MY = IX0 + MEDURA[0], IY0 + MEDURA[1]

    groups = {}
    mats = {}


    def mat(name, rgb, rough=0.8, metal=0.0, emit=0.0, tex=None):
        if name in mats:
            return mats[name]
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        m.diffuse_color = (rgb[0], rgb[1], rgb[2], 1)
        bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        bsdf.inputs['Base Color'].default_value = (rgb[0], rgb[1], rgb[2], 1)
        bsdf.inputs['Roughness'].default_value = rough
        bsdf.inputs['Metallic'].default_value = metal
        if emit:
            bsdf.inputs['Emission Color'].default_value = (rgb[0], rgb[1], rgb[2], 1)
            bsdf.inputs['Emission Strength'].default_value = emit
        p = os.path.join(TEX_DIR, tex) if tex else None
        if p and os.path.exists(p):
            t = m.node_tree.nodes.new('ShaderNodeTexImage')
            t.image = bpy.data.images.load(p)
            m.node_tree.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
        mats[name] = m
        return m


    def reg(o, group):
        if group:
            groups.setdefault(group, []).append(o)
        return o


    def box(group, x0, x1, y0, y1, z0, z1, m):
        if x1 < x0: x0, x1 = x1, x0
        if y1 < y0: y0, y1 = y1, y0
        if z1 < z0: z0, z1 = z1, z0
        bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
        o = bpy.context.active_object
        o.scale = (x1 - x0, y1 - y0, z1 - z0)
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=True)
        o.data.materials.append(m)
        return reg(o, group)


    def bx(group, w0, w1, s0, s1, z0, z1, m):
        """תיבה במידות פנים הבית: w = מן הכותל המערבי, s = מן הכותל הדרומי"""
        return box(group, IX0 + w0, IX0 + w1, IY0 + s0, IY0 + s1, z0, z1, m)


    def cyl(group, x, y, z0, z1, r0, r1, m, seg=24, axis='Z', length=None, smooth=False):
        """גליל / חרוט קטום. axis='X' או 'Y': גליל שוכב שמרכזו ב-(x,y,z0) ואורכו length"""
        if axis == 'Z':
            bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r0, radius2=r1, depth=z1 - z0,
                                            location=(x, y, (z0 + z1) / 2))
        else:
            rot = (0, math.pi / 2, 0) if axis == 'X' else (math.pi / 2, 0, 0)
            bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r0, radius2=r1, depth=length,
                                            location=(x, y, z0), rotation=rot)
        o = bpy.context.active_object
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        if smooth:
            bpy.ops.object.shade_smooth()
        o.data.materials.append(m)
        return reg(o, group)


    def rod(group, p0, p1, r, m, seg=6):
        """מוט דק בין שתי נקודות"""
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=d.length, location=(p0 + p1) / 2)
        o = bpy.context.active_object
        o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        o.data.materials.append(m)
        return reg(o, group)


    def mesh_obj(group, verts, faces, m, smooth=False):
        me = bpy.data.meshes.new("m")
        me.from_pydata(verts, [], faces)
        me.update()
        o = bpy.data.objects.new("m", me)
        bpy.context.scene.collection.objects.link(o)
        me.uv_layers.new(name="UVMap")
        me.materials.append(m)
        if smooth:
            for p in me.polygons:
                p.use_smooth = True
        return reg(o, group)


    def prism_yz(group, pts, x0, x1, m):
        """מנסרה: מצולע במישור (y,z) שנמשך בין x0 ל-x1"""
        n = len(pts)
        verts = [(x0, y, z) for y, z in pts] + [(x1, y, z) for y, z in pts]
        faces = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
        for i in range(n):
            j = (i + 1) % n
            faces.append((i, j, n + j, n + i))
        o = mesh_obj(group, verts, faces, m)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(o.data)
        bm.free()
        return o


    def join(objs, name):
        objs = [o for o in objs if o]
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        o = bpy.context.active_object
        o.name = name
        return o


    def cut(target, cutter):
        m = target.modifiers.new("Chituch", 'BOOLEAN')
        m.operation = 'DIFFERENCE'
        m.solver = 'EXACT'
        m.use_self = True
        m.object = cutter
        bpy.context.view_layer.objects.active = target
        bpy.ops.object.modifier_apply(modifier=m.name)


    def uv_fit(o, axis):
        """פורש תמונה אחת על כל הפאה הגדולה (לכנפי השערים). axis = הציר שהכנף פונה אליו"""
        me = o.data
        a = 1 if axis == 0 else 0
        cs = [v.co for v in me.vertices]
        a0, a1 = min(c[a] for c in cs), max(c[a] for c in cs)
        z0, z1 = min(c[2] for c in cs), max(c[2] for c in cs)
        uv = me.uv_layers.active.data
        for p in me.polygons:
            big = abs(p.normal[axis]) > 0.5
            for li in p.loop_indices:
                c = me.vertices[me.loops[li].vertex_index].co
                uv[li].uv = ((c[a] - a0) / (a1 - a0), (c[2] - z0) / (z1 - z0)) if big else (0.03, 0.03)


    def box_uv(o, godel, skip=()):
        """מיפוי אחיד לפי מקום בעולם: תמונה אחת לכל godel אמות. skip = חומרים שהמיפוי שלהם נשמר"""
        me = o.data
        if not me.uv_layers:
            me.uv_layers.new(name="UVMap")
        uv = me.uv_layers.active.data
        names = [s.name if s else "" for s in me.materials]
        for p in me.polygons:
            if names and names[p.material_index] in skip:
                continue
            n = p.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            a, b = [i for i in range(3) if i != ax]
            for li in p.loop_indices:
                c = me.vertices[me.loops[li].vertex_index].co
                uv[li].uv = (c[a] / godel, c[b] / godel)


    def kir(side, inner):
        """מחזיר פונקציה שמניחה לוח על כותל: side = N/S/W/E, inner = מבפנים או מבחוץ.
        a0..a1 לאורך הכותל (X לצפון/דרום, Y למזרח/מערב), z0..z1 גובה, d0..d1 בליטה מפני הכותל."""
        def put(group, a0, a1, z0, z1, d0, d1, m):
            if side == 'S':
                f, s = (IY0, 1) if inner else (Y0, -1)
                return box(group, a0, a1, f + s * d0, f + s * d1, z0, z1, m)
            if side == 'N':
                f, s = (IY1, -1) if inner else (Y1, 1)
                return box(group, a0, a1, f + s * d0, f + s * d1, z0, z1, m)
            if side == 'W':
                f, s = (IX0, 1) if inner else (X0, -1)
                return box(group, f + s * d0, f + s * d1, a0, a1, z0, z1, m)
            f, s = (IX1, -1) if inner else (X1, 1)
            return box(group, f + s * d0, f + s * d1, a0, a1, z0, z1, m)
        return put


    def face_pos(side, inner):
        """מקום פני הכותל והכיוון שאליו הוא פונה"""
        if side == 'S': return (IY0, 1) if inner else (Y0, -1)
        if side == 'N': return (IY1, -1) if inner else (Y1, 1)
        if side == 'W': return (IX0, 1) if inner else (X0, -1)
        return (IX1, -1) if inner else (X1, 1)


    def chalon_cutter(side, c, z0, z1, w):
        """גוף שחותך חלון מקושת דרך כל עובי הכותל"""
        r = w / 2
        L = B + 1.2
        if side in ('N', 'S'):
            y = (Y1 - B / 2) if side == 'N' else (Y0 + B / 2)
            a = box(None, c - r, c + r, y - L / 2, y + L / 2, z0, z1, M_EVEN)
            b = cyl(None, c, y, z1, 0, r, r, M_EVEN, seg=20, axis='Y', length=L)
        else:
            x = (X1 - B / 2) if side == 'E' else (X0 + B / 2)
            a = box(None, x - L / 2, x + L / 2, c - r, c + r, z0, z1, M_EVEN)
            b = cyl(None, x, c, z1, 0, r, r, M_EVEN, seg=20, axis='X', length=L)
        return [a, b]


    def misgeret_chalon(side, inner, c, z0, z1, w):
        """מסגרת זהב סביב חלון: לוח מקושת דק, שהחלון נחתך ממנו"""
        r = w / 2 + 0.16
        a = kir(side, inner)(None, c - r, c + r, z0 - 0.14, z1, -0.02, 0.09, M_ZAHAV)
        f, s = face_pos(side, inner)
        if side in ('N', 'S'):
            b = cyl(None, c, f + s * 0.035, z1, 0, r, r, M_ZAHAV, seg=24, axis='Y', length=0.11)
        else:
            b = cyl(None, f + s * 0.035, c, z1, 0, r, r, M_ZAHAV, seg=24, axis='X', length=0.11)
        return [a, b]


    def zgugit(side, c, z0, z1, w):
        """שני לוחות מאירים בתוך החלון: ענבר כלפי חוץ (כבסרט בלילה), לבן כלפי פנים"""
        r = w / 2 + 0.05
        for inner, m in ((False, M_OR_CHUTZ), (True, M_OR_PNIM)):
            f, s = face_pos(side, inner)
            mid = f - s * B / 2          # אמצע עובי הכותל
            d0, d1 = (0.0, 0.04)
            if side in ('N', 'S'):
                box("Chalonot", c - r, c + r, mid + s * d0, mid + s * d1, z0 - 0.05, z1 + r, m)
            else:
                box("Chalonot", mid + s * d0, mid + s * d1, c - r, c + r, z0 - 0.05, z1 + r, m)


    def lehavot(group, x, y, z, r, n=9):
        """להבות קפואות"""
        for i in range(n):
            a = i * 2.4
            rr = r * (0.20 + 0.09 * (i % 3))
            h = r * (0.8 + 0.32 * (i % 4))
            d = r * (0.5 if i else 0.0)
            cyl(group, x + math.cos(a) * d, y + math.sin(a) * d, z, z + h, rr, 0.0, M_ESH, seg=7)


    # ================================================================== הבנייה
    if STANDALONE:
        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.object.delete()

    M_EVEN = mat("BM_Shayish", C_SHAYISH, 0.45, tex="bm_shayish.jpg")
    M_RITZPA = mat("BM_Ritzpa", (0.80, 0.79, 0.76), 0.3, tex="bm_shayish.jpg")
    M_LUACH = mat("BM_Luach", C_LUACH, 0.4)
    M_ZAHAV = mat("BM_Zahav", C_ZAHAV, 0.32, 1.0)
    M_DELET = mat("BM_Delet", C_ZAHAV, 0.38, 1.0, tex="bm_delet.jpg")
    M_KACHOL = mat("BM_Kachol", C_KACHOL, 0.5)
    M_KEHE = mat("BM_Kehe", C_KEHE, 0.35)
    M_VILON = mat("BM_Vilon", C_VILON, 0.95)
    M_MATZA = mat("BM_Matza", C_MATZA, 0.95)
    M_KSUT = mat("BM_Ksut", C_KSUT, 0.95)
    M_BEGED = mat("BM_Beged", C_BEGED, 0.95)
    M_KAR = mat("BM_Kar", (0.93, 0.93, 0.92), 0.95)
    M_PECHAM = mat("BM_Pecham", C_PECHAM, 1.0)
    M_ETZ = mat("BM_Etz", (0.16, 0.085, 0.04), 0.9)
    M_GACHELET = mat("BM_Gachelet", (0.9, 0.16, 0.02), 1.0, emit=1.2)
    M_ESH = mat("BM_Esh", (1.0, 0.36, 0.04), 1.0, emit=2.2)
    M_NER = mat("BM_Ner", (1.0, 0.75, 0.35), 1.0, emit=5.0)
    M_NECHOSHET = mat("BM_Nechoshet", C_NECHOSHET, 0.4, 1.0)
    M_OR_CHUTZ = mat("BM_Or_Chutz", (1.0, 0.62, 0.28), 1.0, emit=1.6)
    M_OR_PNIM = mat("BM_Or_Pnim", (0.88, 0.93, 1.0), 1.0, emit=1.8)
    M_GAZIT = mat("BM_Gazit", (0.62, 0.62, 0.63), 0.85, tex="bm_gazit.jpg")
    M_GAG = mat("BM_Gag", (0.78, 0.79, 0.82), 0.6)

    # ---- רצפה (מונחת מעט מעל רצפת העזרה כדי שלא יהבהבו זו בזו)
    box("Mivne", IX0, IX1, IY0, IY1, -0.3, 0.02, M_RITZPA)

    # ---- החלונות: רשימת מקומות לכל כותל
    def pizur(a0, a1, n):
        return [a0 + (i + 0.5) * (a1 - a0) / n for i in range(n)]

    CHALONOT = {'N': [], 'S': [], 'W': [], 'E': []}      # (מקום, z0, z1, רוחב)
    for side in "NS":
        for c in pizur(IX0, IX1, CHALONOT_NS):
            CHALONOT[side].append((c, CHALON_Z0, CHALON_Z1, CHALON_W))
    for side in "WE":
        for c in pizur(IY0, IY1, CHALONOT_EW):
            CHALONOT[side].append((c, CHALON_Z0, CHALON_Z1, CHALON_W))
    # שורה תחתונה, כבסרט: שלושה מכל צד של פתח החיל, ושלושה בכל צד בחצי שבחיל
    for dx in (10.0, 12.7, 15.4):
        for sgn in (-1, 1):
            CHALONOT['N'].append((CX + sgn * dx, CHALON_TACHTON[0], CHALON_TACHTON[1], 1.0))
    for s in (18.5, 21.0, 23.5):
        for side in "WE":
            CHALONOT[side].append((IY0 + s, CHALON_TACHTON[0], CHALON_TACHTON[1], 1.0))

    # ---- ארבעת הכתלים, עם שני הפתחים והחלונות
    walls = {
        'S': box(None, X0, X1, Y0, Y0 + B, 0, GOVA, M_EVEN),
        'N': box(None, X0, X1, Y1 - B, Y1, 0, GOVA, M_EVEN),
        'W': box(None, X0, X0 + B, Y0 + B, Y1 - B, 0, GOVA, M_EVEN),
        'E': box(None, X1 - B, X1, Y0 + B, Y1 - B, 0, GOVA, M_EVEN),
    }
    for side, w in walls.items():
        cutters, frames = [], []
        for (c, z0, z1, ww) in CHALONOT[side]:
            cutters += chalon_cutter(side, c, z0, z1, ww)
            frames += misgeret_chalon(side, False, c, z0, z1, ww)
            if z0 > 10:
                frames += misgeret_chalon(side, True, c, z0, z1, ww)
            zgugit(side, c, z0, z1, ww)
        if side in "NS":   # רמב"ם ה, י: "ושני פתחים היו לו, אחד פתוח לעזרה ואחד פתוח לחיל"
            y = (Y1 - B / 2) if side == 'N' else (Y0 + B / 2)
            cutters.append(box(None, CX - PETACH_W / 2, CX + PETACH_W / 2, y - B, y + B, -1, PETACH_H, M_EVEN))
        cutter = join(cutters, "cutter")
        fr = join(frames, "frames")
        cut(w, cutter)
        cut(fr, cutter)
        bpy.data.objects.remove(cutter, do_unlink=True)
        reg(w, "Mivne")
        reg(fr, "Mivne")

    # ---- מבחוץ: אומנות בפינות, פסי זהב, מסגרות כהות לפתחים
    for side in "NSWE":
        ns = side in "NS"
        a0, a1 = (X0, X1) if ns else (Y0, Y1)
        put = kir(side, False)
        zb = -CHEIL_NAMUCH if side == 'N' else 0
        for (p0, p1) in ((a0, a0 + 1.4), (a1 - 1.4, a1)):
            put("Mivne", p0, p1, zb if (side == 'N') else 0, GOVA - 0.9, 0, 0.22, M_EVEN)
        for z in (26.3, 20.9, 15.0):
            if ns and z < PETACH_H + 1:
                put("Mivne", a0 + 1.4, CX - PETACH_W / 2 - 0.9, z, z + 0.16, 0, 0.07, M_ZAHAV)
                put("Mivne", CX + PETACH_W / 2 + 0.9, a1 - 1.4, z, z + 0.16, 0, 0.07, M_ZAHAV)
            else:
                put("Mivne", a0 + 1.4, a1 - 1.4, z, z + 0.16, 0, 0.07, M_ZAHAV)
    for side in "NS":
        put = kir(side, False)
        for sgn in (-1, 1):
            a = CX + sgn * PETACH_W / 2
            put("Mivne", a, a + sgn * 0.9, 0, PETACH_H + 0.9, 0, 0.18, M_KEHE)
        put("Mivne", CX - PETACH_W / 2, CX + PETACH_W / 2, PETACH_H, PETACH_H + 0.9, 0, 0.18, M_KEHE)

    # ---- מבפנים: כרכוב זהב, פס כחול שבו החלונות, לוחות שיש ממוסגרים
    def luach(put, a0, a1, z0, z1):
        """לוח שיש אפרפר במסגרת"""
        t = 0.22
        put("Mivne", a0 + t, a1 - t, z0 + t, z1 - t, 0, 0.05, M_LUACH)
        put("Mivne", a0, a1, z0, z0 + t, 0, 0.12, M_EVEN)
        put("Mivne", a0, a1, z1 - t, z1, 0, 0.12, M_EVEN)
        put("Mivne", a0, a0 + t, z0 + t, z1 - t, 0, 0.12, M_EVEN)
        put("Mivne", a1 - t, a1, z0 + t, z1 - t, 0, 0.12, M_EVEN)


    def luchot(put, a0, a1, z0, z1, rochav=5.0):
        if a1 - a0 < 2.4:
            return
        n = max(1, round((a1 - a0) / rochav))
        for i in range(n):
            luach(put, a0 + i * (a1 - a0) / n + 0.5, a0 + (i + 1) * (a1 - a0) / n - 0.5, z0, z1)


    for side in "NSWE":
        ns = side in "NS"
        a0, a1 = (IX0, IX1) if ns else (IY0, IY1)
        put = kir(side, True)
        put("Mivne", a0, a1, KARKOV_Z, KARKOV_Z + 1.2, 0, 0.35, M_ZAHAV)
        put("Mivne", a0, a1, KARKOV_Z + 1.2, KARKOV_Z + 1.4, 0, 0.5, M_ZAHAV)
        put("Mivne", a0, a1, 25.7, 26.5, 0, 0.25, M_ZAHAV)
        # הפס הכחול - בין החלונות
        cs = sorted(c for (c, z0, z1, ww) in CHALONOT[side] if z0 > 10)
        r = CHALON_W / 2 + 0.17
        edges = [a0] + [v for c in cs for v in (c - r, c + r)] + [a1]
        for i in range(0, len(edges), 2):
            put("Mivne", edges[i], edges[i + 1], KARKOV_Z + 1.4, 25.7, 0, 0.05, M_KACHOL)
        for c in cs:
            put("Mivne", c - r, c + r, KARKOV_Z + 1.4, CHALON_Z0 - 0.14, 0, 0.05, M_KACHOL)
            put("Mivne", c - r, c + r, CHALON_Z1 + r, 25.7, 0, 0.05, M_KACHOL)

    GATE0, GATE1 = CX - PETACH_W / 2 - 1.2, CX + PETACH_W / 2 + 1.2
    for side in "NS":
        put = kir(side, True)
        # מסגרת כהה לשער
        for sgn in (-1, 1):
            a = CX + sgn * PETACH_W / 2
            put("Mivne", a, a + sgn * 1.2, 0, KARKOV_Z, 0, 0.3, M_KEHE)
        put("Mivne", CX - PETACH_W / 2, CX + PETACH_W / 2, PETACH_H, KARKOV_Z, 0, 0.3, M_KEHE)
        luchot(put, IX0, GATE0, 13.0, 19.6)
        luchot(put, GATE1, IX1, 13.0, 19.6)
    # לוחות תחתונים - רק במקום שהכותל גלוי (לא מאחורי הלשכות)
    luchot(kir('S', True), IX0 + LISHKOT["Telaim"][1], GATE0, 1.0, 11.6)
    luchot(kir('S', True), GATE1, IX0 + LISHKOT["Lechem"][0], 1.0, 11.6)
    luchot(kir('N', True), GATE1, IX0 + LISHKOT["Avanim"][0], 1.0, 11.6)
    for side in "WE":
        put = kir(side, True)
        luchot(put, IY0, IY1, 13.0, 19.6)
    luchot(kir('W', True), IY0 + LISHKOT["Telaim"][3], IY0 + LISHKOT["Tevila"][2], 5.0, 11.6, 9)
    luchot(kir('E', True), IY0 + LISHKOT["Lechem"][3], IY0 + LISHKOT["Avanim"][2], 5.0, 11.6, 6)


    # ---- עמודים צמודים לכתלים, כותרות ובסיסים של זהב
    def amud(group, x, y, z0, z1, r):
        cyl(group, x, y, z0, z0 + 0.35, r * 1.5, r * 1.5, M_ZAHAV, seg=16)
        cyl(group, x, y, z0 + 0.35, z0 + 0.6, r * 1.3, r * 1.1, M_ZAHAV, seg=16)
        cyl(group, x, y, z0 + 0.6, z1 - r * 2.4, r, r * 0.92, M_EVEN, seg=16, smooth=True)
        cyl(group, x, y, z1 - r * 2.4, z1 - r * 0.5, r * 0.95, r * 1.55, M_ZAHAV, seg=16)
        box(group, x - r * 1.7, x + r * 1.7, y - r * 1.7, y + r * 1.7, z1 - r * 0.5, z1, M_ZAHAV)


    for s in (LISHKOT["Telaim"][3], LISHKOT["Tevila"][2]):
        amud("Mivne", IX0 + 0.75, IY0 + s, 0, KARKOV_Z, 0.6)
    for s in (LISHKOT["Lechem"][3], LISHKOT["Avanim"][2]):
        amud("Mivne", IX1 - 0.75, IY0 + s, 0, KARKOV_Z, 0.6)
    for sgn in (-1, 1):
        amud("Mivne", CX + sgn * 6.95, IY0 + 0.75, 0, KARKOV_Z, 0.6)
        amud("Mivne", CX + sgn * 6.95, IY1 - 0.75, 0, KARKOV_Z, 0.6)

    # ---- שני שערי הזהב (סגורים)
    for side in "NS":
        y = (Y1 - B / 2) if side == 'N' else (Y0 + B / 2)
        for sgn in (-1, 1):
            d = box(None, CX + sgn * 0.02, CX + sgn * PETACH_W / 2, y - 0.14, y + 0.14, 0.02, PETACH_H, M_DELET)
            uv_fit(d, 1)
            reg(d, "Shearim")
        box("Shearim", CX - 0.12, CX + 0.12, y - 0.2, y + 0.2, 0.02, PETACH_H, M_ZAHAV)

    # ---- הווילון שבפתח החיל (מבחוץ, בצפון): תלוי מראש הפתח, אסוף וקשור אל צד מערב - כבסרט
    def vilon():
        xe, xw = CX + PETACH_W / 2 + 0.3, CX - PETACH_W / 2 - 0.3      # מזרח, מערב
        top, tie = PETACH_H + 0.5, 6.5
        y = Y1 + 0.38
        rows, cols = 26, 22
        verts, faces = [], []
        for i in range(rows + 1):
            z = top * (1 - i / rows)
            if z >= tie:
                f = (z - tie) / (top - tie)
                edge = xw + 1.3 + (xe - xw - 1.3) * (f ** 1.7)       # שפת הווילון נמשכת באלכסון אל הקשר
            else:
                edge = xw + 1.3 + 0.7 * (1 - z / tie) ** 0.8          # מתחת לקשר: צרור תלוי
            for j in range(cols + 1):
                u = j / cols
                x = xw + (edge - xw) * u
                amp = 0.16 if z >= tie else 0.12
                yy = y + amp * math.sin(u * math.pi * 2 * (4 + 5 * (edge - xw) / (xe - xw)) + i * 0.25)
                pinch = 0.25 * math.exp(-((z - tie) / 1.2) ** 2)
                verts.append((x, yy, z))
            for j in range(cols):
                if i < rows:
                    a = i * (cols + 1) + j
                    faces.append((a, a + 1, a + cols + 2, a + cols + 1))
        o = mesh_obj("Vilon", verts, faces, M_VILON, smooth=True)
        # הקשר
        cyl("Vilon", xw + 0.75, y + 0.05, tie - 0.25, tie + 0.25, 0.85, 0.85, M_ZAHAV, seg=14)


    vilon()

    # ---- הגג: כרכוב, תקרה כחולה בקורות זהב, וקמרון מרובע (רמב"ם ה, ט: "כיפה ובית גדול היה")
    box("Gag", X0 - 0.3, X1 + 0.3, Y0 - 0.3, Y1 + 0.3, GOVA - 0.9, GOVA - 0.45, M_EVEN)
    box("Gag", X0 - 0.6, X1 + 0.6, Y0 - 0.6, Y1 + 0.6, GOVA - 0.45, GOVA + 0.05, M_EVEN)
    box("Gag", X0 - 0.62, X1 + 0.62, Y0 - 0.62, Y1 + 0.62, GOVA - 0.5, GOVA - 0.42, M_KEHE)
    TIKRA = 26.9
    box("Gag", IX0, IX1, IY0, IY1, TIKRA, TIKRA + 0.2, M_KACHOL)
    x = IX0 + 3.0
    while x < IX1 - 1:
        box("Gag", x - 0.16, x + 0.16, IY0, IY1, TIKRA - 0.3, TIKRA, M_ZAHAV)
        x += 3.0
    y = IY0 + 3.125
    while y < IY1 - 1:
        box("Gag", IX0, IX1, y - 0.16, y + 0.16, TIKRA - 0.26, TIKRA, M_ZAHAV)
        y += 3.125
    box("Gag", CX - 6.2, CX + 6.2, CY - 4.9, CY + 4.9, TIKRA - 0.45, TIKRA - 0.3, M_ZAHAV)
    box("Gag", CX - 5.8, CX + 5.8, CY - 4.5, CY + 4.5, TIKRA - 0.47, TIKRA - 0.44, M_KACHOL)


    def kamron():
        """קמרון מרובע: ארבע פאות מעוגלות שנפגשות באלכסונים, כמו בסרט"""
        a, b, h, n = ORECH / 2 + 0.35, ROCHAV / 2 + 0.35, GAG_GOVA, 28
        verts, faces = [], []
        for i in range(n + 1):
            for j in range(n + 1):
                u, v = -1 + 2 * i / n, -1 + 2 * j / n
                t = max(abs(u), abs(v))
                z = h * (max(0.0, 1 - t ** 2.4)) ** (1 / 2.0)
                verts.append((CX + u * a, CY + v * b, GOVA + 0.05 + z))
        for i in range(n):
            for j in range(n):
                p = i * (n + 1) + j
                faces.append((p, p + n + 1, p + n + 2, p + 1))
        o = mesh_obj("Gag", verts, faces, M_GAG, smooth=True)


    kamron()


    # ---- ארבע הלשכות (רמב"ם ה, י; מידות א, ו)
    def lishka(name, w0, w1, s0, s1, tzad, ds, sulam):
        g = "Lishkot"
        t, H = LISHKA_OVI, LISHKA_H
        x0, x1, y0, y1 = IX0 + w0, IX0 + w1, IY0 + s0, IY0 + s1
        dy = IY0 + ds
        pw, ph = LISHKA_PETACH
        east = tzad == 'E'                    # הפתח בפאה המזרחית (לשכה מערבית), אל אמצע הבית
        fx = x1 if east else x0               # פני החזית
        sg = 1 if east else -1                # הכיוון שאליו פונה החזית
        # החזית, והפתח החתוך בה
        front = box(None, fx - sg * t, fx, y0, y1, 0, H, M_EVEN)
        hole = box(None, fx - 2, fx + 2, dy - pw / 2, dy + pw / 2, -1, ph, M_EVEN)
        cut(front, hole)
        bpy.data.objects.remove(hole, do_unlink=True)
        reg(front, g)
        # הכתלים שאינם צמודים לכותלי הבית
        if s0 > 0.01:
            box(g, x0, x1, y0, y0 + t, 0, H, M_EVEN)
        if s1 < IS - 0.01:
            box(g, x0, x1, y1 - t, y1, 0, H, M_EVEN)
        # אומנות אבן בפינות החזית
        for (p0, p1) in ((y0, y0 + 1.0), (y1 - 1.0, y1)):
            box(g, fx, fx + sg * 0.15, p0, p1, 0, H - 0.8, M_EVEN)
        # גג הלשכה: כרכוב זהב ועליו לוח אבן מדורג
        box(g, x0 - 0.2, x1 + 0.2, y0 - 0.2, y1 + 0.2, H - 0.8, H - 0.45, M_ZAHAV)
        box(g, x0 - 0.4, x1 + 0.4, y0 - 0.4, y1 + 0.4, H - 0.45, H - 0.3, M_ZAHAV)
        box(g, x0 - 0.35, x1 + 0.35, y0 - 0.35, y1 + 0.35, H - 0.3, H + 0.3, M_EVEN)
        for k, ins in enumerate((1.0, 1.9)):
            if x1 - x0 > 2 * ins + 1 and y1 - y0 > 2 * ins + 1:
                box(g, x0 + ins, x1 - ins, y0 + ins, y1 - ins, H + 0.3, H + 0.42 + 0.1 * k, M_EVEN)
        # מסגרת זהב מדורגת על החזית (בצד שאין בו פתח)
        lo, hi = (dy + pw / 2 + 2.2, y1 - 1.3) if (y1 - dy) > (dy - y0) else (y0 + 1.3, dy - pw / 2 - 2.2)
        if sulam and (y1 - dy) > (dy - y0) and sulam > 0:
            lo += 2.0                          # מפנה מקום לסולם
        if sulam and (y1 - dy) <= (dy - y0) and sulam < 0:
            hi -= 2.0
        if hi - lo > 2.5:
            d0, d1 = (fx + sg * 0.02, fx + sg * 0.1)
            zt, st = H - 1.6, 0.8
            for (a, b2, za, zb) in ((lo + st, hi - st, zt - 0.1, zt), (lo, lo + st, zt - st - 0.1, zt - st),
                                   (hi - st, hi, zt - st - 0.1, zt - st), (lo + st - 0.1, lo + st, zt - st, zt),
                                   (hi - st, hi - st + 0.1, zt - st, zt), (lo, lo + 0.1, 1.2, zt - st),
                                   (hi - 0.1, hi, 1.2, zt - st), (lo, hi, 1.2, 1.3)):
                box(g, d0, d1, a, b2, za, zb, M_ZAHAV)
        # דלתות זהב סגורות
        for k in (-1, 1):
            d = box(None, fx - sg * 0.38, fx - sg * 0.24, dy + k * 0.01, dy + k * pw / 2, 0.02, ph, M_DELET)
            uv_fit(d, 0)
            reg(d, g)
        # שני עמודים, קורת זהב, וקשת עם חלון מניפה מעל הפתח
        cxf = fx + sg * 0.5
        for k in (-1, 1):
            amud(g, cxf, dy + k * (pw / 2 + 0.55), 0, ph + 0.5, 0.3)
        box(g, fx, fx + sg * 1.0, dy - pw / 2 - 1.1, dy + pw / 2 + 1.1, ph + 0.5, ph + 0.8, M_ZAHAV)
        R, zc = pw / 2 + 0.75, ph + 0.8
        disc = cyl(None, fx + sg * 0.06, dy, zc, 0, R - 0.1, R - 0.1, M_KACHOL, seg=32, axis='X', length=0.08)
        ring = cyl(None, fx + sg * 0.12, dy, zc, 0, R + 0.15, R + 0.15, M_ZAHAV, seg=32, axis='X', length=0.3)
        inner = cyl(None, fx + sg * 0.12, dy, zc, 0, R - 0.12, R - 0.12, M_ZAHAV, seg=32, axis='X', length=1)
        low = box(None, fx - 1, fx + 1, dy - R - 1, dy + R + 1, zc - R - 1, zc, M_ZAHAV)
        low2 = box(None, fx - 1, fx + 1, dy - R - 1, dy + R + 1, zc - R - 1, zc, M_ZAHAV)
        cut(disc, low2)
        bpy.data.objects.remove(low2, do_unlink=True)
        low = join([inner, low], "low")
        cut(ring, low)
        bpy.data.objects.remove(low, do_unlink=True)
        for o in (disc, ring):                 # הקשת בסרט נמוכה ורחבה
            for v in o.data.vertices:
                v.co.z = zc + (v.co.z - zc) * 0.8
            reg(o, g)
        for k in range(1, 6):
            a = math.pi * k / 6
            rod(g, (fx + sg * 0.14, dy, zc), (fx + sg * 0.14, dy + math.cos(a) * (R - 0.15), zc + math.sin(a) * (R - 0.15) * 0.8),
                0.05, M_ZAHAV)
        # פמוטות עם נרות משני צדי הפתח
        for k in (-1, 1):
            py = dy + k * (pw / 2 + 1.7)
            if y0 + 0.4 < py < y1 - 0.4:
                box(g, fx, fx + sg * 0.35, py - 0.35, py + 0.35, 5.3, 5.38, M_ZAHAV)
                for q in (-1, 1):
                    cyl(g, fx + sg * 0.28, py + q * 0.25, 5.38, 5.7, 0.05, 0.05, M_MATZA, seg=6)
                    cyl(g, fx + sg * 0.28, py + q * 0.25, 5.7, 5.95, 0.06, 0.0, M_NER, seg=6)
        # שלבי סולם קבועים בחזית (בסרט: ליד פתח הלשכות המערביות)
        if sulam:
            ly = dy + sulam * (pw / 2 + 2.9)
            for k in range(9):
                z = 1.6 + k * 1.05
                box(g, fx, fx + sg * 0.2, ly - 0.5, ly + 0.5, z, z + 0.16, M_KEHE)


    for name, p in LISHKOT.items():
        lishka(name, *p)

    # ---- הרובדים (רמב"ם ח, ה: "בית המוקד... מוקף רובדין של אבן, וזקני בית אב... ישנים שם")
    def mishkav(w0, w1, s0, s1, z):
        """משכב: מצע, כר, כסות, ובגדי הכהונה מקופלים כנגד הראש (רמב"ם ח, ו)"""
        wc = (w0 + w1) / 2
        a, b2 = s0 + 0.2, s1 - 0.8
        bx("Matzaim", wc - 0.5, wc + 0.5, a, b2, z, z + 0.12, M_MATZA)
        bx("Matzaim", wc - 0.53, wc + 0.53, a + 0.05, a + (b2 - a) * 0.66, z + 0.05, z + 0.2, M_KSUT)
        bx("Matzaim", wc - 0.36, wc + 0.36, b2 - 0.6, b2 - 0.08, z + 0.12, z + 0.27, M_KAR)
        bx("Matzaim", wc - 0.26, wc + 0.26, s1 - 0.68, s1 - 0.16, z, z + 0.17, M_BEGED)


    T_W = LISHKOT["Telaim"]
    V_W = LISHKOT["Tevila"]
    TURIM_ROVED = [t for t in TURIM if t[1] <= ROVED_TZAFON + 0.01]
    S_A, S_B = TURIM_ROVED[0][0], TURIM_ROVED[-1][1]

    # הרובדים המערביים: עולים מערבה. קטע ראשון - מחזית הרובדים עד חזית לשכת הטלאים; קטע שני - בין שתי הלשכות, עד הכותל
    n1 = max(1, round((ROVED_MAARAV - T_W[1]) / ROVED_SHELACH))
    d1 = (ROVED_MAARAV - T_W[1]) / n1
    n2 = max(1, round(T_W[1] / ROVED_SHELACH))
    d2 = T_W[1] / n2
    for k in range(n1):
        w1 = ROVED_MAARAV - d1 * k
        z = ROVED_ROM * (k + 1)
        bx("Rovdin", w1 - d1, w1, S_A, S_B, 0, z, M_EVEN)
        for (a, b2) in TURIM_ROVED:
            mishkav(w1 - d1, w1, a, b2, z)
    for k in range(n2):
        w1 = T_W[1] - d2 * k
        z = ROVED_ROM * (n1 + k + 1)
        bx("Rovdin", w1 - d2, w1, T_W[3], V_W[2], 0, z, M_EVEN)
        mishkav(w1 - d2, w1, T_W[3] + 0.15, V_W[2] - 0.15, z)
    ROVDIN_MAARAV = n1 + n2

    # הרובדים המזרחיים: עולים מזרחה, מחזית הלשכה המזרחית צפונית עד כותל המזרח
    n_e = max(1, round((IW - ROVED_MIZRACH) / ROVED_SHELACH))
    d_e = (IW - ROVED_MIZRACH) / n_e
    for k in range(n_e):
        w0 = ROVED_MIZRACH + d_e * k
        z = ROVED_ROM * (k + 1)
        bx("Rovdin", w0, w0 + d_e, S_A, S_B, 0, z, M_EVEN)
        for (a, b2) in TURIM_ROVED:
            mishkav(w0, w0 + d_e, a, b2, z)

    # פרחי כהונה: "איש כסתו בארץ" (תמיד א, א) - מצעים על הרצפה, בין הרובדים למדורה
    def aretz(wa, wb):
        n = max(1, round((wb - wa) / ROVED_SHELACH))
        d = (wb - wa) / n
        for k in range(n):
            for (a, b2) in TURIM:
                mishkav(wa + d * k, wa + d * (k + 1), a, b2, 0.0)

    aretz(ROVED_MAARAV, ARETZ_MAARAV)
    aretz(ARETZ_MIZRACH, ROVED_MIZRACH)

    # ---- המדורה (מידות א, ח): טבעת אבן לבנה, גחלים, גזרי עץ ולהבות
    ring = cyl(None, MX, MY, 0.02, 0.45, MEDURA_R, MEDURA_R - 0.04, M_EVEN, seg=40, smooth=True)
    hole = cyl(None, MX, MY, 0.2, 1.0, MEDURA_R - 0.28, MEDURA_R - 0.28, M_EVEN, seg=40)
    cut(ring, hole)
    bpy.data.objects.remove(hole, do_unlink=True)
    reg(ring, "Medura")
    cyl("Medura", MX, MY, 0.2, 0.27, MEDURA_R - 0.28, MEDURA_R - 0.28, M_PECHAM, seg=32)
    cyl("Medura", MX, MY, 0.27, 0.31, MEDURA_R - 0.7, MEDURA_R - 0.9, M_GACHELET, seg=20)
    for i in range(4):
        a = i * 0.8 + 0.3
        dx, dy = math.cos(a) * 0.95, math.sin(a) * 0.95
        rod("Medura", (MX - dx, MY - dy, 0.36), (MX + dx, MY + dy, 0.42 + 0.05 * i), 0.13, M_ETZ, seg=8)
    lehavot("Medura", MX, MY, 0.4, 1.05)

    # ---- מקום המפתחות (מידות א, ט: "אמה על אמה, וטבלא של שיש, וטבעת היתה קבועה בה")
    KX, KY = IX0 + MAFTECHOT[0], IY0 + MAFTECHOT[1]
    box("Maftechot", KX - 0.5, KX + 0.5, KY - 0.5, KY + 0.5, 0.02, 0.07, mat("BM_Tavla", (0.97, 0.96, 0.93), 0.25))
    box("Maftechot", KX - 0.54, KX + 0.54, KY - 0.54, KY + 0.54, 0.02, 0.035, M_KEHE)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.16, minor_radius=0.035, major_segments=16, minor_segments=6,
                                     location=(KX, KY, 0.1))
    tb = bpy.context.active_object
    tb.data.materials.append(M_NECHOSHET)
    reg(tb, "Maftechot")

    # ---- המעלות שמן החיל אל הפתח הצפוני, עם מעקות אבן משופעים (יורדות מתחת לגובה רצפת העזרה)
    REVACH = 2.0                                           # רחבה קטנה לפני הפתח
    n = int(round(CHEIL_NAMUCH / MAALA))
    ys = Y1 + REVACH
    box("Maalot_Cheil", CX - MAALOT_W / 2, CX + MAALOT_W / 2, Y1, ys, -CHEIL_NAMUCH, 0.0, M_EVEN)
    for i in range(n):
        box("Maalot_Cheil", CX - MAALOT_W / 2, CX + MAALOT_W / 2, ys + i * MAALA, ys + (i + 1) * MAALA,
            -CHEIL_NAMUCH, -(i + 1) * MAALA, M_EVEN)
    ye = ys + n * MAALA
    for sgn in (-1, 1):
        xa = CX + sgn * MAALOT_W / 2
        prism_yz("Maalot_Cheil", [(Y1, -CHEIL_NAMUCH), (ye + 1.2, -CHEIL_NAMUCH), (ye + 1.2, -CHEIL_NAMUCH + 1.5),
                                  (ys, 1.5), (Y1, 1.5)], xa, xa + sgn * 0.8, M_EVEN)
        prism_yz("Maalot_Cheil", [(ye + 1.25, -CHEIL_NAMUCH + 1.5), (ye + 1.25, -CHEIL_NAMUCH + 1.72),
                                  (ys, 1.72), (Y1, 1.72), (Y1, 1.5), (ys, 1.5)], xa - sgn * 0.1, xa + sgn * 0.9, M_EVEN)
    # מסד הבניין בחלקו שבחיל
    box("Maalot_Cheil", X0, X1, KAV, Y1, -CHEIL_NAMUCH, 0.0, M_EVEN)

    # ---- קטע מכותל העזרה משני צדי הבניין, אבני גזית ושיניים בראשו
    for a, b2 in ((X0 - KOTEL_AZARA_ORECH, X0), (X1, X1 + KOTEL_AZARA_ORECH)):
        box("Kotel_Azara", a, b2, KAV, KAV + KOTEL_AZARA_OVI, -CHEIL_NAMUCH, KOTEL_AZARA_H, M_GAZIT)
        m = int((b2 - a) / 2.4)
        for i in range(m):
            xa = a + (i + 0.25) * (b2 - a) / m
            for (ya, yb) in ((KAV, KAV + 0.8), (KAV + KOTEL_AZARA_OVI - 0.8, KAV + KOTEL_AZARA_OVI)):
                box("Kotel_Azara", xa, xa + 1.2, ya, yb, KOTEL_AZARA_H, KOTEL_AZARA_H + 1.0, M_GAZIT)

    # ---- איחוד לפי קבוצות (מעט גופים = קל למחשב), ומיפוי הטקסטורות
    for g, objs in groups.items():
        o = join(objs, "BM_" + g)
        box_uv(o, 4.0 if g == "Kotel_Azara" else 9.0, skip=("BM_Delet",))
        bpy.ops.object.select_all(action='DESELECT')

    print("BEIT_HAMOKED:", sorted(o.name for o in bpy.data.objects if o.name.startswith("BM_")))
    print("tris:", sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons))
    print("center", CX, CY, "x", X0, X1, "y", Y0, Y1, "rovdin west", ROVDIN_MAARAV, "east", n_e)


# ======================================================================
# הבנייה: החלקים זה אחר זה. כל חלק מתחיל בסצנה ריקה (הוא מוחק את מה שנבחר),
# ולכן מה שנבנה כבר נשמר באוסף שאינו בשכבת התצוגה, ובסוף כולם חוזרים יחד.
# ======================================================================
STASHED = set()
MIZ_MATS = set()      # חומרי המזבח - נשארים בשמם


def live():
    """העצמים של החלק שנבנה עכשיו (כל מה שאינו באוסף שמור)"""
    return [o for o in bpy.data.objects if not any(c.name in STASHED for c in o.users_collection)]


def stash(name):
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    STASHED.add(name)
    for n in [o.name for o in live()]:
        o = bpy.data.objects[n]
        old = list(o.users_collection)
        col.objects.link(o)
        for c in old:
            c.objects.unlink(o)
    bpy.context.view_layer.layer_collection.children[name].exclude = True
    return col


def only_meshes(col):
    for o in list(col.objects):
        if o.type != 'MESH':
            bpy.data.objects.remove(o, do_unlink=True)


def build(out):
    mizbeach()
    for o in live():
        if o.name == 'Ritzpa':                       # הרצפה - הצופה מצייר רצפה משלו
            bpy.data.objects.remove(o, do_unlink=True)
        elif o.name.startswith('Gezer'):             # גזירי שלש המערכות
            o.name = {'G': 'MG_', 'K': 'MK_', 'T': 'MT_'}[o.name[5]] + o.name
    MIZ_MATS.update(m.name for m in bpy.data.materials)
    parts = [stash('Mizbeach')]

    heichal()
    parts.append(stash('Heichal'))

    beit_hamoked()
    for o in live():                                 # BM_ תפוס בבית המטבחיים שליד המזבח
        if o.name.startswith('BM_'):
            o.name = 'MOK_' + o.name[3:]
        for s in o.material_slots:                   # BM_Shayish קיים גם במזבח, ולכן כאן נוצר BM_Shayish.001
            m = s.material
            if m and m.name.startswith('BM_') and m.name not in MIZ_MATS:
                m.name = 'MOK_' + m.name[3:].split('.')[0]
    parts.append(stash('Moked'))

    for col in parts:
        bpy.context.view_layer.layer_collection.children[col.name].exclude = False
        only_meshes(col)
    dup = [x.name for x in list(bpy.data.objects) + list(bpy.data.materials) if '.0' in x.name[-4:]]
    assert not dup, ('שמות כפולים', dup)
    print('TOP', len([o for o in bpy.data.objects if o.parent is None]))
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True, export_yup=True,
                              export_materials='EXPORT', export_cameras=False, export_lights=False,
                              export_image_format='JPEG')
    print('GLB', os.path.getsize(out) // 1024, 'KB')


if __name__ == '__main__':
    build(sys.argv[-1] if sys.argv[-1].endswith('.glb') else os.path.join(HERE, 'model.glb'))
