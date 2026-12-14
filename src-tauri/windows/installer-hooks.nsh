; Written by scripts/apply-name.mjs from app.json – do not edit by hand.
; After installing: remove a copy of the program that was installed under a former name.

!macro OK_REMOVE_FORMER DIR NAME
  ; the location is written with quotes in the registry
  StrCpy $R1 ${DIR} 1
  ${If} $R1 == '"'
    StrCpy $R2 ${DIR} -1 1
  ${Else}
    StrCpy $R2 ${DIR}
  ${EndIf}
  ; never the folder that was just installed
  ${If} $R2 != $INSTDIR
  ${AndIf} ${FileExists} "$R2\uninstall.exe"
    DetailPrint "Removing the copy installed as ${NAME}: $R2"
    ; silent, and waits until it is done (_?= keeps the uninstaller in place); the settings are kept
    ExecWait '"$R2\uninstall.exe" /S _?=$R2'
    Delete "$R2\uninstall.exe"
    RMDir "$R2"
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  StrCpy $R6 0
  ; ---- "Ohalei Kedem Search"
  ; (installations for the current user, as this installer makes; one for all users would need administrator rights)
  ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ohalei Kedem Search" "InstallLocation"
  ${If} $R0 != ""
    ; it had a shortcut on the desktop: the new name gets one too
    ${If} ${FileExists} "$DESKTOP\Ohalei Kedem Search.lnk"
      StrCpy $R6 1
    ${EndIf}
    !insertmacro OK_REMOVE_FORMER "$R0" "Ohalei Kedem Search"
  ${EndIf}
  ; ---- "Aholei Kedem"
  ; (installations for the current user, as this installer makes; one for all users would need administrator rights)
  ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Aholei Kedem" "InstallLocation"
  ${If} $R0 != ""
    ; it had a shortcut on the desktop: the new name gets one too
    ${If} ${FileExists} "$DESKTOP\Aholei Kedem.lnk"
      StrCpy $R6 1
    ${EndIf}
    !insertmacro OK_REMOVE_FORMER "$R0" "Aholei Kedem"
  ${EndIf}
  ; the Start menu entry holds the Hebrew and the English name, so that a search in Windows finds the
  ; program in either language (Windows searches the names of the Start menu's shortcuts)
  ${If} ${FileExists} "$SMPROGRAMS\${PRODUCTNAME}.lnk"
    Delete "$SMPROGRAMS\אשכולות - Eshkolot.lnk"
    Rename "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$SMPROGRAMS\אשכולות - Eshkolot.lnk"
  ${EndIf}
  ; an update, or a copy under a former name that was just replaced, makes no shortcut by itself
  ${IfNot} ${FileExists} "$SMPROGRAMS\אשכולות - Eshkolot.lnk"
    CreateShortcut "$SMPROGRAMS\אשכולות - Eshkolot.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    !insertmacro SetLnkAppUserModelId "$SMPROGRAMS\אשכולות - Eshkolot.lnk"
  ${EndIf}
  ${If} $R6 = 1
  ${AndIfNot} ${FileExists} "$DESKTOP\${PRODUCTNAME}.lnk"
    CreateShortcut "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    !insertmacro SetLnkAppUserModelId "$DESKTOP\${PRODUCTNAME}.lnk"
  ${EndIf}
  ; a new icon: Windows keeps the old picture of a shortcut pinned to the taskbar in its icon cache,
  ; so it is told that icons changed and asked to read them again
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  nsExec::Exec '"$SYSDIR\ie4uinit.exe" -show'
!macroend

; the uninstaller removes the Start menu entry made above (not on an update)
!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    Delete "$SMPROGRAMS\אשכולות - Eshkolot.lnk"
  ${EndIf}
!macroend
