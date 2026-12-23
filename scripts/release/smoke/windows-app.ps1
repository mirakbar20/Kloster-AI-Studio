# What both tests on Windows need: install the app, start it, look into its window, take a picture.
$ErrorActionPreference = "Stop"
$folder = Join-Path $env:LOCALAPPDATA "Kloster AI Studio"
$program = Join-Path $folder "kloster-ai-studio.exe"
$database = Join-Path $env:APPDATA "ai.kloster.studio\kloster.db"
$port = 9333

function Assert([bool] $condition, [string] $message) {
  if (-not $condition) { Write-Output "::error::$message"; exit 1 }
}

function Wait-Until([scriptblock] $condition, [int] $seconds, [string] $message) {
  for ($i = 0; $i -lt $seconds * 2; $i++) {
    if (& $condition) { return }
    Start-Sleep -Milliseconds 500
  }
  Save-Picture "failed"
  Assert $false $message
}

function Install-App([string] $installer, [string[]] $more = @()) {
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

function Use-Window([string] $action, [string] $name) {
  node (Join-Path $PSScriptRoot "../smoke/webview2.mjs") $port $action $name
  if ($LASTEXITCODE -ne 0) { Save-Picture "failed" }
  Assert ($LASTEXITCODE -eq 0) "$action '$name' failed"
}
