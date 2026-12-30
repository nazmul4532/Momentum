$ErrorActionPreference = "Stop"
$dir=Join-Path $env:LOCALAPPDATA 'MomentumCloudBackup'
$exe=Join-Path $dir 'MomentumCloudBackup.exe'
if (!(Test-Path -LiteralPath $exe) -or !(Test-Path -LiteralPath "$dir\wrangler.jsonc")) {throw "Build and configure the Cloud backup utility first"}
$identity=[System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$name='Momentum - Cloud backup'
$action=New-ScheduledTaskAction -Execute $exe -WorkingDirectory $dir
$daily=New-ScheduledTaskTrigger -Daily -At '8:00PM'
$settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 12) -RestartCount 2 -RestartInterval (New-TimeSpan -Minutes 30)
$principal=New-ScheduledTaskPrincipal -UserId $identity -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $name -Action $action -Trigger $daily -Principal $principal -Settings $settings -Description "Daily encrypted D1 snapshot with recovery verification. Retain three locally and report verification to Cloud Admin." -Force |Select-Object TaskName,State
