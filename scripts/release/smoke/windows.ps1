# Installs, starts, installs again, and removes the Windows app on a clean computer.
# Usage: windows.ps1 <folder with the installer> <folder for pictures>
param(
  [Parameter(Mandatory)] [string] $Packages,
  [Parameter(Mandatory)] [string] $Pictures
)
. (Join-Path $PSScriptRoot "windows-app.ps1")
$installer = (Get-ChildItem $Packages -Filter "*-setup.exe").FullName
$registry = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Kloster AI Studio"
New-Item -ItemType Directory -Force $Pictures | Out-Null

function Start-App([string] $name) {
  $script:app = Start-Process $program -PassThru
  Wait-Until { $app.Refresh(); $app.MainWindowTitle -eq "Kloster AI Studio" } 60 "${name}: no window appeared"
  Wait-Until { Test-Path $database } 20 "${name}: the app did not create its database"
  Wait-Text "Kloster"
  Save-Picture $name
  Assert (-not $app.HasExited) "${name}: the app ended by itself"
}

Write-Output "== Install"
Install-App $installer
$details = Get-ItemProperty $registry
Write-Output "Listed as $($details.DisplayName) $($details.DisplayVersion) by $($details.Publisher)"
Write-Output "Signature: $((Get-AuthenticodeSignature $installer).Status)"
$language = (Get-ItemProperty "HKCU:\Software\Kloster AI Studio\Kloster AI Studio")."Installer Language"
Assert ([bool] $language) "The language was not saved, so each update would ask for it"
Start-App "first"

Write-Output "== Install it again while the app is open, as an update does"
$created = (Get-Item $database).CreationTimeUtc
Install-App $installer @("/UPDATE")
Wait-Until { $app.HasExited } 20 "The installer left the old app open"
Start-App "again"
Assert ((Get-Item $database).CreationTimeUtc -eq $created) "The database was replaced"
Stop-Process $app
$app.WaitForExit()

Write-Output "== Install it while Windows does not let anyone write the program for some seconds"
$size = (Get-Item $program).Length
Add-Content $program "old" -NoNewline
$me = "*$([Security.Principal.WindowsIdentity]::GetCurrent().User.Value)"
icacls $program /deny "${me}:(WD,AD)" | Out-Null
$setup = Start-Process $installer -ArgumentList "/S", "/UPDATE" -PassThru
$null = $setup.Handle
Start-Sleep 5
Assert (-not $setup.HasExited) "The installer did not wait for the program"
icacls $program /remove:d $me | Out-Null
$setup.WaitForExit()
Assert ($setup.ExitCode -eq 0) "The installer ended with code $($setup.ExitCode)"
Assert ((Get-Item $program).Length -eq $size) "The installer kept the old program"

Write-Output "== Remove it"
Start-Process (Join-Path $folder "uninstall.exe") -ArgumentList "/S" -Wait
Wait-Until { -not (Test-Path $program) } 60 "The program is still there"
Wait-Until { -not (Test-Path $registry) } 20 "Windows still lists the program"
Assert (Test-Path $database) "Removing the program deleted the tasks of the person"
Write-Output "Everything passed."
