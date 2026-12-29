param([string]$Python, [switch]$SkipInstall)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$base = Join-Path $env:LOCALAPPDATA 'MomentumBuild'
$venv = Join-Path $base 'venv'
$py = Join-Path $venv 'Scripts\python.exe'
if (!(Test-Path -LiteralPath $py)) {
    if ($Python) { & $Python -m venv $venv } else { py -3.14 -m venv $venv }
    if ($LASTEXITCODE) { throw 'Install 64-bit Python 3.14 first.' }
}
if (!$SkipInstall) {
    & $py -m ensurepip --upgrade
    if ($LASTEXITCODE) { throw 'Cannot install pip' }
    & $py -m pip install --require-hashes --only-binary=:all: -r requirements.lock
    if ($LASTEXITCODE) { throw 'Locked dependencies did not install' }
}
& $py -c 'import sys; assert (3,14,11) <= sys.version_info[:3] < (3,15)'
if ($LASTEXITCODE) { throw 'Use patched Python 3.14.11 or newer in the 3.14 series.' }
$assets = & $py -c 'from backend.server import ASSETS; print(*sorted(ASSETS),sep=chr(10))'
if ($LASTEXITCODE -or !$assets) { throw 'Missing web assets' }
$bundle = foreach ($asset in $assets) {
    if (!(Test-Path -LiteralPath "web\$asset" -PathType Leaf)) { throw "Missing $asset" }
    '--add-data'
    "$PSScriptRoot\web\$asset;web"
}
$common = @('--noconfirm','--onefile','--log-level','WARN','--icon',"$PSScriptRoot\Momentum.ico",'--paths',$PSScriptRoot,'--workpath',"$base\work",'--specpath',$base)
& $py -m PyInstaller @common --name MomentumBackup --distpath "$PSScriptRoot\dist" ops\backup.py
if ($LASTEXITCODE) { throw 'Backup utility build failed' }
& $py -m PyInstaller @common --windowed --name Momentum --distpath $PSScriptRoot @bundle desktop.py
if ($LASTEXITCODE) { throw 'Desktop build failed' }
