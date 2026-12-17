/*
 * Copyright 2026 科学城春蕾学校 · 信息科技李老师.
 * SPDX-FileCopyrightText: 2026 科学城春蕾学校 · 信息科技李老师
 * SPDX-License-Identifier: Zlib
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function waitFor(url) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try { return await fetch(url); }
    catch { await new Promise(resolve => setTimeout(resolve, 50)); }
  }
  throw new Error('课堂服务启动超时。');
}

function closeServer(server) {
  return new Promise(resolve => server.close(() => resolve()));
}

test('student Harness gateway forwards model traffic and accepts teacher-reviewed uploads', async () => {
  let modelRequests = 0;
  let largestModelRequestBytes = 0;
  let forwardedMaxTokens;
  const model = createServer((req, res) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => {
      if (req.url?.endsWith('/messages')) {
        modelRequests += 1;
        const body = Buffer.concat(chunks);
        largestModelRequestBytes = Math.max(largestModelRequestBytes, body.length);
        forwardedMaxTokens = JSON.parse(body).max_tokens;
      }
      const events = [
        ['message_start', { type: 'message_start', message: { id: 'msg_1', type: 'message', role: 'assistant', content: [], model: 'deepseek-flash', stop_reason: null, stop_sequence: null, usage: { input_tokens: 8, output_tokens: 0 } } }],
        ['content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }],
        ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: '网关回复' } }],
        ['content_block_stop', { type: 'content_block_stop', index: 0 }],
        ['message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 4 } }],
        ['message_stop', { type: 'message_stop' }],
      ];
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      for (const [event, data] of events) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      res.end();
    });
  });
  await new Promise(resolve => model.listen(0, '127.0.0.1', resolve));

  const folder = await mkdtemp(join(tmpdir(), 'harness-classroom-gateway-'));
  const adminPort = 23000 + Math.floor(Math.random() * 1000);
  const studentPort = adminPort + 1;
  const child = spawn(process.execPath, ['teacher/classroom-control/index.js'], {
    cwd: new URL('../..', import.meta.url),
    env: { ...process.env, CLASS_ADMIN_PORT: String(adminPort), CLASS_PORT: String(studentPort), CLASS_DATA: folder, CLASS_API_KEY: 'mock-key' },
    stdio: 'ignore',
  });

  try {
    const page = await (await waitFor(`http://127.0.0.1:${adminPort}/`)).text();
    const nonce = page.match(/const nonce='([^']+)'/)?.[1];
    assert.ok(nonce);
    async function admin(path, body, method = 'POST') {
      const response = await fetch(`http://127.0.0.1:${adminPort}/${path}`, {
        method,
        headers: { 'content-type': 'application/json', 'x-class-admin': nonce },
        body: method === 'POST' ? JSON.stringify(body || {}) : undefined,
      });
      return { status: response.status, data: await response.json() };
    }

    const configured = await admin('config', { base: `http://127.0.0.1:${model.address().port}/anthropic`, model: 'deepseek-flash', cap: 1, tokenEnabled: true, tokenCap: 24, key: 'mock-key' });
    assert.equal(configured.status, 200);
    const roster = await admin('students', { students: [{ name: '网关同学', limit: 1 }] });
    const joinResponse = await fetch(`http://127.0.0.1:${studentPort}/join`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: roster.data.code, name: '网关同学', device: 'c'.repeat(64) }),
    });
    const joined = await joinResponse.json();
    await admin('student', { id: joined.id, action: 'active' });

    const longHistory = 'history '.repeat(13 * 1024 * 1024 / 8);
    const modelResponse = await fetch(`http://127.0.0.1:${studentPort}/classroom/v1/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream', 'x-deepseek-harness-classroom-token': joined.token, 'x-deepseek-harness-session-id':'session-1' },
      body: JSON.stringify({ model: 'deepseek-flash', max_tokens:32768, system:longHistory, messages: [{ role: 'user', content: '你好' }], stream: true }),
    });
    assert.equal(modelResponse.status, 200);
    assert.match(await modelResponse.text(), /网关回复/);
    assert.equal(modelRequests, 1);
    assert.ok(largestModelRequestBytes > 12 * 1024 * 1024);
    assert.equal(forwardedMaxTokens, 32768);
    const repeated = await fetch(`http://127.0.0.1:${studentPort}/classroom/v1/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream', 'x-deepseek-harness-classroom-token': joined.token, 'x-deepseek-harness-session-id':'session-1' },
      body: JSON.stringify({ model: 'deepseek-flash', messages: [{ role: 'user', content: '你好' }], stream: true }),
    });
    assert.equal(repeated.status, 200);
    await repeated.text();
    assert.equal(modelRequests, 2);
    const midState = await admin('state', null, 'GET');
    assert.equal(midState.data.students[0].used, 1);
    assert.equal(midState.data.students[0].token_used, 24);

    const exhausted = await fetch(`http://127.0.0.1:${studentPort}/classroom/v1/messages`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-deepseek-harness-classroom-token': joined.token }, body: JSON.stringify({messages:[{role:'user',content:'test'}]}),
    });
    assert.equal(exhausted.status, 403);

    await admin('reset', {});
    const direct = await admin('config', {
      direct:true, model:'classroom-lesson-model', base:'https://api.example.org/v1',
      key:'mock-direct-key', cap:1, tokenEnabled:true, tokenCap:24,
    });
    assert.equal(direct.data.direct, 1);
    const connectionResponse = await fetch(`http://127.0.0.1:${studentPort}/connection`);
    assert.deepEqual(await connectionResponse.json(), { direct:true, base:'https://api.example.org/v1', model:'classroom-lesson-model' });
    const studentConfiguration = await admin('student-config', null, 'GET');
    assert.equal(studentConfiguration.data.base, 'https://api.example.org/v1', JSON.stringify(studentConfiguration));
    assert.equal(studentConfiguration.data.model, 'classroom-lesson-model', JSON.stringify(studentConfiguration));
    const teacherUrl='http://127.0.0.1:'+studentPort;
    const {apply}=await import('../../student/plugin.mjs');
    const {Readable}=await import('node:stream');
    const events={};
    let route;
    apply({
      on:(event,handler)=>events[event]=handler,
      effect:fn=>fn(),
      webServer:{register:r=>route=r.handler}
    },{direct:true,teacherUrl});
    const rows=[];
    events['webserver/index-inject'](rows);
    new Function(rows.at(-1).text);
    const request=Readable.from([Buffer.from(JSON.stringify({
      name:'直连同学',device:'d'.repeat(64),code:roster.data.code
    }))]);
    request.method='POST';
    request.url='/classroom/control/login';
    let identity;
    await route(request,{writeHead(){},end(body){identity=JSON.parse(body)}});
    const simulate=async (id='turn1')=>{
      const options={sessionId:'direct-test',provider:'deepseek-official',model:'classroom-lesson-model',
        messages:[{role:'user',source:{kind:'user'},id,content:'模拟消息'}]};
      for await(const chunk of events['llm/stream'](options,async function*(){
        yield {type:'usage',usage:{inputTokens:8,outputTokens:4,totalTokens:12}};
      }))assert.equal(chunk.type,'usage');
    };
    await assert.rejects(simulate(),/课堂|批准/);
    await admin('student',{id:identity.id,action:'active'});
    const statusRequest=Readable.from([]);
    statusRequest.method='GET';
    statusRequest.url='/classroom/control/status';
    await route(statusRequest,{writeHead(){},end(body){identity=JSON.parse(body)}});
    await simulate();
    await assert.rejects(simulate('turn2'),/轮数/);
    await admin('pause',{paused:true});
    await assert.rejects(simulate(),/暂停/);
    await admin('pause',{paused:false});
    await simulate();
    await assert.rejects(simulate(),/Token/);
    const current=(await admin('state',null,'GET')).data.students.find(s=>s.id===identity.id);
    assert.equal(current.used,1);
    assert.equal(current.token_used,24);
    assert.equal(modelRequests,2);

    const upload = await fetch(`http://127.0.0.1:${studentPort}/upload`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${joined.token}` },
      body: JSON.stringify({ name: '我的作品', fileName: '测试作品.zip', mime: 'application/zip', data: Buffer.from('game').toString('base64') }),
    });
    assert.equal(upload.status, 200);
    const state = await admin('state', null, 'GET');
    assert.equal(state.data.submissions[0].filename, '测试作品.zip');
    await admin('submission', { id: state.data.submissions[0].id, status: 'approved' });
    const file = await fetch(`http://127.0.0.1:${adminPort}/submission/file?id=${state.data.submissions[0].id}`, { headers: { 'x-class-admin': nonce } });
    assert.equal(file.status, 200);
    assert.equal(await file.text(), 'game');
  } finally {
    child.kill();
    await new Promise(resolve => {
      if (child.exitCode !== null || child.signalCode !== null) return resolve();
      child.once('exit', resolve);
      const timeout = setTimeout(() => { child.kill('SIGKILL'); resolve(); }, 5000);
      timeout.unref();
    });
    await closeServer(model);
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
