/*
 * Copyright 2026 科学城春蕾学校 · 信息科技李老师.
 * SPDX-FileCopyrightText: 2026 科学城春蕾学校 · 信息科技李老师
 * SPDX-License-Identifier: Apache-2.0
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('teacher controller uses separate admin and student ports', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'harness-classroom-'));
  const adminPort = 19120 + Math.floor(Math.random() * 200);
  const studentPort = adminPort + 1;
  const child = spawn(process.execPath, ['teacher/classroom-control/index.js'], {
    cwd: new URL('../..', import.meta.url),
    env: { ...process.env, CLASS_ADMIN_PORT: String(adminPort), CLASS_PORT: String(studentPort), CLASS_DATA: folder },
    stdio: 'ignore',
  });
  try {
    const deadline = Date.now() + 5000;
    let response;
    while (Date.now() < deadline) {
      try {
        response = await fetch(`http://127.0.0.1:${studentPort}/status`, { method: 'POST', headers: { 'content-type': 'application/json', origin: `http://127.0.0.1:${studentPort}` }, body: '{}' });
        break;
      } catch {
        await new Promise(resolve => setTimeout(resolve, 50));
      }
    }
    if (!response) throw new Error('controller startup timeout');
    assert.equal(response.status, 401);
  } finally {
    child.kill();
    await new Promise(resolve => {
      if (child.exitCode !== null || child.signalCode !== null) return resolve();
      child.once('exit', resolve);
      const timeout = setTimeout(() => { child.kill('SIGKILL'); resolve(); }, 5000);
      timeout.unref();
    });
    for (let attempt = 0; attempt < 8; attempt += 1) {
      try {
        await rm(folder, { recursive: true, force: true });
        break;
      } catch (error) {
        if (error.code !== 'EBUSY' || attempt === 7) throw error;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }
  }
});
