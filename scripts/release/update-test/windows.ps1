# Lets an old version update itself, with real clicks, and looks at what runs afterwards.
param(
  [Parameter(Mandatory)] [string] $Old,
  [Parameter(Mandatory)] [string] $New,
  [Parameter(Mandatory)] [string] $Version,
  [Parameter(Mandatory)] [string] $Pictures
)
. (Join-Path $PSScriptRoot "../smoke/windows-app.ps1")
New-Item -ItemType Directory -Force $Pictures | Out-Null
$name = "kloster-ai-studio"

function Get-InstalledVersion { (Get-Item $program).VersionInfo.ProductVersion }
# Looking at the file itself could hold it at the moment when the installer replaces it.
function Get-ListedVersion {
  (Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Kloster AI Studio").DisplayVersion
}

$server = Start-Process node -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $Pictures "server.log") `
  -ArgumentList (Join-Path $PSScriptRoot "server.mjs"), (Resolve-Path $New), $Version

try {
  Install-App (Get-ChildItem $Old -Filter "*-setup.exe").FullName
  Write-Output "Installed: $(Get-InstalledVersion)"
  Assert ((Get-InstalledVersion) -ne $Version) "The old installer holds the new version"
  $app = Start-Process $program -PassThru
  Press "Skip for now"
  Press "Update to $Version"
  Save-Picture "before"
  $created = (Get-Item $database).CreationTimeUtc
  Press "Update and restart"

  Wait-Until { $app.HasExited } 60 "The old version did not close"
  Wait-Until { (Get-ListedVersion) -eq $Version } 60 "The new version was not installed"
  Assert ((Get-InstalledVersion) -eq $Version) "The installer kept the old program"
  Wait-Until { Get-Process $name -ErrorAction SilentlyContinue } 60 "The new version did not open by itself"
  Start-Sleep 5
  Save-Picture "after"
  Get-Process $name | Stop-Process -Force
  Start-Sleep 2

  $app = Start-Process $program -PassThru
  Press "Settings"
  Press "Updates"
  Wait-Text "You have the newest version."
  Press "About Kloster"
  Wait-Text $Version
  Assert ((Get-Item $database).CreationTimeUtc -eq $created) "The database was replaced"
  Stop-Process $app
  Write-Output "Everything passed."
}
finally {
  Stop-Process $server -ErrorAction SilentlyContinue
  Get-Content (Join-Path $Pictures "server.log")
}
