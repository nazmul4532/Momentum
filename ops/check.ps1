param([string]$Python="$env:LOCALAPPDATA\MomentumBuild\venv\Scripts\python.exe")
$ErrorActionPreference="Stop"
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
foreach ($file in (Get-ChildItem -LiteralPath web -Filter '*.js')) {
    node --check $file.FullName
    if ($LASTEXITCODE) {throw "Syntax error in $($file.Name)"}
}
node tests/check-app.js
if ($LASTEXITCODE) {throw 'Client checks failed'}
foreach ($file in (Get-ChildItem -LiteralPath tests -Filter 'check_*.py')) {
    & $Python $file.FullName
    if ($LASTEXITCODE) {throw "Test failed in $($file.Name)"}
}
