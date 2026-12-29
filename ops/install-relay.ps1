$ErrorActionPreference='Stop'
$dir=Join-Path $env:LOCALAPPDATA 'MomentumRelay'
$exe=Join-Path $dir 'MomentumRelay.exe'
if (!(Test-Path -LiteralPath "$dir\relay.dpapi")) {throw 'Pair the relay first'}
if (!(Test-Path -LiteralPath "$dir\signer.dpapi")) {throw 'Enroll the host signing key first'}
$name='Momentum - GPU relay'
$identity=[System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$action=New-ScheduledTaskAction -Execute $exe -WorkingDirectory $dir
$trigger=New-ScheduledTaskTrigger -AtLogOn -User $identity
$options=New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 2)
$principal=New-ScheduledTaskPrincipal -UserId $identity -LogonType Interactive -RunLevel Limited
Copy-Item -LiteralPath "$env:LOCALAPPDATA\MomentumBuild\relay\dist\MomentumRelay.exe" -Destination $exe
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Principal $principal -Settings $options -Description 'Outbound Momentum Cloud GPU connection. Inference requires Cloud Admin enablement.' -Force | Select-Object TaskName,State
Start-ScheduledTask -TaskName $name
