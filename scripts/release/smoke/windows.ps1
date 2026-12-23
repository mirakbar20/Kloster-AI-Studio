# Installs, starts, installs again, and removes the Windows app on a clean computer.
# Usage: windows.ps1 <folder with the installer> <folder for pictures>
param(
  [Parameter(Mandatory)] [string] $Packages,
  [Parameter(Mandatory)] [string] $Pictures
)
$ErrorActionPreference = "Stop"
$installer = (Get-ChildItem $Packages -Filter "*-setup.exe").FullName
$folder = Join-Path $env:LOCALAPPDATA "Kloster AI Studio"
$program = Join-Path $folder "kloster-ai-studio.exe"
$database = Join-Path $env:APPDATA "ai.kloster.studio\kloster.db"
$registry = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Kloster AI Studio"
$port = 9333
New-Item -ItemType Directory -Force $Pictures | Out-Null

function Assert([bool] $condition, [string] $message) {
  if (-not $condition) { Write-Output "::error::$message"; exit 1 }
}

function Wait-Until([scriptblock] $condition, [int] $seconds, [string] $message) {
  for ($i = 0; $i -lt $seconds * 2; $i++) {
    if (& $condition) { return }
    Start-Sleep -Milliseconds 500
  }
  Assert $false $message
}

function Install-App([string[]] $more = @()) {
  $setup = Start-Process $installer -ArgumentList (@("/S") + $more) -PassThru -Wait
  Assert ($setup.ExitCode -eq 0) "The installer ended with code $($setup.ExitCode)"
  Assert (Test-Path $program) "The program is not in $folder"
}

function Save-Picture([string] $name) {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $screen = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $picture = New-Object System.Drawing.Bitmap $screen.Width, $screen.Height
  $graphics = [System.Drawing.Graphics]::FromImage($picture)
  $graphics.CopyFromScreen($screen.Location, [System.Drawing.Point]::Empty, $screen.Size)
  $picture.Save((Join-Path (Resolve-Path $Pictures) "$name.png"))
  $graphics.Dispose(); $picture.Dispose()
}

function Start-App([string] $name) {
  $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=$port"
  $app = Start-Process $program -PassThru
  Wait-Until { $app.Refresh(); $app.MainWindowTitle -eq "Kloster AI Studio" } 60 "${name}: no window appeared"
  Wait-Until { Test-Path $database } 20 "${name}: the app did not create its database"
  node (Join-Path $PSScriptRoot "page-text.mjs") $port "Kloster"
  Assert ($LASTEXITCODE -eq 0) "${name}: the window is empty"
  Save-Picture $name
  Assert (-not $app.HasExited) "${name}: the app ended by itself"
  return $app
}

Write-Output "== Install"
Install-App
$details = Get-ItemProperty $registry
Write-Output "Listed as $($details.DisplayName) $($details.DisplayVersion) by $($details.Publisher)"
Write-Output "Signature: $((Get-AuthenticodeSignature $installer).Status)"
$app = Start-App "first"

Write-Output "== Install it again while the app is open, as an update does"
$created = (Get-Item $database).CreationTimeUtc
Install-App @("/UPDATE")
Wait-Until { $app.HasExited } 20 "The installer left the old app open"
$app = Start-App "again"
Assert ((Get-Item $database).CreationTimeUtc -eq $created) "The database was replaced"
Stop-Process $app
$app.WaitForExit()

Write-Output "== Remove it"
Start-Process (Join-Path $folder "uninstall.exe") -ArgumentList "/S" -Wait
Wait-Until { -not (Test-Path $program) } 60 "The program is still there"
Wait-Until { -not (Test-Path $registry) } 20 "Windows still lists the program"
Assert (Test-Path $database) "Removing the program deleted the tasks of the person"
Write-Output "Everything passed."
