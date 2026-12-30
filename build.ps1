param([string]$Python, [switch]$SkipInstall)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$base = Join-Path $env:LOCALAPPDATA 'MomentumBuild'
$venv = Join-Path $base 'venv'
$reviewed = Join-Path $base 'native3511\patched\venv'
if (!$Python -and (Test-Path -LiteralPath "$reviewed\Scripts\python.exe")) {
    # Keep the source-built cryptography wheel intact.
    $venv = $reviewed
    $SkipInstall = $true
}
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
& $py ops\check_native.py
if ($LASTEXITCODE) { throw 'Native library checks failed' }
$assets = & $py -c 'from backend.server import ASSETS; print(*sorted(ASSETS),sep=chr(10))'
if ($LASTEXITCODE -or !$assets) { throw 'Missing web assets' }
$bundle = foreach ($asset in $assets) {
    if (!(Test-Path -LiteralPath "web\$asset" -PathType Leaf)) { throw "Missing $asset" }
    '--add-data'
    "$PSScriptRoot\web\$asset;web"
}
$common = @('--noconfirm','--onefile','--log-level','WARN','--icon',"$PSScriptRoot\Momentum.ico",'--paths',$PSScriptRoot,'--workpath',"$base\work",'--specpath',$base)
$stage = Join-Path $base "verified-release"
& $py -m PyInstaller @common --name MomentumBackup --distpath $stage ops\backup.py
if ($LASTEXITCODE) { throw 'Backup utility build failed' }
& $py -m PyInstaller @common --windowed --name Momentum --distpath $stage @bundle desktop.py
if ($LASTEXITCODE) { throw 'Desktop build failed' }

& $py ops\check_native.py "$stage\Momentum.exe" "$stage\MomentumBackup.exe"
if ($LASTEXITCODE) { throw 'Release verification failed' }
& $py -c 'import subprocess,sys; subprocess.run(sys.argv[1:],timeout=60,check=True)' "$stage\Momentum.exe" --self-test
if ($LASTEXITCODE) { throw 'Packaged account and asset checks failed' }
New-Item -ItemType Directory -Force -Path "$PSScriptRoot\dist" | Out-Null
Copy-Item -LiteralPath "$stage\Momentum.exe" -Destination "$PSScriptRoot\Momentum.exe"
Copy-Item -LiteralPath "$stage\MomentumBackup.exe" -Destination "$PSScriptRoot\dist\MomentumBackup.exe"
