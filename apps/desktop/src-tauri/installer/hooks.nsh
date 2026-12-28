; Windows can hold the program for a moment after it was closed, and an antivirus can too. Without the
; wait, an update stops with "Error opening file for writing". The app is closed here and not by the
; template, because the template writes the file right after that. After 15 seconds, the usual
; question of the installer appears.
!macro NSIS_HOOK_PREINSTALL
  !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
  Push $0
  Push $1
  ${If} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
    ${For} $1 1 60
      ClearErrors
      FileOpen $0 "$INSTDIR\${MAINBINARYNAME}.exe" a
      ${IfNot} ${Errors}
        FileClose $0
        ${ExitFor}
      ${EndIf}
      Sleep 250
    ${Next}
    ClearErrors
  ${EndIf}
  Pop $1
  Pop $0
!macroend

; NSIS saves the language only when it shows its windows. After a silent installation, each update
; would stop and ask for it. MUI_LANGDLL_SAVELANGUAGE does nothing here, after the uninstaller pages.
!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr "${MUI_LANGDLL_REGISTRY_ROOT}" "${MUI_LANGDLL_REGISTRY_KEY}" "${MUI_LANGDLL_REGISTRY_VALUENAME}" $LANGUAGE
!macroend
