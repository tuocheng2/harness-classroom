/*
 * Copyright 2026 科学城春蕾学校 · 信息科技李老师.
 * SPDX-FileCopyrightText: 2026 科学城春蕾学校 · 信息科技李老师
 * SPDX-License-Identifier: Zlib
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

const root = import.meta.dirname;
const home = join(root, 'data', 'home');
const profile = join(home, 'profiles', 'student');
const workspace = join(root, 'Projects');
const node = join(root, 'node.exe');
const entry = join(root, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js');

function option(name, fallback) {
  const index = process.argv.indexOf(name);
  return index === -1 ? fallback : process.argv[index + 1] || fallback;
}

function yamlString(value) {
  return JSON.stringify(value).replaceAll('\\', '/');
}

const teacherUrl = String(process.env.CLASSROOM_TEACHER_URL || option('--teacher-url', 'http://127.0.0.1:13221')).replace(/\/+$/, '');
const port = option('--port', process.env.CLASSROOM_STUDENT_PORT || '13222');
const host = option('--host', '127.0.0.1');
const plugin = join(root, 'plugin.mjs').replaceAll('\\', '/');

const connection = await fetch(teacherUrl + '/connection', {
  signal: AbortSignal.timeout(5000), redirect:'error'
}).then(response => response.ok ? response.json() : null).catch(() => null);
const direct = connection?.direct === true;
const configuredModel = String(connection?.model || 'deepseek-flash').trim();
const model = /^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,149}$/.test(configuredModel) ? configuredModel : 'deepseek-flash';
const endpoint = direct ? String(connection?.base || 'https://api.deepseek.com/anthropic').replace(/\/+$/, '') : teacherUrl + '/classroom';
mkdirSync(profile, { recursive: true });
mkdirSync(workspace, { recursive: true });
writeFileSync(join(profile, 'package.json'), JSON.stringify({
  name: 'harness-classroom-student-profile',
  private: true,
  author: '科学城春蕾学校 · 信息科技李老师',
  license: 'Zlib',
  repository: 'https://github.com/AteacherLi/harness-classroom',
  dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'] } },
}, null, 2) + '\n');
writeFileSync(join(profile, 'cordis.yml'), '[]\n');
writeFileSync(join(profile, 'cordis.patch.yml'), [
  '- id: ui-theme',
  '  config:',
  '    preference: light',
  '- id: session-log-deepseek',
  '  disabled: true',
  '- id: session-title-llm',
  '  disabled: true',
  '- id: agent-default-model',
  '  config:',
  '    provider: deepseek-official',
  '    model: ' + model,
  '- id: llm-deepseek',
  '  config:',
  `    baseURL: ${yamlString(endpoint)}`,
  direct ? '    apiKeyEnv: CLASSROOM_API_KEY' : '    apiKeyEnv: CLASSROOM_LOCAL',
  '- insert:',
  '    - id: classroom-control',
  `      name: ${yamlString(plugin)}`,
  '      inject: [webServer, deepseekLlmApiExtensions, llm]',
  `      config: { direct: ${direct}, teacherUrl: ${yamlString(teacherUrl)} }`,
  '',
].join('\n'));

const forwarded = process.argv.slice(2).filter((value, index, values) => {
  if (value === '--teacher-url' || value === '--port' || value === '--host') return false;
  if (index > 0 && ['--teacher-url', '--port', '--host'].includes(values[index - 1])) return false;
  return true;
});
const child = spawn(node, [entry, '--profile', 'student', '--port', port, '--host', host, ...forwarded], {
  cwd: workspace,
  stdio: 'inherit',
  env: { ...process.env, DEEPSEEK_API_KEY:'', CLASS_API_KEY:'', DSH_HOME: home, CLASSROOM_LOCAL: 'local-classroom-only', CLASSROOM_TEACHER_URL: teacherUrl },
  windowsHide: true,
});
child.on('exit', code => { process.exitCode = code ?? 1; });
