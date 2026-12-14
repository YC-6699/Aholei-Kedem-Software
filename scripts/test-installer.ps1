# Checks on a Windows machine that the new installer replaces a copy installed under a former name:
# installs version 2.0.0 ("Ohalei Kedem Search"), keeps a file in the program's settings folder, runs the
# new installer, and checks that the old copy is gone, the new one is there, and the settings stayed.
# Usage (after tauri build):  powershell -File scripts/test-installer.ps1
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$app = Get-Content app.json -Raw -Encoding utf8 | ConvertFrom-Json
$uninst = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall'
$oldName = 'Ohalei Kedem Search'
$data = Join-Path $env:APPDATA 'org.aholeikedem.search'

Write-Host "1. installing 2.0.0 ($oldName)"
$old = Join-Path $env:RUNNER_TEMP 'old-setup.exe'
Invoke-WebRequest 'https://github.com/YC-6699/Eshkolot/releases/download/v2.0.0/ohalei-kedem_2.0.0_x64-setup.exe' -OutFile $old
Start-Process -Wait -FilePath $old -ArgumentList '/S'
$oldDir = (Get-ItemProperty "$uninst\$oldName").InstallLocation.Trim('"')
if (-not (Test-Path (Join-Path $oldDir 'ohalei-kedem-search.exe'))) { throw "2.0.0 was not installed in $oldDir" }
New-Item -ItemType Directory -Force $data | Out-Null
Set-Content (Join-Path $data 'keep-me.txt') 'settings'

Write-Host "2. installing the new version ($($app.nameEn))"
$new = Get-ChildItem 'target\release\bundle\nsis\*-setup.exe' | Select-Object -First 1
Start-Process -Wait -FilePath $new.FullName -ArgumentList '/S'

Write-Host '3. checking'
$bad = @()
if (Test-Path "$uninst\$oldName") { $bad += "the entry '$oldName' is still in Apps" }
if (Test-Path (Join-Path $oldDir 'ohalei-kedem-search.exe')) { $bad += "the old program is still in $oldDir" }
if (-not (Test-Path "$uninst\$($app.nameEn)")) { $bad += "the entry '$($app.nameEn)' is missing" }
else {
  $newDir = (Get-ItemProperty "$uninst\$($app.nameEn)").InstallLocation.Trim('"')
  if (-not (Test-Path (Join-Path $newDir 'ohalei-kedem-search.exe'))) { $bad += "the new program is not in $newDir" }
  if (-not (Test-Path (Join-Path $newDir 'pdfium\pdfium.dll'))) { $bad += "the PDF engine (pdfium\pdfium.dll) is not in $newDir" }
}
$lnk = Join-Path $env:APPDATA ("Microsoft\Windows\Start Menu\Programs\" + $app.name + ' - ' + $app.nameEn + '.lnk')
if (-not (Test-Path -LiteralPath $lnk)) { $bad += "the Start menu shortcut '$lnk' is missing (Windows search in Hebrew and English)" }
if (-not (Test-Path (Join-Path $data 'keep-me.txt'))) { $bad += 'the settings folder was deleted' }
if ($bad.Count) { $bad | ForEach-Object { Write-Host "FAILED: $_" -ForegroundColor Red }; exit 1 }
Write-Host 'OK: the copy under the former name was replaced, the settings were kept' -ForegroundColor Green
