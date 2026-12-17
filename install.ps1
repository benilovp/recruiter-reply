# Copies Recruiter Reply to your user folder and lets Chrome start its local script.
$ErrorActionPreference = 'Stop'
$extensionId = 'lianlikbdcmmcohmdoehobokiieoklhc'
$hostName = 'com.recruiter_reply.host'
$target = Join-Path $HOME 'RecruiterReply'

$node = (Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if (-not $node) { throw 'Node.js was not found.' }

# Use the real claude.exe: the claude.cmd wrapper mangles JSON arguments.
$claude = (Get-Command claude.exe -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if (-not $claude) {
    $wrapper = (Get-Command claude.cmd -ErrorAction SilentlyContinue | Select-Object -First 1).Source
    if ($wrapper) {
        $claude = Join-Path (Split-Path $wrapper) 'node_modules\@anthropic-ai\claude-code\bin\claude.exe'
    }
}
if (-not $claude -or -not (Test-Path $claude)) { throw 'Claude Code was not found.' }

$criteria = Join-Path $PSScriptRoot 'criteria.json'
if (-not (Test-Path $criteria)) {
    throw 'criteria.json was not found. Copy criteria.example.json to criteria.json and fill in your own numbers.'
}

New-Item -ItemType Directory -Force $target | Out-Null
foreach ($folder in 'extension', 'host') {
    Copy-Item (Join-Path $PSScriptRoot $folder) $target -Recurse -Force
}

# PowerShell 5.1 adds a byte-order mark to UTF-8 files, which breaks JSON readers, so write without one.
function Write-Plain($path, $text) {
    [IO.File]::WriteAllText($path, $text, (New-Object Text.UTF8Encoding $false))
}
$hostDir = Join-Path $target 'host'
Copy-Item $criteria $hostDir -Force
Write-Plain "$hostDir\config.json" (@{ claude = $claude; model = 'haiku' } | ConvertTo-Json)
Write-Plain "$hostDir\host.cmd" "@echo off`r`n`"$node`" `"%~dp0host.js`"`r`n"
Write-Plain "$hostDir\manifest.json" (@{
    name            = $hostName
    description     = 'Recruiter Reply local script'
    path            = "$hostDir\host.cmd"
    type            = 'stdio'
    allowed_origins = @("chrome-extension://$extensionId/")
} | ConvertTo-Json)

$key = "HKCU:\Software\Google\Chrome\NativeMessagingHosts\$hostName"
New-Item -Path $key -Force | Out-Null
Set-ItemProperty -Path $key -Name '(default)' -Value "$hostDir\manifest.json"

Write-Host "Installed. Now load this folder in Chrome: $target\extension"
