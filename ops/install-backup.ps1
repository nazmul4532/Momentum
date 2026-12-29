# Run as the normal Windows user who owns the Momentum data.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$ExpectedVolumeSerial)
$ErrorActionPreference='Stop'
$repo = Split-Path -Parent $PSScriptRoot
$private = Join-Path $env:LOCALAPPDATA 'MomentumRecovery'
$program = Join-Path $private 'MomentumBackup.exe'
$identity=[Security.Principal.WindowsIdentity]::GetCurrent()
$disk=Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='G:'"
if (!$disk -or $disk.VolumeSerialNumber -ne $ExpectedVolumeSerial) { throw 'Wrong or missing recovery disk' }
if (!(Test-Path -LiteralPath $private)) {
    New-Item -ItemType Directory -Path $private | Out-Null
}
if ((Get-Item -LiteralPath $private).Attributes -band [IO.FileAttributes]::ReparsePoint) {throw 'Local directory must not be a link'}
$acl=Get-Acl -LiteralPath $private
$acl.SetAccessRuleProtection($true,$false)
foreach ($entry in $acl.Access) { $acl.RemoveAccessRuleSpecific($entry) }
foreach ($sid in @($identity.User, [Security.Principal.SecurityIdentifier]::new('S-1-5-18'))) {
    $rule=[Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow')
    $acl.AddAccessRule($rule)
}
Set-Acl -LiteralPath $private -AclObject $acl
Copy-Item -LiteralPath "$repo\dist\MomentumBackup.exe" -Destination $program -Force
if (!(Test-Path -LiteralPath "$private\drive.json")) {
    & $program init
    if ($LASTEXITCODE) { throw 'Drive registration failed' }
}
& $program run
if ($LASTEXITCODE) {throw 'Initial backup check failed'}
$taskName='Momentum - Encrypted backups'
$powerShellExe=Join-Path $PSHOME 'powershell.exe'
$arguments='-NoProfile -NonInteractive -WindowStyle Hidden -Command "& (Join-Path $env:LOCALAPPDATA ''MomentumRecovery\MomentumBackup.exe'') run; exit $LASTEXITCODE"'
$action=New-ScheduledTaskAction -Execute $powerShellExe -Argument $arguments -WorkingDirectory $private
$triggers=@(
    New-ScheduledTaskTrigger -AtLogOn -User $identity.Name
    New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 30)
)
$options=New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 15) -RestartCount 2 -RestartInterval (New-TimeSpan -Minutes 5)
$principal=New-ScheduledTaskPrincipal -UserId $identity.Name -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $triggers -Principal $principal -Settings $options -Description 'Momentum: verified encrypted snapshots to registered G: drive. Retain three changed copies.' -Force |Select-Object TaskName,State
Start-ScheduledTask -TaskName $taskName
