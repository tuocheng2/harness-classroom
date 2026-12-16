# Copyright 2026 科学城春蕾学校 · 信息科技李老师.
# SPDX-FileCopyrightText: 2026 科学城春蕾学校 · 信息科技李老师
# SPDX-License-Identifier: Apache-2.0

param(
    [string]$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
)

$ErrorActionPreference = 'Stop'
$author = '科学城春蕾学校 · 信息科技李老师'
$requiredFiles = @(
    'AUTHORS.md',
    'CITATION.cff',
    'NOTICE',
    'LICENSE',
    'README.md',
    'student\package.json',
    'teacher\classroom-control\package.json',
    'teacher\teacher-client.cs',
    'teacher\classroom-control\admin.html',
    'student\plugin.mjs',
    'student\student-launcher.cs',
    'teacher\classroom-control\game-launcher.cs',
    'teacher\classroom-control\index.js',
    'teacher\classroom-control\exe-packager.mjs',
    'teacher\classroom-control\student-gateway.test.mjs',
    'teacher\classroom-control\test.mjs',
    'student\launch.mjs',
    'scripts\setup.ps1',
    'scripts\build-launchers.ps1',
    'scripts\verify-attribution.ps1',
    '.github\workflows\windows-ci.yml'
)

foreach ($relativePath in $requiredFiles) {
    $path = Join-Path $ProjectRoot $relativePath
    if (-not (Test-Path -LiteralPath $path)) { throw "Required attribution file missing: $relativePath" }
    if (-not (Select-String -LiteralPath $path -SimpleMatch -Pattern $author -Quiet)) {
        throw "Attribution text missing from $relativePath"
    }
}

foreach ($manifest in @('student\package.json', 'teacher\classroom-control\package.json')) {
    $metadata = Get-Content -LiteralPath (Join-Path $ProjectRoot $manifest) -Raw | ConvertFrom-Json
    if ($metadata.author -ne $author -or $metadata.license -ne 'Apache-2.0') {
        throw "Author or Apache-2.0 package metadata missing from $manifest"
    }
}

$license = Get-Content -LiteralPath (Join-Path $ProjectRoot 'LICENSE') -Raw
if ($license -notmatch 'SPDX-License-Identifier: Apache-2\.0') { throw 'The Apache-2.0 SPDX identifier is missing.' }
Write-Output "Attribution checks passed for $author (Apache-2.0)."
