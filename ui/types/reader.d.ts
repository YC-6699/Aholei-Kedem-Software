// The reader's shared things, said as types where their plain-JS declaration cannot say them (the languages plan,
// stage 3, "the middle way": the owner's decision, Dec 2026). The parts of the reader stay plain JS; what they all
// share has its type here, and the JS declaration names it in a JSDoc comment (`/** @type {Reader.Settings} */ let S`).
// A type here that has no `[key: string]` line is CLOSED: a field it does not name is an error in every part of the
// reader ("Property 'x' does not exist on type 'Settings'"), and `npm run types` always holds an error that names one
// of these types. So a new setting, or a new field of a shared thing, is first written here, with its type and a line
// saying what it is.
declare namespace Reader {
  /** A place in the program, as the address names it and a tab keeps it: `p` a book's path, `u` the unit (chapter), `k`
      the passage chosen, `m` the view, `pg` a PDF's page … and a tool's own key (`yk`, `cal`, `calc`, `mikdash`,
      `gars`: the keys of `TABVIEWS`). Open by its nature: every view and tool adds its own parameters. */
  interface Place {
    /** the book's path in the library */
    p?: string;
    [key: string]: any;
  }
  /** A tab: the place it shows, its name, and the places it can go back and forward to (10-navigation.js, 59-tabs.js). */
  interface Tab {
    params: Place;
    title?: string;
    back?: Place[];
    fwd?: Place[];
    /** where the tab was scrolled to when it was left (86-tab-place.js) */
    view?: any;
  }
  /** A work desk: its own tabs and open folders (55-desks.js). */
  interface Desk {
    id: string;
    name: string;
    tabs?: Tab[];
    tabIdx?: number;
    /** the folders open in the library's list */
    open?: string[];
  }
  /** A place kept with its name and time: a row of the history, a bookmark. */
  interface Kept {
    title: string;
    label: string;
    /** a bookmark made from chosen words keeps their beginning */
    quote?: string;
    params: Place;
    /** when it was kept (ms) */
    t: number;
  }
  /** What the user wrote or marked on a passage: a note, a colour (11-context-menu-notes.js, 56-context.js). */
  interface Mark {
    /** when it was made (ms) */
    t: number;
    /** a note on the passage */
    note?: string;
    /** a highlight: the words, and their colour */
    text?: string;
    color?: string;
    /** the words a note was written on */
    quote?: string;
  }
  /** One of the old fixed sections of the library, in the user's order (12-categories.js). */
  interface Cat {
    name: string;
    hidden?: boolean;
  }
  /** A personal מאגר: categories and books the user gathered under a name (61-settings-moved.js). */
  interface LibSet {
    id: string;
    name: string;
    /** keys of categories, or paths of books */
    items: string[];
    /** kept by an older version: became `set:<id>` in `libShow.off` (61-settings-moved.js) */
    searchOnly?: boolean;
  }
  /** An entry of the right-click menu's layout: an item's id, '-' for a line, or a group with its items (56-context.js). */
  type CtxEntry = string | { g: string; t?: string; ic?: string; items?: string[] };
  /** One of the user's own days in the calendar (73-calendar.js). */
  interface CalEvent {
    id: string;
    /** 'yahrzeit' | 'birthday' | 'other' */
    kind: string;
    name: string;
    /** the calendar its day is kept by: 'h' Hebrew, 'g' civil */
    cal: string;
    y: number;
    m: number;
    d: number;
    once?: boolean;
    note?: string;
  }
  /** The calendar tool's settings (`S.cal`, the settings page `tool-cal`). */
  interface CalSettings {
    israel?: boolean;
    minhag?: string;
    view?: string;
    place?: any;
    candles?: number;
    /** the times of the day that are shown */
    zm?: string[];
    /** the times shown for the end of Shabbat */
    shabEnd?: string[];
    /** the daily learning shown */
    learn?: string[];
    /** the date in the taskbar (off only when false) */
    tray?: boolean;
    trayStyle?: 'icon' | 'text' | 'both';
    trayPos?: 'left' | 'right';
    traySunset?: boolean;
  }
  /** How the PDF viewer shows the pages (`S.pdfv`, `pdfOpt`, 36-pdf-viewer.js). */
  interface PdfView {
    two?: boolean;
    cover?: boolean;
    rtl?: boolean;
    gaps?: boolean;
    tool?: string;
    colors?: string;
    side?: any;
    /** kept by an older version; `pdfOpt` turns them into the fields above */
    layout?: string;
    paged?: boolean;
  }
  /** The last choices of the PDF's print window (37-pdf-print.js). */
  interface PdfPrint {
    printer?: string;
    duplex?: string;
    color?: boolean;
    per?: number;
    parity?: string;
    q?: number;
    /** a printer's name → the paper chosen for it */
    paper?: Record<string, string>;
  }
  /** A word of a library search, with what may stand around it. */
  interface SearchTerm {
    text: string;
    pre?: boolean;
    plene?: boolean;
    suf?: boolean;
  }
  /** A search in the library's books, as the form keeps it (13-search-engine.js, 57-search-pane.js, 67-search-pick.js). */
  interface Search {
    mode?: string;
    terms?: SearchTerm[];
    par?: string;
    not?: string;
    dist?: number;
    order?: boolean;
    notes?: boolean;
    /** where to search: the books chosen, or left out */
    pick?: { inc?: string[]; exc?: string[] };
    sets?: string[];
    /** an older choice, by sections */
    cats?: string[] | null;
  }

  /** The user's settings (`S`, 01-core.js), saved in the window and kept by the engine key by key (98-user-store.js).
      EVERY setting is named here. The first group has its value from the start (`DEF`); the others are not there
      until the user, or the part of the program that owns them, sets them. A value kept by an older version may be of
      another kind than its type says: the part that owns a setting checks it where it reads it. */
  interface Settings {
    // ---- there from the start (DEF) ----
    /** the size of the books' letters, px */
    fs: number;
    /** the size of the commentaries' letters, px */
    cfs: number;
    /** line height */
    lh: number;
    /** the books' font ('' = the program's own) */
    font: string;
    theme: string;
    /** columns of commentaries, at most, in a part of the view of many texts */
    mgcols: number;
    nikud: boolean;
    teamim: boolean;
    /** verse numbers */
    vn: boolean;
    /** footnotes */
    fn: boolean;
    fninline: boolean;
    /** abbreviations opened */
    abb: boolean;
    emnm: boolean;
    aliyah: boolean;
    par: boolean;
    /** the library's list: by sections ('cat') or by folders */
    treeMode: string;
    cats: Cat[] | null;
    /** a folder's or a book's path → the section the user put it in */
    catMap: Record<string, string>;
    /** the folders watched for changes */
    watch: string[];
    watchSec: number;
    autoIndex: boolean;
    justify: boolean;
    jaArabic: boolean;
    /** stands for `hashemV` and `elokim` together (a property made in 01-core.js, not saved) */
    hashem: boolean;
    /** kept by an older version: became `cfont` */
    rashi: boolean;
    pg: boolean;
    fnMode: string;
    dictClick: boolean;
    ctxmenu: boolean;
    infinite: boolean;
    /** a book's path → the path of its translation, both ways (08-source-translation.js) */
    pairs: Record<string, string>;
    synHide: string[];
    synSkipEmpty: boolean;
    tabs: Tab[] | null;
    tabIdx: number;
    /** a book's path → a passage's key → what the user wrote and marked there */
    notes: Record<string, Record<string, Mark[]>>;
    useIndex: boolean;
    cmpIgnore: boolean;
    cmpPlene: boolean;
    cmpOnly: boolean;
    shva: boolean;
    dagesh: boolean;
    censor: boolean;
    flow: boolean;
    /** the commentaries follow the reading */
    sync: boolean;
    /** a corpus → the view its books open in */
    mode: Record<string, string>;
    /** a corpus → the commentaries chosen for it, by their names */
    sel: Record<string, string[]>;
    bookmarks: Kept[];
    history: Kept[];
    /** the user's own links: a book's path → the book it belongs to ('' = none) */
    overrides: Record<string, '' | { path: string; label?: string; role?: string }>;
    libOpen: boolean;
    lastPlace: Place | null;

    // ---- the look of the books ----
    /** the commentaries' font */
    cfont?: string;
    /** the font of text with cantillation marks, and whether it is used (off only when false) */
    tfont?: string;
    tfontOn?: boolean;
    /** bold books / commentaries */
    fbold?: boolean;
    cbold?: boolean;
    /** a size of the letters for each book apart, and the difference of each book from the general size */
    bookZoom?: boolean;
    bookFs?: Record<string, number>;
    /** punctuation marks shown (off only when false) */
    punct?: boolean;
    /** the width of the book's page: all of it, an A4 sheet, or `pageCm` */
    pageW?: 'full' | 'a4' | 'cm';
    pageCm?: number;
    /** how the Name is written ('' = as it is, 'h', 'yy', 'ykvk', 'ydvd'), and אלקים */
    hashemV?: string;
    elokim?: boolean;
    fnHide?: boolean;
    /** the highlight colours not offered, by their numbers */
    hlHide?: number[];
    parAlign?: boolean;
    parSwap?: boolean;
    sortChrono?: boolean;
    /** the more exact texts are shown in place of Otzaria's (off only when false) */
    exactTexts?: boolean;
    otzOff?: boolean;

    // ---- the view of many texts (82-mg-view.js) ----
    mgPos?: 'around' | 'side' | 'below';
    mgSideAt?: 'left' | 'right';
    mgLowAt?: 'below' | 'above';
    /** the text's height and width among the parts, percent */
    mgSplit?: number;
    mgSideW?: number;
    /** translations beside the text (off only when false) */
    mgTr?: boolean;
    /** a translation's name → its source is shown (off only when false) */
    mgSrc?: Record<string, boolean>;
    /** a corpus → the commentaries' order; a commentary's name → the part it is in */
    mgOrder?: Record<string, string[]>;
    mgWhere?: Record<string, string>;
    /** מפרש אחד: where it is, and which one for each corpus */
    oneHow?: 'one' | 'side' | 'low';
    dbl?: Record<string, string>;

    // ---- comparing texts (03-compare.js), editions (84-editions.js) ----
    cmpWith?: Record<string, string>;
    cmpRecent?: string[];
    cmpView?: string;
    /** folder|title → the work id of the edition the user chose */
    edPick?: Record<string, string>;

    // ---- the frame: side panel, tabs, desks, home (50-57) ----
    side?: 'lib' | 'search' | null;
    sidePin?: boolean;
    sideW?: number;
    sideView?: string;
    /** a book opens in a new tab (off only when false) */
    bookNewTab?: boolean;
    /** how many places the history keeps */
    histMax?: number | string;
    /** the program opens where it was, or on the home page */
    startAt?: 'last' | 'home';
    desks?: Desk[];
    deskCur?: string;
    favs?: string[];
    /** the home page's box: 'b' a book by its name, 't' the words inside the books */
    homeQ?: string;
    /** the search panel: the library's books or the files */
    srchMode?: string;
    srchMore?: boolean;
    lastSearch?: Search | null;
    /** the tours seen, by their names, and the small hints (off only when false) */
    tourSeen?: Record<string, boolean>;
    tourHints?: boolean;

    // ---- the library's list ----
    /** the top sections: the user's order, and the hidden ones */
    topSec?: { order: string[]; hide: string[] };
    /** inside the sections: the hidden categories, and the user's order by the parent's key */
    libUser?: { hide: string[]; order: Record<string, string[]> };
    libSets?: LibSet[];
    /** the pools not shown in the list (`pack:<id>`, `own`, `set:<id>`) */
    libShow?: { off: string[] };
    catsV?: number;
    /** the books hidden as duplicates, by their paths */
    dupHidden?: Record<string, any>;
    /** ספרי יסוד: the tabs' order, the hidden ones, the last book, and which corpora also choose a passage */
    baseOrder?: string[];
    baseHide?: string[];
    baseLast?: { corp?: string; book?: string; part?: string };
    chzSub?: Record<string, boolean>;
    /** kept by an older version: became `chzSub` */
    chzVerse?: boolean;
    chzRambam?: boolean;
    /** the user's own bibliography of a book, by its path (20-bibliography.js) */
    biblio?: Record<string, Record<string, string>>;
    /** the library page and the find page (19-library-page.js) */
    lpBase?: boolean;
    findQ?: { t: string; a: string; c?: any; y1?: number | null; y2?: number | null };

    // ---- copying, the right-click menu, shortcuts ----
    /** copy with the source: the form of the citation, and of each corpus (58-copy-format.js) */
    cite?: {
      pos?: string; lines?: number; open?: string; close?: string; q?: string;
      /** the fields below were moved into `citeF` (the mark of it: `v2`) */
      v2?: boolean; br?: any; name?: any; word?: any; gersh?: any; sep?: any; daf?: any;
    };
    citeF?: Record<string, Record<string, any>>;
    copyOpt?: { nik?: boolean; tea?: boolean; letters?: boolean; tpunct?: boolean; join?: boolean; vnum?: boolean };
    ctxLayout?: CtxEntry[] | null;
    ctxHidden?: string[];
    /** the menu that opens when text is selected (off only when false) */
    selMenu?: boolean;
    /** an action's id → its keys, only where they differ from the usual ones (80-shortcuts.js) */
    keys?: Record<string, string[]>;

    // ---- PDF (36-pdf-viewer.js, 37-pdf-print.js) ----
    pdfv?: PdfView;
    /** 'fit' | 'page' | 'actual' | percent */
    pdfZoom?: string | number;
    /** a document's path → how it is turned */
    pdfRot?: Record<string, number>;
    pdfBar?: 'bottom' | 'top';
    pdfPrint?: PdfPrint;

    // ---- updates ----
    /** the program checks for its own updates (off only when false) */
    updAuto?: boolean;
    /** a downloaded update is installed when the program closes (off only when false) */
    updClose?: boolean;
    /** the version the user asked not to hear of again */
    updSkip?: string;
    /** the libraries are checked and updated (off only when false) */
    packAuto?: boolean;

    // ---- the tools ----
    /** the ids of the tools turned off (70-tools.js) */
    toolsOff?: string[];
    /** the lesson tool ירוץ קורא (71-yk.js): its settings and fonts */
    yk?: Partial<typeof YK_DEF>;
    ykFont?: string;
    ykHFont?: string;
    ykNFont?: string;
    /** חשבון ושיעורים (73-calc.js, 72-measures.ts) */
    calcSec?: string;
    calcMore?: boolean;
    calcGem?: { text: string; expr: string; method: string; kind: string; scope: string };
    /** a kind of measure → the opinions not shown */
    measOff?: Record<string, string[]>;
    /** לוח שנה (73-calendar.js) */
    cal?: CalSettings;
    calEvents?: CalEvent[];
    /** מודל בית המקדש (73-mikdash.js) */
    mikdashSeen?: number;
    mikdashOff?: string[];
    mikdashCur?: string;
    mikdashAuto?: boolean;
    /** הכי גרסינן (76-garsinan.js): a corpus → the base witness / the last unit / the witnesses' order */
    grBase?: Record<string, string>;
    grLast?: Record<string, any>;
    grOrder?: Record<string, string[]>;
    grOff?: string[];
    grCorpus?: string;
    grView?: string;
    grMinor?: boolean;
    grSig?: boolean;
    grAuto?: boolean;

    // ---- older tools of the reader ----
    /** the notebook (16-editor-tools.js) */
    nb?: { cur: string; books: Record<string, { text: string; src?: any; t: number; note: string }[]> };
    /** the personal glossary: a word → its meaning (22-glossary.js) */
    gl?: Record<string, { w: string; he: string; t: number; n: number }>;
    /** study paths (23-daily-study.js) */
    paths?: Record<string, any[]>;
    curPath?: { n: string; i: number } | null;
    /** the concordance (24-concordance.js) */
    kwic?: boolean;
    kwicSort?: string;

    // ---- marks of changes already made to older settings ----
    v5?: number;
    v6?: number;
    fnV6?: number;
  }

  /** What a row of the settings names (`sw`, `seg`, `sel`, `num`, `rng`, `txt`, `fontRow`, 39-settings.js): a setting — the
      row then reads and writes `S[k]` —, or, for a row that reads and writes a value of its own (`get` / `set`), an
      id of its own, which is listed here. */
  type RowKey = keyof Settings | `fs_${string}` | '' | 'custom' | 'tpl' | 'pos' | 'lines' | 'open' | 'close' | 'q';

  /** A book of the library (an entry of `LIB.files`): the fields named here by their types, the rest still untyped. */
  interface Book {
    /** its path in the library: the way the program names it everywhere */
    path: string;
    /** its file's name */
    name: string;
    /** a kind of file the program can show */
    supported?: boolean;
    [key: string]: any;
  }
  /** The library that is open (`LIB`, 01-core.js). */
  interface Library {
    /** every book, by its number */
    files: Book[];
    /** the library was read and can be shown */
    ready: boolean;
    [key: string]: any;
  }
  /** An installed book pack, as the list of packs keeps it (`PACKS.list`, 41-packs.js). */
  interface PackHandle {
    /** the pack's file */
    path: string;
    [key: string]: any;
  }
  /** A newer version of the program, as the update check answers (37-updates.js). */
  interface Update {
    version: string;
    [key: string]: any;
  }
}

interface Window {
  /** the opening screen (the inline script of shell.html): when it began */
  __SPLASH?: { t0: number };
}
