param([string]$Python="$env:LOCALAPPDATA\MomentumBuild\venv\Scripts\python.exe", [switch]$Audit, [string]$Auditor)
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

if ($Audit) {
    if (!$Auditor) { $Auditor = (Get-Command pip-audit.exe -CommandType Application).Source }
    $packages = Join-Path (Split-Path -Parent (Split-Path -Parent $Python)) 'Lib\site-packages'
    & $Auditor -r requirements.lock --disable-pip --no-deps --progress-spinner off
    if ($LASTEXITCODE) {throw "Locked dependency audit failed"}
    & $Auditor --path $packages --progress-spinner off
    if ($LASTEXITCODE) {throw "Build environment audit failed"}
    & $Python ops/check_native.py Momentum.exe dist/MomentumBackup.exe
    if ($LASTEXITCODE) {throw "Packaged dependency check failed"}
    @"
from ops import backup
from pathlib import Path
import subprocess
folder = backup.destination()
if not folder:
    raise SystemExit("Connect the configured backup drive.")
copies = sorted(folder.glob(backup.PATTERN))
if not copies:
    raise SystemExit("No backups found.")
for archive in copies:
    if archive.is_symlink() or not archive.is_file():
        raise SystemExit("Unexpected backup entry.")
    subprocess.run([str(Path("dist/MomentumBackup.exe").resolve()), "verify", str(archive)], check=True)
"@ | & $Python -
    if ($LASTEXITCODE) {throw "Recovery drill failed"}
}
