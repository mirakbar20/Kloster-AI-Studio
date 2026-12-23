; NSIS saves the language only when it shows its windows. After a silent installation, each update
; would stop and ask for it. MUI_LANGDLL_SAVELANGUAGE does nothing here, after the uninstaller pages.
!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr "${MUI_LANGDLL_REGISTRY_ROOT}" "${MUI_LANGDLL_REGISTRY_KEY}" "${MUI_LANGDLL_REGISTRY_VALUENAME}" $LANGUAGE
!macroend
