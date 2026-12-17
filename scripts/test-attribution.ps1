# SPDX-FileCopyrightText: 2026 科学城春蕾学校 · 信息科技李老师
# SPDX-License-Identifier: Zlib

$ErrorActionPreference = 'Stop'
$project = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$tempRoot = Join-Path ([IO.Path]::GetTempPath()) ('harness-attribution-' + [guid]::NewGuid().ToString('N'))
$tempBase = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\') + '\'
if (-not ([IO.Path]::GetFullPath($tempRoot)).StartsWith($tempBase, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Attribution test directory is outside the system temporary directory.'
}

$files = @(
    'AUTHORS.md', 'CITATION.cff', 'NOTICE', 'LICENSE', 'README.md', 'AGENTS.md', 'SECURITY.md',
    'student\package.json', 'student\package-lock.json', 'teacher\classroom-control\package.json',
    'teacher\teacher-client.cs', 'teacher\classroom-control\admin.html', 'student\plugin.mjs',
    'student\student-launcher.cs', 'teacher\classroom-control\game-launcher.cs',
    'teacher\classroom-control\index.js', 'teacher\classroom-control\exe-packager.mjs',
    'teacher\classroom-control\student-gateway.test.mjs', 'teacher\classroom-control\test.mjs',
    'student\launch.mjs', 'scripts\setup.ps1', 'scripts\build-launchers.ps1',
    'scripts\verify-attribution.ps1', 'scripts\test-attribution.ps1', 'scripts\watermark-screenshots.cjs',
    'scripts\watermark-screenshots.cjs',
    '.github\workflows\windows-ci.yml', 'start.cmd', 'docs\screenshots\manifest.json',
    'docs\screenshots\teacher-overview.png', 'docs\screenshots\teacher-students.png',
    'docs\screenshots\teacher-submissions.png', 'docs\screenshots\student-classroom.png',
    'docs\screenshots\student-upload.png', 'docs\assets\contact-xhs.jpg', 'docs\assets\contact-wechat.png'
)

try {
    foreach ($relativePath in $files) {
        $source = Join-Path $project $relativePath
        if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { throw "Test fixture missing: $relativePath" }
        $destination = Join-Path $tempRoot $relativePath
        New-Item -ItemType Directory -Path (Split-Path $destination -Parent) -Force | Out-Null
        Copy-Item -LiteralPath $source -Destination $destination
    }

    $checker = Join-Path $tempRoot 'scripts\verify-attribution.ps1'
    & $checker -ProjectRoot $tempRoot | Out-Null

    $plugin = Join-Path $tempRoot 'student\plugin.mjs'
    $pluginText = Get-Content -LiteralPath $plugin -Raw
    $pluginText = $pluginText.Replace('SPDX-FileCopyrightText: 2026 科学城春蕾学校 · 信息科技李老师', 'SPDX-FileCopyrightText: modified')
    Set-Content -LiteralPath $plugin -Value $pluginText -Encoding utf8 -NoNewline
    $missingCreditDetected = $false
    try { & $checker -ProjectRoot $tempRoot | Out-Null } catch { $missingCreditDetected = $true }
    if (-not $missingCreditDetected) { throw 'Removing a source attribution marker was not detected.' }
    Copy-Item -LiteralPath (Join-Path $project 'student\plugin.mjs') -Destination $plugin -Force

    $screenshot = Join-Path $tempRoot 'docs\screenshots\teacher-overview.png'
    $bytes = [IO.File]::ReadAllBytes($screenshot)
    $manifest = Get-Content -LiteralPath (Join-Path $tempRoot 'docs\screenshots\manifest.json') -Raw | ConvertFrom-Json
    $watermarkBytes = [Text.Encoding]::UTF8.GetBytes($manifest.watermark)
    $watermarkOffset = -1
    for ($offset = 0; $offset -le $bytes.Length - $watermarkBytes.Length; $offset++) {
        $matchesWatermark = $true
        for ($index = 0; $index -lt $watermarkBytes.Length; $index++) {
            if ($bytes[$offset + $index] -ne $watermarkBytes[$index]) {
                $matchesWatermark = $false
                break
            }
        }
        if ($matchesWatermark) { $watermarkOffset = $offset; break }
    }
    if ($watermarkOffset -lt 0) { throw 'Test screenshot does not contain its embedded watermark.' }
    $bytes[$watermarkOffset] = $bytes[$watermarkOffset] -bxor 1
    [IO.File]::WriteAllBytes($screenshot, $bytes)
    $changedScreenshotDetected = $false
    try { & $checker -ProjectRoot $tempRoot | Out-Null } catch { $changedScreenshotDetected = $true }
    if (-not $changedScreenshotDetected) { throw 'Changing a screenshot watermark was not detected.' }

    Write-Output 'Attribution and screenshot watermark negative tests passed.'
}
finally {
    $resolved = [IO.Path]::GetFullPath($tempRoot)
    if ($resolved.StartsWith($tempBase, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $resolved)) {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
