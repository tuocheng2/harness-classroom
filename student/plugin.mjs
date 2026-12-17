/*
 * Copyright 2026 科学城春蕾学校 · 信息科技李老师.
 * SPDX-FileCopyrightText: 2026 科学城春蕾学校 · 信息科技李老师
 * SPDX-License-Identifier: Zlib
 */
import { createHash } from 'node:crypto';
import Schema from '@deepseek-ai/schemastery';

export const name = 'dsh-classroom-control';
export const inject = ['webServer', 'deepseekLlmApiExtensions'];

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const MAX_JSON_BYTES = Number.MAX_SAFE_INTEGER;

function normalizeTeacherUrl(value) {
  const url = new URL(String(value || 'http://127.0.0.1:13221'));
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('教师服务地址必须是 HTTP(S) 地址。');
  }
  return url.href.replace(/\/+$/, '');
}

async function readBody(request, limit = MAX_JSON_BYTES) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new Error('上传内容过大。');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function sendJson(response, status, value) {
  response.writeHead(status, JSON_HEADERS);
  response.end(JSON.stringify(value));
}

function requestJson(request, limit = MAX_JSON_BYTES) {
  return readBody(request, limit).then(bytes => {
    try {
      const value = JSON.parse(bytes.toString('utf8'));
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('请求格式无效。');
      return value;
    } catch (error) {
      throw new Error(error.message === '请求格式无效。' ? error.message : '请求格式无效。');
    }
  });
}

function pageScript(config) {
  return `(() => {
  const panel = document.createElement('section');
  panel.id = 'dsh-classroom-control';
  panel.innerHTML = '<style>' +
    '#dsh-classroom-control{position:fixed;top:52px;right:12px;z-index:99999;width:max-content;max-width:min(302px,90vw);padding:8px 12px;border:1px solid #d9ded8;border-radius:12px;background:#fff;color:#273029;box-shadow:0 8px 28px #3043311f;font:13px/1.45 system-ui,"Microsoft YaHei",sans-serif}' +
    '#dsh-classroom-control h3{margin:0 0 3px;font-size:14px}#dsh-classroom-control p{margin:6px 0;color:#6b746c;font-size:12px}' +
    '#dsh-classroom-control .dsh-row{display:flex;gap:7px;align-items:center;margin-top:9px}#dsh-classroom-control input{min-width:0;flex:1;padding:7px 8px;border:1px solid #d5dbd4;border-radius:7px;background:#fbfcfa;color:#273029}' +
    '#dsh-classroom-control button{padding:7px 9px;border:1px solid #cdd6cd;border-radius:7px;background:#fff;color:#334238;cursor:pointer;font:inherit}' +
    '#dsh-classroom-control button.primary{background:#557054;border-color:#557054;color:#fff}#dsh-classroom-control button:disabled{opacity:.5;cursor:default}' +
    '#dsh-classroom-control .dsh-hidden{display:none!important}#dsh-classroom-control .dsh-status{color:#557054;font-size:12px}' +
    '#dsh-classroom-control progress{width:150px;height:5px;vertical-align:middle}' +
    '#dsh-classroom-control .dsh-author{display:block;margin-top:7px;color:#879087;font-size:10px}' +
    '</style>' +
    '<details><summary style="cursor:pointer">加入课堂</summary><p id="dsh-classroom-message">请输入老师发放的课堂码和姓名。</p>' +
    '<div id="dsh-classroom-login"><div class="dsh-row"><input id="dsh-classroom-code" placeholder="课堂码" maxlength="16" autocomplete="off"><input id="dsh-classroom-name" placeholder="姓名" maxlength="24" autocomplete="name"></div><div class="dsh-row"><button class="primary" id="dsh-classroom-login-button">登录课堂</button></div></div>' +
    '<div id="dsh-classroom-active" class="dsh-hidden"><div class="dsh-status" id="dsh-classroom-identity"></div><div class="dsh-row"><input id="dsh-classroom-file" type="file"><button class="primary" id="dsh-classroom-upload">上交作品</button></div><div class="dsh-row"><button id="dsh-classroom-logout">退出课堂</button></div></div></details><small class="dsh-author">作者：科学城春蕾学校 · 信息科技李老师</small>';
  document.body.append(panel);
  const $ = id => panel.querySelector(id);
  const toBase64 = bytes => { let binary = ''; for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000)); return btoa(binary); };
  const message = text => { $('#dsh-classroom-message').textContent = text; };
  const device = () => { let value = localStorage.getItem('dsh-classroom-device'); if (!/^[a-f0-9]{64}$/.test(value)) { value = Array.from(crypto.getRandomValues(new Uint8Array(32)), b=>b.toString(16).padStart(2,'0')).join(''); localStorage.setItem('dsh-classroom-device', value); } return value; };
  const api = async (path, options = {}) => { const response = await fetch('/classroom/control/' + path, { ...options, headers: { 'content-type': 'application/json', ...(options.headers || {}) } }); const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.error || '课堂服务请求失败。'); return data; };
  const render = state => { const active = Boolean(state && state.authenticated);
    $('summary').textContent = active ? state.name + ' · ' + (state.mode==='pending'?'待批准':state.paused||state.mode==='paused'?'已暂停':'剩余 '+state.remaining+' 轮') : '加入课堂'; $('#dsh-classroom-login').classList.toggle('dsh-hidden', active); $('#dsh-classroom-active').classList.toggle('dsh-hidden', !active); if (active) { const tokenText=state.tokenEnabled?' · Token '+state.tokenUsed+' / '+state.tokenCap:''; $('#dsh-classroom-identity').textContent = state.name + ' · 剩余对话轮数 ' + state.remaining + ' / ' + state.limit + tokenText; message(state.mode !== 'active' ? '请等待教师批准或恢复。' : state.paused ? '教师已暂停请求' : !state.ready ? '等待教师配置 API' : state.direct!==${config.direct}?'连接方式已变更，请重启学生端':state.model+(state.direct?' · 官方直连':' · 教师转发')); $('#dsh-classroom-upload').disabled = state.mode !== 'active'; } else if (state?.message) message(state.message); };
  const refresh = async () => { try { if(!$('#dsh-classroom-login').classList.contains('dsh-hidden') && refresh.done) return; refresh.done=true; render(await api('status', { method:'GET' })); } catch (error) { message(error.message); } };
  $('#dsh-classroom-login-button').onclick = async () => { const code = $('#dsh-classroom-code').value.trim(); const name = $('#dsh-classroom-name').value.trim(); if (!code || !name) return message('请填写课堂码和姓名。'); try { render(await api('login', { method:'POST', body:JSON.stringify({ code, name, device:device() }) })); } catch (error) { message(error.message); } };
  $('#dsh-classroom-logout').onclick = async () => { try { render(await api('logout', { method:'POST', body:'{}' })); } catch (error) { message(error.message); } };
  $('#dsh-classroom-upload').onclick = async () => { const file = $('#dsh-classroom-file').files[0]; if (!file) return message('请先选择作品文件。'); const bytes = new Uint8Array(await file.arrayBuffer()); try { const result = await api('upload', { method:'POST', body:JSON.stringify({ fileName:file.name, mime:file.type || 'application/octet-stream', data:toBase64(bytes), name:file.name.replace(/\\.[^.]*$/, '').slice(0,48) }) }); message(result.message || '作品已上交老师审核。'); } catch (error) { message(error.message); } };
  refresh();
  setInterval(refresh, 5000);
})();`;
}

export function apply(ctx, config) {
  const teacherUrl = normalizeTeacherUrl(config.teacherUrl);
  let token = '';
  let identity = null;

  if (config.direct) {
    ctx.on('llm/stream', async function* (options, next) {
      if (!token) throw new Error('请先在右上角加入课堂');
      if (options.provider !== 'deepseek-official') throw new Error('请选择 DeepSeek API');
      if (!identity || identity.mode !== 'active' || identity.paused) throw new Error('课堂当前未开放模型请求');
      if (options.model !== identity.model) throw new Error('请切换到教师指定的模型 '+identity.model);
      const prompt = options.messages.findLast(m => m.role === 'user' && m.source?.kind === 'user')
        ?? options.messages.findLast(m => m.role === 'user');
      if (!prompt) throw new Error('缺少课堂消息');
      const round = createHash('sha256').update(JSON.stringify([
        options.sessionId, prompt.id ?? prompt.content
      ])).digest('hex');
      const session = token;
      const post = (path, body) => teacherRequest(path, {
        method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body)
      }, session);
      const {id} = await post('/permit', {round, model:options.model});
      let amount = 0;
      try {
        for await (const chunk of next()) {
          if (chunk.type === 'usage') {
            const u = chunk.usage;
            amount = u.totalTokens ?? (u.inputTokens + u.outputTokens +
              (u.cacheReadTokens ?? 0) + (u.cacheWriteTokens ?? 0));
          }
          yield chunk;
        }
      } finally {
        await post('/usage', {id,amount}).catch(() => post('/usage', {id,amount}));
      }
    });
  } else ctx.deepseekLlmApiExtensions.registerHeader('x-deepseek-harness-classroom-token', { value: () => token || undefined });

  async function teacherRequest(path, options = {}, session = token) {
    const headers = { ...(options.headers || {}) };
    if (session) headers.authorization = `Bearer ${session}`;
    const response = await fetch(teacherUrl + path, { ...options, headers, redirect:'error', signal:AbortSignal.timeout(20000) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error?.message || data.error || '教师服务请求失败。');
    return data;
  }

  async function route(req, res) {
    const url = new URL(req.url || '/', 'http://student-harness.local');
    try {
      if (url.pathname === '/classroom/control/status' && req.method === 'GET') {
        if (!token) return sendJson(res, 200, { authenticated: false, message: '请输入老师发放的课堂码和姓名。' });
        try {
          identity = await teacherRequest('/status', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
          return sendJson(res, 200, { authenticated: true, ...identity });
        } catch (error) {
          token = '';
          identity = null;
          return sendJson(res, 200, { authenticated: false, message: error.message });
        }
      }
      if (url.pathname === '/classroom/control/login' && req.method === 'POST') {
        const body = await requestJson(req, 4096);
        const result = await teacherRequest('/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        token = result.token;
        delete result.token;
        identity = result;
        return sendJson(res, 200, { authenticated: true, ...result });
      }
      if (url.pathname === '/classroom/control/logout' && req.method === 'POST') {
        if (token) await teacherRequest('/leave', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).catch(() => {});
        token = '';
        identity = null;
        return sendJson(res, 200, { authenticated: false, message: '已退出课堂。' });
      }
      if (url.pathname === '/classroom/control/upload' && req.method === 'POST') {
        if (!token) throw new Error('请先登录课堂。');
        const body = await requestJson(req);
        const result = await teacherRequest('/upload', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        return sendJson(res, 200, result);
      }
      res.writeHead(404, JSON_HEADERS).end(JSON.stringify({ error: '课堂插件接口不存在。' }));
    } catch (error) {
      sendJson(res, 400, { error: error.message || '课堂插件请求失败。' });
    }
  }

  ctx.effect(() => ctx.webServer.register({ kind: 'prefix', path: '/classroom/control', auth: 'required', handler: route }));
  ctx.on('webserver/index-inject', table => {
    table.push({kind:'html',placement:'head',html:'<meta name="author" content="科学城春蕾学校 · 信息科技李老师"><meta name="copyright" content="Harness Classroom © 2026 科学城春蕾学校 · 信息科技李老师"><meta name="dcterms.rightsHolder" content="科学城春蕾学校 · 信息科技李老师"><meta name="harness-classroom-provenance" content="Harness Classroom | 科学城春蕾学校 · 信息科技李老师 | Zlib">'});
    table.push({ kind: 'style', text: '#dsh-classroom-control{font-family:system-ui,"Microsoft YaHei",sans-serif}' });
    table.push({ kind: 'script', placement: 'body', text: pageScript(config) });
  });
}

export const Config = Schema.object({
  direct: Schema.boolean().default(false),
  teacherUrl: Schema.string().default('http://127.0.0.1:13221'),
});
