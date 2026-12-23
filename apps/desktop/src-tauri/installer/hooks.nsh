; NSIS saves the language only when it shows its windows. After a silent installation, each update
; would stop and ask for it.
!macro NSIS_HOOK_POSTINSTALL
  !insertmacro MUI_LANGDLL_SAVELANGUAGE
!macroend
