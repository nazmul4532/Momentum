param([string]$Python="$env:LOCALAPPDATA\MomentumBuild\venv\Scripts\python.exe")
$ErrorActionPreference="Stop"
$reviewed = "$env:LOCALAPPDATA\MomentumBuild\native3511\patched\venv\Scripts\python.exe"
if (!$PSBoundParameters.ContainsKey("Python") -and (Test-Path -LiteralPath $reviewed)) {
    $Python = $reviewed
}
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
