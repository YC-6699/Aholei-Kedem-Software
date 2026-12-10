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
  ; ---- "Ohalei Kedem Search"
  ; (installations for the current user, as this installer makes; one for all users would need administrator rights)
  ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ohalei Kedem Search" "InstallLocation"
  ${If} $R0 != ""
    !insertmacro OK_REMOVE_FORMER "$R0" "Ohalei Kedem Search"
  ${EndIf}
!macroend
