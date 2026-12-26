Unicode true
RequestExecutionLevel user
!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "x64.nsh"
Name "OUTFRAME Launcher"
OutFile "..\dist\OUTFRAME-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\OUTFRAME"
InstallDirRegKey HKCU "Software\OUTFRAME\Launcher" "Directory"
SetCompressor /SOLID lzma
VIProductVersion "2.0.0.0"
VIAddVersionKey "ProductName" "OUTFRAME Launcher"
VIAddVersionKey "FileDescription" "OUTFRAME Launcher Setup"
VIAddVersionKey "FileVersion" "2.0.0"
VIAddVersionKey "LegalCopyright" "OUTFRAME Games"
!define MUI_ICON "mark.ico"
!define MUI_UNICON "mark.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "OUTFRAME Launcher 2.0"
!define MUI_WELCOMEPAGE_TEXT "Установите лаунчер для Windows x64. На следующем экране выберите папку программы.$\r$\n$\r$\nПапку для игр можно изменить в настройках лаунчера. Установленные игры и сохранения останутся на месте.$\r$\n$\r$\nДля запуска нужен Microsoft Edge WebView2 Runtime."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\OUTFRAME.exe"
!define MUI_FINISHPAGE_SHOWREADME ""
!define MUI_FINISHPAGE_SHOWREADME_TEXT "Создать ярлык на рабочем столе"
!define MUI_FINISHPAGE_SHOWREADME_FUNCTION DesktopShortcut
!define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Russian"
!define APPKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\OUTFRAME"
Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Нужна 64-разрядная версия Windows."
    Abort
  ${EndIf}
FunctionEnd
Function DesktopShortcut
  CreateShortcut "$DESKTOP\OUTFRAME Launcher.lnk" "$INSTDIR\OUTFRAME.exe"
  WriteRegStr HKCU "Software\OUTFRAME\Launcher" "Desktop" "$INSTDIR"
FunctionEnd
Section
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  IfFileExists "$INSTDIR\Uninstall-OUTFRAME.exe" copyFiles
  IfFileExists "$INSTDIR\OUTFRAME.exe" conflict
  IfFileExists "$INSTDIR\OUTFRAME-LICENSES.txt" conflict
  IfFileExists "$INSTDIR\WebView2Loader.dll" conflict copyFiles
  conflict:
    MessageBox MB_ICONSTOP "В этой папке уже есть файлы программы. Выберите другую папку." /SD IDOK
    Abort
  copyFiles:
  File "..\dist\desktop\OUTFRAME.exe"
  File "..\dist\desktop\WebView2Loader.dll"
  File "..\dist\desktop\OUTFRAME-LICENSES.txt"
  WriteUninstaller "$INSTDIR\Uninstall-OUTFRAME.exe"
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/PORTABLE" $1
  IfErrors register
  Goto done
  register:
  CreateShortcut "$SMPROGRAMS\OUTFRAME Launcher.lnk" "$INSTDIR\OUTFRAME.exe"
  WriteRegStr HKCU "Software\OUTFRAME\Launcher" "Directory" "$INSTDIR"
  WriteRegStr HKCU "${APPKEY}" "DisplayName" "OUTFRAME Launcher"
  WriteRegStr HKCU "${APPKEY}" "DisplayVersion" "2.0.0"
  WriteRegStr HKCU "${APPKEY}" "Publisher" "OUTFRAME Games"
  WriteRegStr HKCU "${APPKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${APPKEY}" "DisplayIcon" "$INSTDIR\OUTFRAME.exe"
  WriteRegStr HKCU "${APPKEY}" "UninstallString" '"$INSTDIR\Uninstall-OUTFRAME.exe"'
  WriteRegDWORD HKCU "${APPKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${APPKEY}" "NoRepair" 1
  done:
SectionEnd
Section "Uninstall"
  SetShellVarContext current
  Delete "$INSTDIR\OUTFRAME.exe"
  IfFileExists "$INSTDIR\OUTFRAME.exe" 0 +3
    MessageBox MB_ICONSTOP "Закройте OUTFRAME и повторите удаление." /SD IDOK
    Abort
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\OUTFRAME-LICENSES.txt"
  Delete "$INSTDIR\Uninstall-OUTFRAME.exe"
  ReadRegStr $0 HKCU "Software\OUTFRAME\Launcher" "Desktop"
  StrCmp $0 "$INSTDIR" 0 +2
    Delete "$DESKTOP\OUTFRAME Launcher.lnk"
  ReadRegStr $0 HKCU "Software\OUTFRAME\Launcher" "Directory"
  StrCmp $0 "$INSTDIR" 0 done
  Delete "$SMPROGRAMS\OUTFRAME Launcher.lnk"
  DeleteRegKey HKCU "${APPKEY}"
  DeleteRegKey HKCU "Software\OUTFRAME\Launcher"
  done:
  RMDir "$INSTDIR"
SectionEnd
