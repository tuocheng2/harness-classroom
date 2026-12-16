REM Copyright 2026 科学城春蕾学校 · 信息科技李老师.
REM SPDX-FileCopyrightText: 2026 科学城春蕾学校 · 信息科技李老师
REM SPDX-License-Identifier: Apache-2.0
@echo off
cd /d "%~dp0"
if exist "教师端.exe" (
  start "信息课游戏平台教师端" "%~dp0教师端.exe"
  exit /b 0
)
echo First run setup is required. Dependencies will be downloaded from npmjs.org.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1"
if errorlevel 1 goto setupfailed
start "信息课游戏平台教师端" "%~dp0教师端.exe"
exit /b 0
:setupfailed
echo Setup failed. See the error above and check your network connection.
pause
exit /b 1
