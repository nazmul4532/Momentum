param([Parameter(Mandatory)][ValidateSet("Teams","Google")][string]$Channel)
$ErrorActionPreference = "Stop"
$root = Join-Path $env:LOCALAPPDATA "MomentumCloudBackup"
$node = Join-Path $root "node_modules\node-win-x64\bin\node.exe"
$wrangler = Join-Path $root "node_modules\wrangler\bin\wrangler.js"
$config = Join-Path (Split-Path -Parent $PSScriptRoot) "cloud\wrangler.local.jsonc"
if (!(Test-Path -LiteralPath $config)) {throw "Missing local deployment configuration."}
$env:WRANGLER_SEND_METRICS="false"
$env:WRANGLER_LOG="error"
if ($Channel -eq "Teams") {
    $key="TEAMS_WEBHOOK"
    $secret=Read-Host "Teams Workflows URL (hidden)" -AsSecureString
    $value=[System.Net.NetworkCredential]::new("",$secret).Password.Trim()
    $url=[uri]$value
    if ($url.Scheme -ne "https" -or $url.Port -ne 443 -or $url.UserInfo -or
        $url.Host -notmatch '\.(logic\.azure\.com|environment\.api\.powerplatform\.com)$' -or
        $value -match '\s') {throw "Use a Microsoft Workflows HTTPS endpoint."}
} else {
    $key="PICKUP_HASH"
    $value=(Read-Host "Public fingerprint printed by pair").Trim()
    if ($value -cnotmatch '^[a-zA-Z0-9_-]{43}$') {throw "Invalid fingerprint."}
}
try {
    $value | & $node $wrangler secret put $key --config $config
    if ($LASTEXITCODE) {throw "Worker configuration failed."}
} finally {
    $value=$null
    $secret=$null
    $url=$null
}
if ($Channel -eq "Google") {
    New-Item -ItemType File -Path "$root\drive.enabled" -Force | Out-Null
    Start-ScheduledTask -TaskName "Momentum - Cloud backup"
    Write-Output "After the backup succeeds run install in Apps Script."
} else {
    Write-Output "Open Admin, Alerts and history, then Test direct notifications."
}
