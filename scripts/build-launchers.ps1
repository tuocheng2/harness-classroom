# Copyright 2026 科学城春蕾学校 · 信息科技李老师.
# SPDX-FileCopyrightText: 2026 科学城春蕾学校 · 信息科技李老师
# SPDX-License-Identifier: Apache-2.0
param(
    [string]$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
)

$ErrorActionPreference = 'Stop'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $csc)) { throw "找不到 C# 编译器 $csc" }

$common = @(
  '/nologo',
  '/optimize+',
  '/target:winexe',
  '/platform:anycpu',
  '/reference:System.dll',
  '/reference:System.Core.dll',
  '/reference:System.Drawing.dll',
  '/reference:System.Windows.Forms.dll',
  '/reference:System.Web.Extensions.dll',
  '/reference:System.IO.Compression.dll',
  '/reference:System.IO.Compression.FileSystem.dll'
)

& $csc @common ('/out:' + (Join-Path $ProjectRoot '教师端.exe')) (Join-Path $ProjectRoot 'teacher\teacher-client.cs')
if ($LASTEXITCODE -ne 0) { throw '教师端编译失败。' }

& $csc @common ('/out:' + (Join-Path $ProjectRoot 'student\启动.exe')) (Join-Path $ProjectRoot 'student\student-launcher.cs')
if ($LASTEXITCODE -ne 0) { throw '学生端启动器编译失败。' }

Write-Output '教师端.exe 和 student\启动.exe 已生成。'
