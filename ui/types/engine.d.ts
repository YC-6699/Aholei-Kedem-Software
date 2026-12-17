// The contract between the window and the engine: every command, what it takes and what it answers.
// MADE from the Rust types (crates/okcore/src/contract.rs), never edited by hand:
//   OK_CONTRACT_WRITE=1 cargo test -p okcore the_windows_types
// A command with `any` is not typed yet (the languages plan, stage 1).

declare namespace Engine {
  type Backup = { name: string,
  /**
   * when it was made (ms)
   */
  time: number, size: number,
  /**
   * made by the program itself, not by the user's button
   */
  auto: boolean, note: string, };
  type BackupSaved = { name: string, time: number, };
  type DupBook = {
  /**
   * the book's path in the library
   */
  k: string, title: string, name: string, size: number, mine: boolean, db: boolean, ext: string, role: string | null,
  /**
   * the library path of the book this one comments on
   */
  target: string | null,
  /**
   * where its text is: { path } on the disk, { pack, id } or { db, id, lines }
   */
  src?: any, };
  type DupGroup = { items: Array<string>,
  /**
   * "same" (the same text), "title" (the same name), "text" (nearly the same text)
   */
  kind: string, sim: number, };
  type DupStartArgs = { books: Array<DupBook>, };
  type DupStatus = { done: boolean, groups?: Array<DupGroup>, stopped?: boolean, msg?: string, };
  type ExportArgs = { opts: SearchOpts, file: string, };
  type Font = { family: string, niqqud: boolean, teamim: boolean, };
  type FontsListArgs = {
  /**
   * read the computer's fonts again (the list is otherwise read once)
   */
  fresh?: boolean | null, };
  type FsHeadsArgs = { paths: Array<string>,
  /**
   * how many bytes of each (1500 when not said)
   */
  n?: number | null, };
  type FsKind = "directory" | "file";
  type FsListed = { name: string, kind: FsKind, size?: number, mtime?: number, };
  type FsSig = { sig: string, n: number, };
  type FsStat = { exists: boolean, kind?: FsKind, size?: number, mtime?: number, };
  type FsWalked = {
  /**
   * its path under the folder, with `/`: "sub/dir/name.ext"
   */
  p: string, size: number, mtime: number,
  /**
   * only in the cloud (not downloaded to this computer)
   */
  cloud: boolean, };
  type Highlight = { words: Array<string>, wild: Array<string>, raw: Array<string>, };
  type HistoryAddArgs = { q: string,
  /**
   * the search's options, kept as the window gave them
   */
  opts?: Untyped | null, };
  type Hit = { path: string, name: string, root: string, dir: string, ext: string, mtime: number, size: number, status: string, score: number, snippet: string, matches: number, };
  type MarkRangesArgs = {
  /**
   * the preview's text nodes
   */
  texts: Array<string>,
  /**
   * what the search answered as `highlight`
   */
  highlight: MarkWords,
  /**
   * a word may come with its prefix letters (the default)
   */
  prefixes?: boolean | null, };
  type MarkWords = { words: Array<string>, wild: Array<string>, };
  type MeasureArgs = { kind: string,
  /**
   * how many of the unit `from` (1 when not said)
   */
  value?: number | null, from: string, to: string,
  /**
   * the opinions not shown
   */
  off?: Array<string> | null, };
  type MeasureKind = { name: string,
  /**
   * Chazal's units: the name for many, for one
   */
  units: Array<[string, string]>,
  /**
   * today's units
   */
  modern: Array<string>, opinions: Array<string>, };
  type Measured = { same?: number, rows?: Array<[string, number]>, };
  type Nothing = Record<symbol, never>;
  type OcrAvailable = { engine: boolean, hebrew: boolean, };
  type OcrImageArgs = {
  /**
   * a page's picture drawn by the viewer: PNG, base64
   */
  png: string, };
  type OfName = { name: string, };
  type OfPath = { path: string, };
  type OpenUrlArgs = { url: string, };
  type PackSwapArgs = {
  /**
   * the pack in use
   */
  target: string,
  /**
   * the finished file that replaces it
   */
  new: string, };
  type PackSwapped = {
  /**
   * in place now; `false` = it waits as `<pack>.okpack.next` for the next start
   */
  now: boolean, };
  type Progress = { running: boolean, phase: string, total: number, done: number, current: string, errors: number, indexed_files: number, last_finished: number | null, };
  type Root = { path: string, name: string, };
  type SaveSettingsArgs = { settings: Settings, };
  type SaveTextArgs = { path: string, text: string, };
  type SearchOpts = { q: string, prefixes?: boolean | null,
  /**
   * all plain words within this many words of each other
   */
  near?: number | null, roots?: Array<string>, exts?: Array<string>, from?: number | null, to?: number | null,
  /**
   * "rel" | "name" | "date" | "date_asc"
   */
  sort?: string, offset?: number, limit?: number, names_only?: boolean, };
  type SearchResult = { total: number, hits: Array<Hit>, took_ms: number, highlight: Highlight, prefixes: boolean, error: string | null, };
  type SetTextArgs = { path: string, text: string,
  /**
   * how the text was made (`ocr` when not said)
   */
  status?: string | null, };
  type Settings = { roots: Array<Root>, prefixes: boolean, ocr: boolean, watch: boolean,
  /**
   * free-form UI preferences (theme, font size …) kept by the front end
   */
  ui: any, };
  type SettingsBackupArgs = {
  /**
   * the settings, as the JSON text the window made
   */
  text: string,
  /**
   * made by the program itself: only the newest of these are kept
   */
  auto?: boolean | null, note?: string | null, };
  type SettingsText = { text: string, };
  type TouchArgs = { which: string, path: string,
  /**
   * into the list (the default) or out of it
   */
  on?: boolean | null, };
  type Untyped = any;
  type UserAll = {
  /**
   * when the window last changed it (its own clock, ms)
   */
  t: number,
  /**
   * each key's value, as the JSON text the window gave (in the order they were first kept)
   */
  data: Record<string, string>, };
  type UserKept = { t: number, n: number, };
  type UserPut = {
  /**
   * when the window changed them (its own clock, ms)
   */
  t?: number | null,
  /**
   * each key's new value, as JSON text
   */
  set?: Record<string, string>,
  /**
   * the keys to remove
   */
  del?: Array<string> | null,
  /**
   * the keys not in `set` are removed
   */
  replace?: boolean | null, };
  type Which = { which: string, };

  interface Commands {
    align_pars: { args: any; answer: any };
    align_rows: { args: any; answer: any };
    bad_files: { args: Nothing; answer: Array<string> };
    book_lines: { args: any; answer: any };
    book_lines_many: { args: any; answer: any };
    book_map: { args: any; answer: any };
    book_open: { args: any; answer: any };
    book_parse: { args: any; answer: any };
    book_refs: { args: any; answer: any };
    book_text: { args: any; answer: any };
    cal_add: { args: any; answer: any };
    cal_diff: { args: any; answer: any };
    cal_info: { args: any; answer: any };
    cal_months: { args: any; answer: any };
    cal_year: { args: any; answer: any };
    clear: { args: Which; answer: boolean };
    corpus_find: { args: any; answer: any };
    corpus_scan: { args: any; answer: any };
    corpus_status: { args: any; answer: any };
    corpus_sync: { args: any; answer: any };
    dictate: { args: any; answer: any };
    dup_start: { args: DupStartArgs; answer: boolean };
    dup_status: { args: Nothing; answer: DupStatus };
    dup_stop: { args: Nothing; answer: boolean };
    export: { args: ExportArgs; answer: number };
    feedback_flush: { args: any; answer: any };
    feedback_pending: { args: any; answer: any };
    feedback_send: { args: any; answer: any };
    fonts_list: { args: FontsListArgs; answer: Array<Font> };
    fs_heads: { args: FsHeadsArgs; answer: Array<string | null> };
    fs_list: { args: OfPath; answer: Array<FsListed> };
    fs_sig: { args: OfPath; answer: FsSig };
    fs_stat: { args: OfPath; answer: FsStat };
    fs_walk: { args: OfPath; answer: Array<FsWalked> };
    garsinan_check: { args: any; answer: any };
    garsinan_export: { args: any; answer: any };
    garsinan_find: { args: any; answer: any };
    garsinan_import: { args: any; answer: any };
    garsinan_remove: { args: any; answer: any };
    garsinan_search: { args: any; answer: any };
    garsinan_status: { args: any; answer: any };
    garsinan_toc: { args: any; answer: any };
    garsinan_unit: { args: any; answer: any };
    gem: { args: any; answer: any };
    gem_calc: { args: any; answer: any };
    gem_find: { args: any; answer: any };
    has_word: { args: Nothing; answer: boolean };
    hcal_convert: { args: any; answer: any };
    hcal_days: { args: any; answer: any };
    hcal_diff: { args: any; answer: any };
    hcal_hmonth: { args: any; answer: any };
    hcal_places: { args: any; answer: any };
    hcal_year: { args: any; answer: any };
    hcal_zmanim: { args: any; answer: any };
    history_add: { args: HistoryAddArgs; answer: boolean };
    info: { args: OfPath; answer: Untyped };
    last_crash: { args: Nothing; answer: Untyped };
    lib_dates: { args: any; answer: any };
    lib_links: { args: any; answer: any };
    lib_scan: { args: any; answer: any };
    list: { args: Which; answer: Untyped };
    mark_ranges: { args: MarkRangesArgs; answer: Array<Array<number>> };
    measure: { args: MeasureArgs; answer: Measured };
    measures: { args: Nothing; answer: Array<MeasureKind> };
    meta_find: { args: any; answer: any };
    mikdash_check: { args: any; answer: any };
    mikdash_remove: { args: any; answer: any };
    mikdash_status: { args: any; answer: any };
    net_json: { args: any; answer: any };
    ocr_available: { args: Nothing; answer: OcrAvailable };
    ocr_image: { args: OcrImageArgs; answer: string };
    open: { args: OfPath; answer: boolean };
    open_url: { args: OpenUrlArgs; answer: boolean };
    open_word: { args: OfPath; answer: boolean };
    otz_lines: { args: any; answer: any };
    otz_pairs: { args: any; answer: any };
    otz_summary: { args: any; answer: any };
    otzdb_book: { args: any; answer: any };
    otzdb_open: { args: any; answer: any };
    pack_apply_delta: { args: any; answer: any };
    pack_book: { args: any; answer: any };
    pack_catalog: { args: any; answer: any };
    pack_credits: { args: any; answer: any };
    pack_dir: { args: Nothing; answer: string };
    pack_download: { args: any; answer: any };
    pack_download_status: { args: any; answer: any };
    pack_export: { args: any; answer: any };
    pack_import: { args: any; answer: any };
    pack_index_build: { args: any; answer: any };
    pack_index_download: { args: any; answer: any };
    pack_index_ensure: { args: any; answer: any };
    pack_index_status: { args: any; answer: any };
    pack_is_ours: { args: OfPath; answer: boolean };
    pack_open: { args: any; answer: any };
    pack_remove: { args: any; answer: any };
    pack_swap: { args: PackSwapArgs; answer: PackSwapped };
    pack_update_file: { args: any; answer: any };
    pack_version: { args: any; answer: any };
    pdf_available: { args: any; answer: any };
    pdf_close: { args: any; answer: any };
    pdf_export: { args: any; answer: any };
    pdf_layer: { args: any; answer: any };
    pdf_links: { args: any; answer: any };
    pdf_meta: { args: any; answer: any };
    pdf_open: { args: any; answer: any };
    pdf_outline: { args: any; answer: any };
    pdf_text: { args: any; answer: any };
    qk_find: { args: any; answer: any };
    qk_index: { args: any; answer: any };
    read_text_file: { args: OfPath; answer: SettingsText };
    rebuild: { args: Nothing; answer: boolean };
    refs_to: { args: any; answer: any };
    reveal: { args: OfPath; answer: boolean };
    save_settings: { args: SaveSettingsArgs; answer: Settings };
    save_text: { args: SaveTextArgs; answer: boolean };
    scan: { args: Nothing; answer: boolean };
    scanned: { args: Nothing; answer: Array<string> };
    screen_capture: { args: any; answer: any };
    search: { args: SearchOpts; answer: SearchResult };
    set_text: { args: SetTextArgs; answer: boolean };
    settings: { args: Nothing; answer: Settings };
    settings_backup: { args: SettingsBackupArgs; answer: BackupSaved };
    settings_backup_read: { args: OfName; answer: SettingsText };
    settings_backup_remove: { args: OfName; answer: boolean };
    settings_backups: { args: Nothing; answer: Array<Backup> };
    stats: { args: Nothing; answer: Untyped };
    status: { args: Nothing; answer: Progress };
    stop: { args: Nothing; answer: boolean };
    text: { args: OfPath; answer: string };
    text_compare: { args: any; answer: any };
    text_grep: { args: any; answer: any };
    touch: { args: TouchArgs; answer: boolean };
    user_all: { args: Nothing; answer: UserAll };
    user_put: { args: UserPut; answer: UserKept };
    wipe: { args: Nothing; answer: boolean };
    xlsx_read: { args: any; answer: any };
    yk_add_media: { args: any; answer: any };
    yk_add_model: { args: any; answer: any };
    yk_backup: { args: any; answer: any };
    yk_exists: { args: any; answer: any };
    yk_export: { args: any; answer: any };
    yk_export_status: { args: any; answer: any };
    yk_import: { args: any; answer: any };
    yk_import_status: { args: any; answer: any };
    yk_index: { args: any; answer: any };
    yk_list: { args: any; answer: any };
    yk_path: { args: any; answer: any };
    yk_read: { args: any; answer: any };
    yk_remove: { args: any; answer: any };
    yk_remove_media: { args: any; answer: any };
    yk_remove_model: { args: any; answer: any };
    yk_restore: { args: any; answer: any };
    yk_search: { args: any; answer: any };
    yk_write: { args: any; answer: any };
    yk_write_b64: { args: any; answer: any };
  }

  /** The commands that answer bytes (`DESK.callBin`). */
  interface BinCommands {
    pdf_page: { args: any };
  }

  /** A call of the engine: the command's name decides the arguments it takes and the answer it gives. */
  type Call = <K extends keyof Commands>(cmd: K, args?: Commands[K]['args']) => Promise<Commands[K]['answer']>;
  type CallBin = <K extends keyof BinCommands>(cmd: K, args?: BinCommands[K]['args']) => Promise<ArrayBuffer>;
}
