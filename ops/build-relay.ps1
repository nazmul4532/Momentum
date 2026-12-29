param([Parameter(Mandatory)][string]$Python,[Parameter(Mandatory)][string]$Dependencies)
$ErrorActionPreference='Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$stage = Join-Path $env:LOCALAPPDATA 'MomentumBuild\relay'
& $Python -m PyInstaller --noconfirm --onefile --windowed --log-level WARN --name MomentumRelay --icon "$PWD\Momentum.ico" --paths $PWD.Path --paths $Dependencies --workpath "$stage\work" --distpath "$stage\dist" --specpath $stage ops/gpu_relay.py
if ($LASTEXITCODE) { throw 'Could not package relay' }
