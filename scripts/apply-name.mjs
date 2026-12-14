// The program's name lives in ONE place: app.json at the top of the repository.
// Everything else takes it from there:
//   - the reader and the search window: the text @@APP_NAME@@ / @@APP_SITE@@ in their sources is filled in when they are built
//   - the desktop program (src-tauri/build.rs) reads app.json when it is compiled
//   - this script writes the name into src-tauri/tauri.conf.json (installer name, window title, publisher),
//     and writes src-tauri/windows/installer-hooks.nsh: the installer removes a copy installed under one of
//     the former names ("formerNamesEn"), so a change of name reaches users as an ordinary update
// Run after changing app.json:   node scripts/apply-name.mjs      (the build workflows run it too)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function appInfo() {
  const a = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
  for (const k of ['name', 'nameEn', 'site']) if (!a[k] || typeof a[k] !== 'string') throw new Error(`app.json: "${k}" is missing`);
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]*$/.test(a.nameEn)) throw new Error('app.json: "nameEn" may hold only English letters, digits, spaces, dots and hyphens (Windows uses it for the installation folder)');
  // the name of the installer file: lower case, hyphens
  a.formerNamesEn = (a.formerNamesEn || []).filter(n => n !== a.nameEn);
  for (const n of a.formerNamesEn) if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]*$/.test(n)) throw new Error('app.json: a former name may hold only English letters, digits, spaces, dots and hyphens: ' + n);
  a.slug = a.nameEn.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return a;
}
/** fills the name into a text of the user interface */
export function fillName(text, a = appInfo()) {
  return text.split('@@APP_MAKER_EN@@').join(a.makerEn || a.nameEn).split('@@APP_MAKER@@').join(a.maker || a.name).split('@@APP_NAME_EN@@').join(a.nameEn).split('@@APP_NAME@@').join(a.name).split('@@APP_SITE_SHORT@@').join(a.site.replace(/^https?:\/\//, '').replace(/\/$/, '')).split('@@APP_SITE@@').join(a.site);
}

/** the name of the Start menu shortcut: both names, so that Windows search finds either */
export function startMenuName(a) {
  return (a.name && a.name !== a.nameEn ? `${a.name} - ${a.nameEn}` : a.nameEn).replace(/["$`\\/:*?<>|]/g, '');
}

/** NSIS steps run by the installer after it has installed the program (Tauri's NSIS_HOOK_POSTINSTALL).
 *  A copy installed under a former English name is another program for Windows (its own folder, shortcuts and
 *  entry in "Apps"). Its own uninstaller is run silently; the user's settings and index are kept, because they
 *  live under the identifier, which never changes. */
function installerHooks(a) {
  const q = s => s.replace(/["$`\\]/g, '');
  const sc = startMenuName(a);
  const D = '$'; // NSIS variables start with $, which is special in these JS templates
  const one = n => `
  ; ---- "${q(n)}"
  ; (installations for the current user, as this installer makes; one for all users would need administrator rights)
  ReadRegStr ${D}R0 HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${q(n)}" "InstallLocation"
  ${D}{If} ${D}R0 != ""
    ; it had a shortcut on the desktop: the new name gets one too
    ${D}{If} ${D}{FileExists} "${D}DESKTOP\\${q(n)}.lnk"
      StrCpy ${D}R6 1
    ${D}{EndIf}
    !insertmacro OK_REMOVE_FORMER "${D}R0" "${q(n)}"
  ${D}{EndIf}`;
  return `; Written by scripts/apply-name.mjs from app.json – do not edit by hand.
; After installing: remove a copy of the program that was installed under a former name.

!macro OK_REMOVE_FORMER DIR NAME
  ; the location is written with quotes in the registry
  StrCpy ${D}R1 ${D}{DIR} 1
  ${D}{If} ${D}R1 == '"'
    StrCpy ${D}R2 ${D}{DIR} -1 1
  ${D}{Else}
    StrCpy ${D}R2 ${D}{DIR}
  ${D}{EndIf}
  ; never the folder that was just installed
  ${D}{If} ${D}R2 != ${D}INSTDIR
  ${D}{AndIf} ${D}{FileExists} "${D}R2\\uninstall.exe"
    DetailPrint "Removing the copy installed as ${D}{NAME}: ${D}R2"
    ; silent, and waits until it is done (_?= keeps the uninstaller in place); the settings are kept
    ExecWait '"${D}R2\\uninstall.exe" /S _?=${D}R2'
    Delete "${D}R2\\uninstall.exe"
    RMDir "${D}R2"
  ${D}{EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  StrCpy ${D}R6 0${a.formerNamesEn.map(one).join('')}
  ; the Start menu entry holds the Hebrew and the English name, so that a search in Windows finds the
  ; program in either language (Windows searches the names of the Start menu's shortcuts)
  ${D}{If} ${D}{FileExists} "${D}SMPROGRAMS\\${D}{PRODUCTNAME}.lnk"
    Delete "${D}SMPROGRAMS\\${sc}.lnk"
    Rename "${D}SMPROGRAMS\\${D}{PRODUCTNAME}.lnk" "${D}SMPROGRAMS\\${sc}.lnk"
  ${D}{EndIf}
  ; an update, or a copy under a former name that was just replaced, makes no shortcut by itself
  ${D}{IfNot} ${D}{FileExists} "${D}SMPROGRAMS\\${sc}.lnk"
    CreateShortcut "${D}SMPROGRAMS\\${sc}.lnk" "${D}INSTDIR\\${D}{MAINBINARYNAME}.exe"
    !insertmacro SetLnkAppUserModelId "${D}SMPROGRAMS\\${sc}.lnk"
  ${D}{EndIf}
  ${D}{If} ${D}R6 = 1
  ${D}{AndIfNot} ${D}{FileExists} "${D}DESKTOP\\${D}{PRODUCTNAME}.lnk"
    CreateShortcut "${D}DESKTOP\\${D}{PRODUCTNAME}.lnk" "${D}INSTDIR\\${D}{MAINBINARYNAME}.exe"
    !insertmacro SetLnkAppUserModelId "${D}DESKTOP\\${D}{PRODUCTNAME}.lnk"
  ${D}{EndIf}
  ; a new icon: Windows keeps the old picture of a shortcut pinned to the taskbar in its icon cache,
  ; so it is told that icons changed and asked to read them again
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  nsExec::Exec '"${D}SYSDIR\\ie4uinit.exe" -show'
!macroend

; the uninstaller removes the Start menu entry made above (not on an update)
!macro NSIS_HOOK_POSTUNINSTALL
  ${D}{If} ${D}UpdateMode <> 1
    Delete "${D}SMPROGRAMS\\${sc}.lnk"
  ${D}{EndIf}
!macroend
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const a = appInfo();
  const p = join(root, 'src-tauri/tauri.conf.json');
  const c = JSON.parse(readFileSync(p, 'utf8'));
  c.productName = a.nameEn;
  c.app.windows[0].title = a.name;
  c.bundle.publisher = a.makerEn || a.nameEn;
  c.bundle.copyright = a.makerEn || a.nameEn;
  c.bundle.shortDescription = `${a.nameEn} - Torah library reader and Hebrew full-text search`;
  c.bundle.windows.nsis.installerHooks = './windows/installer-hooks.nsh';
  writeFileSync(p, JSON.stringify(c, null, 2) + '\n');
  // with a byte order mark: NSIS reads the file as UTF-8 only so (the Hebrew name of the shortcut)
  writeFileSync(join(root, 'src-tauri/windows/installer-hooks.nsh'), '\ufeff' + installerHooks(a));
  console.log(`name: ${a.name} / ${a.nameEn} (installer file: ${a.slug}_<version>_x64-setup.exe)`);
}
