/*
 * Copyright 2026 科学城春蕾学校 · 信息科技李老师.
 * SPDX-FileCopyrightText: 2026 科学城春蕾学校 · 信息科技李老师
 * SPDX-License-Identifier: Apache-2.0
 */
import { statSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

function compilerPath(root) {
  const windows = process.env.WINDIR || 'C:\\Windows';
  return [
    join(windows, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
    join(windows, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe'),
    process.env.CLASSROOM_CSC,
  ].filter(Boolean).find(path => requireExists(path)) || '';
}

function requireExists(path) {
  try { return Boolean(statSync(path).isFile()); }
  catch { return false; }
}

function compile(compiler, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(compiler, args, { cwd, windowsHide:true });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
    const timer = setTimeout(() => child.kill(), 45000);
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('exit', code => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error((stderr || stdout || 'C# 编译失败。').slice(-1800)));
    });
  });
}

export async function buildStudentExe({ submission, root }) {
  const compiler = compilerPath(root);
  if (!compiler) throw new Error('教师机未安装 .NET Framework C# 编译器，无法生成 Windows EXE。');
  const sourceTemplate = join(dirname(fileURLToPath(import.meta.url)), 'game-launcher.cs');
  const source = await readFile(sourceTemplate, 'utf8');
  const config = JSON.parse(submission.config);
  const name = String(submission.name || '课堂游戏').normalize('NFKC').slice(0, 48);
  const payload = Buffer.from([
    name,
    config.sceneColor,
    config.islandColor,
    config.crystalColor,
    String(config.crystalCount),
    String(config.playerSpeed),
  ].join('\n'), 'utf8').toString('base64');
  const folder = await mkdtemp(join(tmpdir(), 'classroom-game-exe-'));
  try {
    const sourcePath = join(folder, 'game-launcher.cs');
    const outputPath = join(folder, 'ClassroomGame.exe');
    await writeFile(sourcePath, source.replace('__CLASSROOM_GAME__', payload), 'utf8');
    await compile(compiler, [
      '/nologo', '/target:winexe', '/platform:anycpu', '/optimize+',
      '/out:' + outputPath,
      '/reference:System.dll',
      '/reference:System.Drawing.dll',
      '/reference:System.Windows.Forms.dll',
      sourcePath,
    ], folder);
    const output = await readFile(outputPath);
    if (output.length < 1024 || output.subarray(0, 2).toString('ascii') !== 'MZ') throw new Error('EXE 输出未通过 PE 文件检查。');
    return output;
  } finally {
    await rm(folder, { recursive:true, force:true });
  }
}
