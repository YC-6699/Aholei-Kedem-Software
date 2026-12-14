# בנייה של "אשכולות" במחשב Windows (קובץ התקנה לבדיקה מקומית, בלי חתימת עדכון).
# דרישות (פעם אחת): Node.js 22, Rust (rustup), ו-Visual Studio Build Tools עם "Desktop development with C++".
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

node scripts/apply-name.mjs
node scripts/get-pdfium.mjs
Write-Host '1/3  בונה את הממשק...' -ForegroundColor Cyan
Push-Location ui
npm ci
npm run build
Pop-Location

Write-Host '2/3  מתקין את כלי הבנייה של Tauri...' -ForegroundColor Cyan
npm install -g @tauri-apps/cli@2.13.0

Write-Host '3/3  בונה את התוכנה ואת קובצי ההתקנה (בפעם הראשונה זה לוקח כמה דקות)...' -ForegroundColor Cyan
Push-Location src-tauri
tauri build --config tauri.local.conf.json
Pop-Location

$out = Resolve-Path 'target\release\bundle'
Write-Host "מוכן. קובצי ההתקנה נמצאים ב: $out" -ForegroundColor Green
explorer.exe $out
