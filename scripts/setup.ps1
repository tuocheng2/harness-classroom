# Copyright 2026 科学城春蕾学校 · 信息科技李老师.
# SPDX-FileCopyrightText: 2026 科学城春蕾学校 · 信息科技李老师
# SPDX-License-Identifier: Apache-2.0
param(
    [string]$NodeVersion = '24.24.0'
)

$ErrorActionPreference = 'Stop'
$projectRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$verifyAttribution = Join-Path $PSScriptRoot 'verify-attribution.ps1'
$nodeVersionFile = Join-Path $projectRoot '.node-version'
if (Test-Path -LiteralPath $nodeVersionFile) {
    $NodeVersion = (Get-Content -LiteralPath $nodeVersionFile -Raw).Trim()
}
$studentRoot = Join-Path $projectRoot 'student'
$temp = Join-Path $env:TEMP "harness-classroom-build-node-$NodeVersion"
$archive = Join-Path $temp "node-v$NodeVersion-win-x64.zip"
$sums = Join-Path $temp 'SHASUMS256.txt'
$stage = Join-Path $temp 'stage'
$nodeRoot = Join-Path $stage "node-v$NodeVersion-win-x64"

New-Item -ItemType Directory -Path $temp -Force | Out-Null
if (-not (Test-Path -LiteralPath $archive)) {
    Invoke-WebRequest -Uri "https://nodejs.org/dist/v$NodeVersion/node-v$NodeVersion-win-x64.zip" -OutFile $archive
}
Invoke-WebRequest -Uri "https://nodejs.org/dist/v$NodeVersion/SHASUMS256.txt" -OutFile $sums
$line = Select-String -Path $sums -Pattern "node-v$NodeVersion-win-x64.zip" | Select-Object -First 1
if (-not $line) { throw "No published checksum was found for Node.js $NodeVersion." }
$expected = ($line.Line -split '\s+')[0].ToLowerInvariant()
$actual = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
if ($actual -ne $expected) { throw 'Node.js archive checksum did not match its published checksum.' }

if (-not (Test-Path -LiteralPath (Join-Path $nodeRoot 'node.exe'))) {
    New-Item -ItemType Directory -Path $stage -Force | Out-Null
    Expand-Archive -LiteralPath $archive -DestinationPath $stage -Force
}
$runtime = Join-Path $studentRoot 'node.exe'
Copy-Item -LiteralPath (Join-Path $nodeRoot 'node.exe') -Destination $runtime -Force
$npmCli = Join-Path $nodeRoot 'node_modules\npm\bin\npm-cli.js'
if (-not (Test-Path -LiteralPath $npmCli)) { throw 'The downloaded Node.js archive does not contain npm.' }

$previousPath = $env:PATH
$env:PATH = "$studentRoot;$nodeRoot;$previousPath"
try {
    & $runtime $npmCli ci --prefix $studentRoot --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org/
    if ($LASTEXITCODE -ne 0) { throw 'Installing pinned student dependencies failed.' }

    & $runtime $npmCli --prefix $studentRoot run check
    if ($LASTEXITCODE -ne 0) { throw 'Source syntax checks failed.' }

    & $runtime $npmCli --prefix $studentRoot test
    if ($LASTEXITCODE -ne 0) { throw 'Classroom integration tests failed.' }
} finally {
    $env:PATH = $previousPath
}

& (Join-Path $PSScriptRoot 'build-launchers.ps1') -ProjectRoot $projectRoot
& $verifyAttribution -ProjectRoot $projectRoot

Write-Output "Harness Classroom is ready at $projectRoot"
