# Installs and removes the Windows app the way a person does: through the windows of the installer, in Uzbek.
# Usage: windows-wizard.ps1 <folder with the installer> <folder for pictures>
param(
  [Parameter(Mandatory)] [string] $Packages,
  [Parameter(Mandatory)] [string] $Pictures
)
. (Join-Path $PSScriptRoot "windows-app.ps1")
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type -Namespace Win32 -Name Combo -MemberDefinition '[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr SendMessageW(IntPtr window, uint message, IntPtr start, string text);'
New-Item -ItemType Directory -Force $Pictures | Out-Null

function Find-Control([string] $kind, [string] $name) {
  $control = [System.Windows.Automation.AutomationElement]
  $dialogs = $control::RootElement.FindAll("Children",
    (New-Object System.Windows.Automation.PropertyCondition $control::ClassNameProperty, "#32770"))
  foreach ($dialog in $dialogs) {
    foreach ($found in $dialog.FindAll("Descendants", [System.Windows.Automation.Condition]::TrueCondition)) {
      $type = $found.Current.ControlType.ProgrammaticName
      if ($type -eq "ControlType.$kind" -and $found.Current.IsEnabled -and (-not $name -or $found.Current.Name -eq $name)) {
        return $found
      }
    }
  }
}

function Wait-Control([string] $kind, [string] $name) {
  Wait-Until { $script:found = Find-Control $kind $name; $null -ne $found } 60 "The installer has no $kind '$name'"
  Start-Sleep -Milliseconds 500
}

function Press([string] $name, [string] $picture) {
  Wait-Control "Button" $name
  Save-Picture $picture
  (Find-Control "Button" $name).GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
}

Write-Output "== Install"
Start-Process (Get-ChildItem $Packages -Filter "*-setup.exe").FullName
Wait-Control "ComboBox" ""
$selectString = 0x014D
[Win32.Combo]::SendMessageW([IntPtr] $found.Current.NativeWindowHandle, $selectString, [IntPtr] -1, "O") | Out-Null
Press "OK" "setup-1-language"
Press "Keyingi >" "setup-2-welcome"
Press "Oʻrnatish" "setup-3-folder"
Press "Keyingi >" "setup-4-installed"
Press "Tayyor" "setup-5-finish"
Assert (Test-Path $program) "The program is not in $folder"
Wait-Until { (Get-Process "kloster-ai-studio" -ErrorAction Ignore).MainWindowTitle -eq "Kloster AI Studio" } 60 "The installer did not open the app"
Start-Sleep -Seconds 3
Save-Picture "setup-6-opened"
$shortcut = Join-Path ([Environment]::GetFolderPath("Desktop")) "Kloster AI Studio.lnk"
Assert (Test-Path $shortcut) "There is no shortcut on the desktop"
Stop-Process -Name "kloster-ai-studio"

Write-Output "== Remove"
Start-Process (Join-Path $folder "uninstall.exe")
Press "Oʻchirish" "setup-7-remove"
Press "Yopish" "setup-8-removed"
Wait-Until { -not (Test-Path $program) } 30 "The program is still there"
Assert (-not (Test-Path $shortcut)) "The shortcut is still on the desktop"
Assert (Test-Path $database) "Removing the program deleted the tasks of the person"
Write-Output "Everything passed."
