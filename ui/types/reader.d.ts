// The reader's shared things, said as types where their plain-JS declaration cannot say them (the languages plan,
// stage 3). A part of the reader that is TypeScript reads these; the JS declaration names its type in a JSDoc comment.
declare namespace Reader {
  /** The user's settings (`S`, 01-core.js): the first ones (`DEF`) by their values, the ones named here by their types.
      Any other key is still let by, untyped, until every setting is named here: then the last line goes, and a
      misspelt setting is an error. */
  type Settings = typeof DEF & {
    /** the program checks for its own updates (off only when false) */
    updAuto?: boolean;
    /** the libraries are checked and updated (off only when false) */
    packAuto?: boolean;
    /** the opinions the measures converter does not show */
    measOff?: Record<string, string[]>;
  } & { [key: string]: any };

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
