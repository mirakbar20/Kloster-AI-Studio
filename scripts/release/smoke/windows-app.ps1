# What the tests on Windows need: install the app, look into its window as a screen reader does, press a
# button, take a picture.
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$folder = Join-Path $env:LOCALAPPDATA "Kloster AI Studio"
$program = Join-Path $folder "kloster-ai-studio.exe"
$database = Join-Path $env:APPDATA "ai.kloster.studio\kloster.db"
$shown = @()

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

# Looks for a control in the window of the app and in the windows of its installer.
function Find-Control([string] $kind, [scriptblock] $fits) {
  $element = [System.Windows.Automation.AutomationElement]
  $all = [System.Windows.Automation.Condition]::TrueCondition
  $script:shown = @()
  foreach ($window in $element::RootElement.FindAll("Children", $all)) {
    if ($window.Current.ClassName -ne "#32770" -and $window.Current.Name -ne "Kloster AI Studio") { continue }
    foreach ($control in $window.FindAll("Descendants", $all)) {
      try { $current = $control.Current } catch { continue }
      $script:shown += "$($current.ControlType.ProgrammaticName -replace '^ControlType.', '') '$($current.Name)'"
      if ($current.ControlType.ProgrammaticName -eq "ControlType.$kind" -and $current.IsEnabled -and (& $fits $current.Name)) {
        return $control
      }
    }
  }
}

function Wait-Control([string] $kind, [scriptblock] $fits, [string] $message) {
  for ($i = 0; $i -lt 60; $i++) {
    $control = Find-Control $kind $fits
    if ($control) { return $control }
    Start-Sleep -Milliseconds 700
  }
  Save-Picture "failed"
  Write-Host "The windows show: $($shown -join ', ')"
  throw $message
}

function Press([string] $name) {
  $button = Wait-Control "Button" { $args[0] -eq $name } "There is no button '$name'"
  $button.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
  Write-Host "Pressed: $name"
}

function Wait-Text([string] $text) {
  Wait-Control "Text" { $args[0].Contains($text) } "The window does not show '$text'" | Out-Null
  Write-Host "The window shows: $text"
}
