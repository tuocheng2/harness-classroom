# SPDX-FileCopyrightText: 2026 科学城春蕾学校 · 信息科技李老师
# SPDX-License-Identifier: Zlib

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
    'AGENTS.md',
    'SECURITY.md',
    'student\package.json',
    'student\package-lock.json',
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
    'scripts\package-windows.py',
    'scripts\verify-attribution.ps1',
    'scripts\test-attribution.ps1',
    'scripts\watermark-screenshots.cjs',
    '.github\workflows\windows-ci.yml',
    'start.cmd',
    'docs\screenshots\manifest.json'
)

foreach ($relativePath in $requiredFiles) {
    $path = Join-Path $ProjectRoot $relativePath
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "Required attribution file missing: $relativePath" }
    if (-not (Select-String -LiteralPath $path -SimpleMatch -Pattern $author -Quiet)) {
        throw "Attribution text missing from $relativePath"
    }
}

foreach ($relativePath in @('docs\assets\contact-xhs.jpg', 'docs\assets\contact-wechat.png')) {
    if (-not (Test-Path -LiteralPath (Join-Path $ProjectRoot $relativePath) -PathType Leaf)) {
        throw "Contact image missing: $relativePath"
    }
}

$sourceFiles = @(
    'teacher\teacher-client.cs',
    'teacher\classroom-control\admin.html',
    'teacher\classroom-control\game-launcher.cs',
    'teacher\classroom-control\index.js',
    'teacher\classroom-control\exe-packager.mjs',
    'teacher\classroom-control\student-gateway.test.mjs',
    'teacher\classroom-control\test.mjs',
    'student\launch.mjs',
    'student\plugin.mjs',
    'student\student-launcher.cs',
    'scripts\setup.ps1',
    'scripts\build-launchers.ps1',
    'scripts\package-windows.py',
    'scripts\verify-attribution.ps1',
    'scripts\test-attribution.ps1',
    'scripts\watermark-screenshots.cjs',
    '.github\workflows\windows-ci.yml',
    'start.cmd'
)

foreach ($relativePath in $sourceFiles) {
    $content = Get-Content -LiteralPath (Join-Path $ProjectRoot $relativePath) -Raw
    if (-not $content.Contains("SPDX-FileCopyrightText: 2026 $author")) {
        throw "Source attribution marker missing: $relativePath"
    }
    if (-not $content.Contains('SPDX-License-Identifier: Zlib')) {
        throw "Zlib source marker missing: $relativePath"
    }
}

foreach ($manifestPath in @('student\package.json', 'teacher\classroom-control\package.json')) {
    $metadata = Get-Content -LiteralPath (Join-Path $ProjectRoot $manifestPath) -Raw | ConvertFrom-Json
    if ($metadata.author -ne $author -or $metadata.license -ne 'Zlib') {
        throw "Author or Zlib package metadata missing from $manifestPath"
    }
}
$lock = Get-Content -LiteralPath (Join-Path $ProjectRoot 'student\package-lock.json') -Raw | ConvertFrom-Json -AsHashtable
if ($lock['packages']['']['license'] -ne 'Zlib') { throw 'Student lockfile root package license must be Zlib.' }

$license = Get-Content -LiteralPath (Join-Path $ProjectRoot 'LICENSE') -Raw
foreach ($text in @(
    'zlib License',
    "Copyright (c) 2026 $author",
    'SPDX-License-Identifier: Zlib',
    'The origin of this software must not be misrepresented',
    'Altered source versions must be plainly marked as such',
    'This notice may not be removed or altered from any source distribution.'
)) {
    if (-not $license.Contains($text)) { throw "Zlib license text missing: $text" }
}

$adminPage = Get-Content -LiteralPath (Join-Path $ProjectRoot 'teacher\classroom-control\admin.html') -Raw
$studentPlugin = Get-Content -LiteralPath (Join-Path $ProjectRoot 'student\plugin.mjs') -Raw
foreach ($page in @($adminPage, $studentPlugin)) {
    if (-not $page.Contains('harness-classroom-provenance')) { throw 'Homepage provenance metadata missing.' }
    if (-not $page.Contains('dcterms.rightsHolder')) { throw 'Homepage rights-holder metadata missing.' }
}

$root = (Resolve-Path $ProjectRoot).Path.TrimEnd('\') + '\'
$manifest = Get-Content -LiteralPath (Join-Path $ProjectRoot 'docs\screenshots\manifest.json') -Raw | ConvertFrom-Json
if ($manifest.author -ne $author -or $manifest.license -ne 'Zlib' -or [string]::IsNullOrWhiteSpace($manifest.watermark)) {
    throw 'Screenshot watermark manifest metadata is invalid.'
}
foreach ($asset in $manifest.assets) {
    $path = [IO.Path]::GetFullPath((Join-Path $ProjectRoot $asset.path))
    if (-not $path.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) { throw "Screenshot path escapes project root: $($asset.path)" }
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "Screenshot missing: $($asset.path)" }
    $imageText = [Text.Encoding]::UTF8.GetString([IO.File]::ReadAllBytes($path))
    if (-not $imageText.Contains($manifest.watermark)) { throw "Embedded screenshot watermark missing: $($asset.path)" }
    $actualHash = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actualHash -ne $asset.sha256.ToLowerInvariant()) { throw "Screenshot watermark or image changed: $($asset.path)" }
}

Write-Output "Attribution and Zlib watermark checks passed for $($sourceFiles.Count) source files and $($manifest.assets.Count) screenshots."
