# Installs and removes the Windows app the way a person does: through the windows of the installer, in Uzbek.
# Usage: windows-wizard.ps1 <folder with the installer> <folder for pictures>
param(
  [Parameter(Mandatory)] [string] $Packages,
  [Parameter(Mandatory)] [string] $Pictures
)
. (Join-Path $PSScriptRoot "windows-app.ps1")
Add-Type -Namespace Win32 -Name Combo -MemberDefinition '[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr SendMessageW(IntPtr window, uint message, IntPtr start, string text);'
New-Item -ItemType Directory -Force $Pictures | Out-Null

function Next-Page([string] $button, [string] $picture) {
  Wait-Control "Button" { $args[0] -eq $button } "The installer has no button '$button'" | Out-Null
  Start-Sleep -Milliseconds 500
  Save-Picture $picture
  Press $button
}

# The installer remembers the language after the app is gone, and then does not ask for it.
Remove-Item "HKCU:\Software\Kloster AI Studio" -Recurse -ErrorAction Ignore

Write-Output "== Install"
Start-Process (Get-ChildItem $Packages -Filter "*-setup.exe").FullName
$languages = Wait-Control "ComboBox" { $true } "The installer does not ask for the language"
$selectString = 0x014D
[Win32.Combo]::SendMessageW([IntPtr] $languages.Current.NativeWindowHandle, $selectString, [IntPtr] -1, "O") | Out-Null
Next-Page "OK" "setup-1-language"
Next-Page "Keyingi >" "setup-2-welcome"
Next-Page "Oʻrnatish" "setup-3-folder"
Next-Page "Keyingi >" "setup-4-installed"
Next-Page "Tayyor" "setup-5-finish"
Assert (Test-Path $program) "The program is not in $folder"
Wait-Until { (Get-Process "kloster-ai-studio" -ErrorAction Ignore).MainWindowTitle -eq "Kloster AI Studio" } 60 "The installer did not open the app"
Start-Sleep -Seconds 3
Save-Picture "setup-6-opened"
$shortcut = Join-Path ([Environment]::GetFolderPath("Desktop")) "Kloster AI Studio.lnk"
Assert (Test-Path $shortcut) "There is no shortcut on the desktop"
Stop-Process -Name "kloster-ai-studio"

Write-Output "== Remove"
Start-Process (Join-Path $folder "uninstall.exe")
Next-Page "Oʻchirish" "setup-7-remove"
Next-Page "Yopish" "setup-8-removed"
Wait-Until { -not (Test-Path $program) } 30 "The program is still there"
Assert (-not (Test-Path $shortcut)) "The shortcut is still on the desktop"
Assert (Test-Path $database) "Removing the program deleted the tasks of the person"
Write-Output "Everything passed."
