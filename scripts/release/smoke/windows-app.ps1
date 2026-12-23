# What the tests on Windows need: install the app, look into its window as a screen reader does, press a
# button, take a picture.
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type -Namespace Win32 -Name Window -MemberDefinition @'
[DllImport("user32.dll")] public static extern IntPtr GetParent(IntPtr window);
[DllImport("user32.dll")] public static extern int GetDlgCtrlID(IntPtr control);
[DllImport("user32.dll")] public static extern bool PostMessageW(IntPtr window, uint message, IntPtr first, IntPtr second);
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr SendMessageW(IntPtr window, uint message, IntPtr first, string text);
'@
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

# Looks for a control in the window of the app and in the windows of its installer. UI Automation knows the
# kind of a control in the app. A control of the installer has it as the name of its class.
function Find-Control([string] $kind, [scriptblock] $fits) {
  $element = [System.Windows.Automation.AutomationElement]
  $all = [System.Windows.Automation.Condition]::TrueCondition
  $script:shown = @()
  foreach ($window in $element::RootElement.FindAll("Children", $all)) {
    $title = $window.Current.Name
    $installer = $window.Current.ClassName -eq "#32770" -and $title -match "Kloster|Installer Language"
    if (-not $installer -and $title -ne "Kloster AI Studio") { continue }
    foreach ($control in $window.FindAll("Descendants", $all)) {
      try { $current = $control.Current } catch { continue }
      $type = $installer ? $current.ClassName : ($current.ControlType.ProgrammaticName -replace "^ControlType.", "")
      $name = $installer ? ($current.Name -replace "&", "") : $current.Name
      $script:shown += "$type '$name'$($current.IsEnabled ? '' : ' (off)')"
      if ($type -eq $kind -and $current.IsEnabled -and (& $fits $name)) { return $control }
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

function Press([string] $wanted) {
  $button = Wait-Control "Button" { $args[0] -eq $wanted } "There is no button '$wanted'"
  $invoke = $null
  if ($button.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref] $invoke)) {
    $invoke.Invoke()
  }
  else {
    $command = 0x0111
    $window = [IntPtr] $button.Current.NativeWindowHandle
    $id = [IntPtr] [Win32.Window]::GetDlgCtrlID($window)
    [Win32.Window]::PostMessageW([Win32.Window]::GetParent($window), $command, $id, $window) | Out-Null
  }
  Write-Host "Pressed: $wanted"
}

function Wait-Text([string] $text) {
  Wait-Control "Text" { $args[0].Contains($text) } "The window does not show '$text'" | Out-Null
  Write-Host "The window shows: $text"
}
