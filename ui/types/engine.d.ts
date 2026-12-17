// The contract between the window and the engine: every command, what it takes and what it answers.
// MADE from the Rust types (crates/okcore/src/contract.rs), never edited by hand:
//   OK_CONTRACT_WRITE=1 cargo test -p okcore the_windows_types
// A command with `any` is not typed yet (the languages plan, stage 1).

declare namespace Engine {
  type Nothing = Record<symbol, never>;
  type OcrAvailable = { engine: boolean, hebrew: boolean, };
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
  type SaveTextArgs = { path: string, text: string, };

  interface Commands {
    align_pars: { args: any; answer: any };
    align_rows: { args: any; answer: any };
    bad_files: { args: any; answer: any };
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
    clear: { args: any; answer: any };
    corpus_find: { args: any; answer: any };
    corpus_scan: { args: any; answer: any };
    corpus_status: { args: any; answer: any };
    corpus_sync: { args: any; answer: any };
    dictate: { args: any; answer: any };
    dup_start: { args: any; answer: any };
    dup_status: { args: any; answer: any };
    dup_stop: { args: any; answer: any };
    export: { args: any; answer: any };
    feedback_flush: { args: any; answer: any };
    feedback_pending: { args: any; answer: any };
    feedback_send: { args: any; answer: any };
    fonts_list: { args: any; answer: any };
    fs_heads: { args: any; answer: any };
    fs_list: { args: any; answer: any };
    fs_sig: { args: any; answer: any };
    fs_stat: { args: any; answer: any };
    fs_walk: { args: any; answer: any };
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
    history_add: { args: any; answer: any };
    info: { args: any; answer: any };
    last_crash: { args: any; answer: any };
    lib_dates: { args: any; answer: any };
    lib_links: { args: any; answer: any };
    lib_scan: { args: any; answer: any };
    list: { args: any; answer: any };
    mark_ranges: { args: any; answer: any };
    measure: { args: any; answer: any };
    measures: { args: any; answer: any };
    meta_find: { args: any; answer: any };
    mikdash_check: { args: any; answer: any };
    mikdash_remove: { args: any; answer: any };
    mikdash_status: { args: any; answer: any };
    net_json: { args: any; answer: any };
    ocr_available: { args: Nothing; answer: OcrAvailable };
    ocr_image: { args: any; answer: any };
    open: { args: any; answer: any };
    open_url: { args: OpenUrlArgs; answer: boolean };
    open_word: { args: any; answer: any };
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
    read_text_file: { args: any; answer: any };
    rebuild: { args: any; answer: any };
    refs_to: { args: any; answer: any };
    reveal: { args: any; answer: any };
    save_settings: { args: any; answer: any };
    save_text: { args: SaveTextArgs; answer: boolean };
    scan: { args: any; answer: any };
    scanned: { args: any; answer: any };
    screen_capture: { args: any; answer: any };
    search: { args: any; answer: any };
    set_text: { args: any; answer: any };
    settings: { args: any; answer: any };
    settings_backup: { args: any; answer: any };
    settings_backup_read: { args: any; answer: any };
    settings_backup_remove: { args: any; answer: any };
    settings_backups: { args: any; answer: any };
    stats: { args: any; answer: any };
    status: { args: any; answer: any };
    stop: { args: any; answer: any };
    text: { args: any; answer: any };
    text_compare: { args: any; answer: any };
    text_grep: { args: any; answer: any };
    touch: { args: any; answer: any };
    user_all: { args: any; answer: any };
    user_put: { args: any; answer: any };
    wipe: { args: any; answer: any };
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
