/*
 * Copyright 2026 科学城春蕾学校 · 信息科技李老师.
 * SPDX-FileCopyrightText: 2026 科学城春蕾学校 · 信息科技李老师
 * SPDX-License-Identifier: Zlib
 */
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { randomBytes, createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { networkInterfaces } from 'node:os';
import { buildStudentExe } from './exe-packager.mjs';

const adminPort = Number(process.env.CLASS_ADMIN_PORT || 13220);
const port = Number(process.env.CLASS_PORT || 13221);
const host = process.env.CLASS_BIND || '0.0.0.0';
const data = process.env.CLASS_DATA || join(import.meta.dirname,'..','data');
const maxModelRequestBytes = 300 * 1024 * 1024;
mkdirSync(data,{recursive:true});
const db = new DatabaseSync(join(data,'classroom.sqlite'));
db.exec("PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY,model TEXT,base TEXT,cap INTEGER,paused INTEGER,code TEXT,token_enabled INTEGER NOT NULL DEFAULT 0,token_cap INTEGER NOT NULL DEFAULT 0); CREATE TABLE IF NOT EXISTS students(id INTEGER PRIMARY KEY,name TEXT UNIQUE,device TEXT,cap INTEGER,used INTEGER DEFAULT 0,token_used INTEGER NOT NULL DEFAULT 0,mode TEXT DEFAULT 'pending',seen INTEGER); CREATE TABLE IF NOT EXISTS projects(student_id INTEGER PRIMARY KEY REFERENCES students(id),name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',config TEXT NOT NULL,progress TEXT NOT NULL DEFAULT '{}',draft TEXT NOT NULL DEFAULT '',updated INTEGER NOT NULL,project_json TEXT NOT NULL DEFAULT '{}'); CREATE TABLE IF NOT EXISTS submissions(id INTEGER PRIMARY KEY AUTOINCREMENT,student_id INTEGER NOT NULL REFERENCES students(id),name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',config TEXT NOT NULL,sb3 BLOB NOT NULL,status TEXT NOT NULL DEFAULT 'pending',created INTEGER NOT NULL,filename TEXT NOT NULL DEFAULT '',mime TEXT NOT NULL DEFAULT 'application/octet-stream'); CREATE TABLE IF NOT EXISTS conversation_rounds(student_id INTEGER NOT NULL REFERENCES students(id),round_key TEXT NOT NULL,session_id TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(student_id,round_key));");
const settingColumns = new Set(db.prepare('PRAGMA table_info(settings)').all().map(column => column.name));
if (!settingColumns.has('token_enabled')) db.exec('ALTER TABLE settings ADD COLUMN token_enabled INTEGER NOT NULL DEFAULT 0');
if (!settingColumns.has('token_cap')) db.exec('ALTER TABLE settings ADD COLUMN token_cap INTEGER NOT NULL DEFAULT 0');
if (!settingColumns.has('direct')) db.exec('ALTER TABLE settings ADD COLUMN direct INTEGER NOT NULL DEFAULT 0');
db.exec(`CREATE TABLE IF NOT EXISTS direct_calls(
  id TEXT PRIMARY KEY, student_id INTEGER NOT NULL, created INTEGER NOT NULL, amount INTEGER, round_key TEXT NOT NULL DEFAULT ''
)`);
const directCallColumns = new Set(db.prepare('PRAGMA table_info(direct_calls)').all().map(column => column.name));
if (!directCallColumns.has('round_key')) db.exec("ALTER TABLE direct_calls ADD COLUMN round_key TEXT NOT NULL DEFAULT ''");
const studentColumns = new Set(db.prepare('PRAGMA table_info(students)').all().map(column => column.name));
if (!studentColumns.has('token_used')) db.exec('ALTER TABLE students ADD COLUMN token_used INTEGER NOT NULL DEFAULT 0');
const submissionColumns = new Set(db.prepare('PRAGMA table_info(submissions)').all().map(column => column.name));
if (!submissionColumns.has('filename')) db.exec("ALTER TABLE submissions ADD COLUMN filename TEXT NOT NULL DEFAULT ''");
if (!submissionColumns.has('mime')) db.exec("ALTER TABLE submissions ADD COLUMN mime TEXT NOT NULL DEFAULT 'application/octet-stream'");
const projectColumns = new Set(db.prepare('PRAGMA table_info(projects)').all().map(column => column.name));
if (!projectColumns.has('project_json')) {
  db.exec("ALTER TABLE projects ADD COLUMN project_json TEXT NOT NULL DEFAULT '{}'");
}
if (projectColumns.has('config')) {
  const legacyProjects = db.prepare("SELECT student_id,name,description,config,progress,draft,updated,project_json FROM projects WHERE project_json='{}'").all();
  const migrateProject = db.prepare('UPDATE projects SET project_json=? WHERE student_id=?');
  for (const row of legacyProjects) {
    const project = {
      name: row.name,
      description: row.description || '',
      config: JSON.parse(row.config),
      progress: JSON.parse(row.progress || '{}'),
      draft: row.draft || '',
      versions: [],
      updatedAt: row.updated,
    };
    migrateProject.run(JSON.stringify(project), row.student_id);
  }
}
const random = () => randomBytes(32).toString('hex');
const code = () => randomBytes(4).toString('hex').toUpperCase();
db.prepare('INSERT OR IGNORE INTO settings(id,model,base,cap,paused,code,token_enabled,token_cap) VALUES(1,?,?,?,?,?,?,?)').run('deepseek-flash','https://api.deepseek.com/anthropic',20,0,code(),0,0);
db.prepare("UPDATE settings SET base='https://api.deepseek.com/anthropic' WHERE id=1 AND base='https://api.deepseek.com'").run();
db.prepare("UPDATE settings SET model='deepseek-flash' WHERE id=1 AND model='deepseek-v4-flash'").run();
const settings = () => db.prepare('SELECT * FROM settings WHERE id=1').get();
const byId = id => db.prepare('SELECT * FROM students WHERE id=?').get(id);
const sessions = new Map();
let key = process.env.CLASS_API_KEY || '';
const adminNonce = random();
const page = readFileSync(new URL('./admin.html',import.meta.url),'utf8');
const fail = (status,message) => {throw Object.assign(new Error(message),{status})};
function send(res,status,value){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(value));
}
async function read(req,limit){
  if(!req.headers['content-type']?.startsWith('application/json'))fail(415,'需要 JSON');
  const chunks=[];
  let size=0;
  for await (const chunk of req){
    size+=chunk.length;
    if(size>limit)fail(413,'请求过大');
    chunks.push(chunk);
  }
  let obj;
  try{obj=JSON.parse(Buffer.concat(chunks))}catch{fail(400,'格式错误')}
  if(!obj||typeof obj!=='object'||Array.isArray(obj))fail(400,'需要对象');
  return obj;
}
function quota(n){
  if(!Number.isInteger(n)||n<0||n>10000)fail(400,'次数需为 0 至 10000 的整数');
  return n;
}
function tokenQuota(n){
  if(!Number.isInteger(n)||n<0||n>1000000000)fail(400,'Token 总量需为 0 至 1000000000 的整数');
  return n;
}
function configValue(value){
  if(!value||typeof value!=='object'||Array.isArray(value))fail(400,'游戏配置格式无效');
  const keys=['sceneColor','islandColor','crystalColor','crystalCount','playerSpeed'];
  if(Object.keys(value).some(key=>!keys.includes(key)))fail(400,'游戏配置包含不支持的字段');
  const config={sceneColor:'#f5f4ee',islandColor:'#a8ba98',crystalColor:'#ba8a3d',crystalCount:5,playerSpeed:3.2,...value};
  if(['sceneColor','islandColor','crystalColor'].some(key=>typeof config[key]!=='string'||!/^#[0-9a-f]{6}$/i.test(config[key])))fail(400,'颜色请使用 #RRGGBB');
  if(!Number.isInteger(config.crystalCount)||config.crystalCount<1||config.crystalCount>10)fail(400,'晶体数量需为 1 到 10');
  if(typeof config.playerSpeed!=='number'||config.playerSpeed<.5||config.playerSpeed>8)fail(400,'移动速度需为 0.5 到 8');
  return config;
}
async function readRaw(req,limit){
  const chunks=[];
  let size=0;
  for await(const chunk of req){
    size+=chunk.length;
    if(size>limit)fail(413,'请求过大');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
function tokenValue(req){
  const value=req.headers['x-deepseek-harness-classroom-token'];
  return Array.isArray(value)?value[0]:String(value||'');
}
function studentForToken(token){
  const session=sessions.get(token);
  if(!session||session.until<Date.now())fail(401,'课堂登录已失效，请重新登录');
  const student=byId(session.id);
  if(!student)fail(401,'学生账号不存在，请重新登录');
  db.prepare('UPDATE students SET seen=? WHERE id=?').run(Date.now(),student.id);
  return student;
}
function roundKey(req, payload){
  const session=String(req.headers['x-deepseek-harness-session-id']||'').trim();
  const userMessages=Array.isArray(payload.messages)?payload.messages.filter(message=>message?.role==='user'):[];
  const message=userMessages[userMessages.length-1];
  const content=typeof message?.content==='string'?message.content:JSON.stringify(message?.content||'');
  return session+'|'+userMessages.length+'|'+createHash('sha256').update(content).digest('hex');
}
function admit(student, roundKeyValue, sessionId, direct){
  const current=settings();
  if(current.paused)fail(403,'教师已暂停本节课的 AI 请求');
  if(Boolean(current.direct)!==direct)fail(403,'教师已切换连接方式，请重启学生端');
  if(!direct&&!key)fail(503,'教师尚未配置模型 API Key');
  if(student.mode!=='active')fail(403,student.mode==='pending'?'等待教师批准':'教师已暂停请求');
  const limit=student.cap??current.cap;
  if(current.token_enabled&&current.token_cap>0&&student.token_used>=current.token_cap)fail(403,'本节课 Token 总量已用完');
  const already=db.prepare('SELECT 1 FROM conversation_rounds WHERE student_id=? AND round_key=?').get(student.id,roundKeyValue);
  if(!already){
    if(student.used>=limit)fail(403,'本节课对话轮数已用完');
    const update=db.prepare('UPDATE students SET used=used+1,seen=? WHERE id=? AND used=? AND mode=\'active\'').run(Date.now(),student.id,student.used);
    if(Number(update.changes)!==1)fail(409,'额度状态已更新，请重新发送');
    db.prepare('INSERT OR IGNORE INTO conversation_rounds(student_id,round_key,session_id,created) VALUES(?,?,?,?)').run(student.id,roundKeyValue,sessionId,Date.now());
  }

  return student;
}
function upstreamUrl(pathname){
  const base=new URL(settings().base);
  const suffix=pathname.slice('/classroom'.length);
  if(base.pathname.endsWith('/v1')) base.pathname=base.pathname.replace(/\/+$/,'')+suffix.replace(/^\/v1/,'');
  else base.pathname=base.pathname.replace(/\/+$/,'')+suffix;
  return base;
}
async function pipeUpstream(response,res,onUsage=()=>{}){
  const headers={'cache-control':'no-store'};
  for(const name of ['content-type','request-id','x-request-id','retry-after']){
    const value=response.headers.get(name);
    if(value)headers[name]=value;
  }
  res.writeHead(response.status,headers);
  if(!response.body){
    const text=await response.text();
    try{
      const value=JSON.parse(text);
      const usage=value.usage||value.message?.usage;
      if(usage)onUsage((Number(usage.input_tokens)||0)+(Number(usage.output_tokens)||0));
    }catch{}
    return res.end(text);
  }
  const reader=response.body.getReader();
  const decoder=new TextDecoder();
  let pending='';
  let inputTokens=0;
  let outputTokens=0;
  const consume=(text)=>{
    pending+=text;
    const lines=pending.split(/\r?\n/);
    pending=lines.pop()||'';
    for(const line of lines){
      if(!line.startsWith('data:'))continue;
      try{
        const value=JSON.parse(line.slice(5).trim());
        const usage=value.usage||value.message?.usage;
        if(usage){
          inputTokens=Math.max(inputTokens,Number(usage.input_tokens)||0);
          outputTokens=Math.max(outputTokens,Number(usage.output_tokens)||0);
        }
      }catch{}
    }
  };
  try{
    while(true){
      const next=await reader.read();
      if(next.done)break;
      const chunk=Buffer.from(next.value);
      res.write(chunk);
      consume(decoder.decode(chunk,{stream:true}));
    }
    consume(decoder.decode());
  }finally{reader.releaseLock()}
  const headerUsage=Number(response.headers.get('x-deepseek-usage')||response.headers.get('x-token-usage'));
  const total=Number.isSafeInteger(headerUsage)&&headerUsage>0?headerUsage:inputTokens+outputTokens;
  if(total>0)onUsage(total);
  res.end();
}
async function proxyStudentApi(req,res,url){
  const suffix=url.pathname.slice('/classroom'.length);
  if(req.method==='GET'&&suffix==='/v1/models'){
    return send(res,200,{data:[{id:settings().model,object:'model',owned_by:'classroom'}],object:'list'});
  }
  if(req.method!=='POST'||suffix!=='/v1/messages')fail(404,'课堂只提供消息接口');
  const payload=await read(req,maxModelRequestBytes);
  if(!Array.isArray(payload.messages)||!payload.messages.length)fail(400,'消息为空');
  const student=studentForToken(tokenValue(req));
  admit(student,roundKey(req,payload),String(req.headers['x-deepseek-harness-session-id']||''),false);
  payload.model=settings().model;
  if(payload.max_tokens!==undefined){
    if(!Number.isSafeInteger(payload.max_tokens)||payload.max_tokens<1)fail(400,'max_tokens 必须是正整数');
  }
  const body=JSON.stringify(payload);
  const headers={
    'accept':req.headers.accept||'application/json',
    'content-type':req.headers['content-type']||'application/json',
    'x-api-key':key,
    'anthropic-version':req.headers['anthropic-version']||'2023-06-01',
  };
  for(const name of ['anthropic-beta','x-deepseek-harness-session-id','x-deepseek-harness-user-id','x-deepseek-harness-compact','x-deepseek-harness-session-type','x-deepseek-harness-subagent-parent-session-id']){
    const value=req.headers[name];
    if(value)headers[name]=Array.isArray(value)?value[0]:value;
  }

  let upstream;
  try{upstream=await fetch(upstreamUrl(url.pathname),{method:req.method,headers,body,redirect:'error',signal:AbortSignal.timeout(300000)})}catch(error){fail(502,'连接模型 API 失败：'+error.message)}
  return pipeUpstream(upstream,res,(amount)=>{
    db.prepare('UPDATE students SET token_used=token_used+?,seen=? WHERE id=?').run(amount,Date.now(),student.id);
  });
}
function revoke(id){
  for(const [token,v] of sessions)if(!id||v.id===id)sessions.delete(token)
}
function adminState(){
  const c=settings();
  const addresses=host==='0.0.0.0'?Object.values(networkInterfaces()).flat().filter(n=>n.family==='IPv4'&&!n.internal).map(n=>n.address):[host];
  return {...c,addresses:addresses.map(a=>a+':'+port),ready:!!key,
    harness:!!key,
    students:db.prepare("SELECT id,name,cap,used,token_used,mode,seen FROM students ORDER BY mode='pending' DESC,id").all(),
    submissions:db.prepare("SELECT q.id,q.student_id,q.name,q.description,q.config,q.status,q.created,q.filename,q.mime,s.name AS student_name FROM submissions q JOIN students s ON s.id=q.student_id ORDER BY q.created DESC LIMIT 100").all().map(row=>({...row,config:JSON.parse(row.config)}))};
}
async function admin(req,res){
  if(req.headers.host!=='127.0.0.1:'+adminPort&&req.headers.host!=='localhost:'+adminPort)fail(403,'仅教师机访问');
  if(req.method==='GET'&&req.url==='/'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; script-src 'nonce-"+adminNonce+"'; style-src 'unsafe-inline'; frame-ancestors 'none'"});
    return res.end(page.replaceAll('ADMIN_NONCE',adminNonce));
  }
  if(req.method==='GET'&&req.url==='/student-config'){
    if(req.headers['x-class-admin']!==adminNonce)fail(403,'刷新教师页后重试');
    const current=settings();
    if(current.direct&&!key)fail(409,'直连模式需先在教师端配置 API Key');
    return send(res,200,{direct:Boolean(current.direct),base:current.base,model:current.model,teacherUrl:'http://127.0.0.1:'+port,apiKey:current.direct?key:''});
  }
  if(req.headers['x-class-admin']!==adminNonce)fail(403,'刷新教师页后重试');
  if(req.method==='GET'&&req.url==='/state')return send(res,200,adminState());
  if(req.method==='GET'&&(req.url.startsWith('/submission/file?id=')||req.url.startsWith('/submission/sb3?id='))){
    const id=Number(new URL(req.url,'http://localhost').searchParams.get('id'));
    const submission=db.prepare('SELECT id,name,filename,mime,sb3,status FROM submissions WHERE id=?').get(id);
    if(!submission)fail(404,'提交作品不存在');

    const filename=String(submission.filename||submission.name||'classroom-work').replace(/[\\/:*?"<>|]/g,'_');
    res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition': "attachment; filename=work; filename*=UTF-8''"+encodeURIComponent(filename.toWellFormed()),'Cache-Control':'no-store'});
    return res.end(submission.sb3);
  }
  if(req.method!=='POST')fail(404,'未知操作');
  const x=await read(req,req.url==='/export'?4096:8192);
  if(req.url==='/config'){
    let base;
    try{base=new URL(x.base)}catch{fail(400,'填写 API 根地址')}
    if((base.protocol!=='https:'&&!(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)))||base.username||base.password||base.search||base.hash)fail(400,'请使用 HTTPS 或本机 HTTP 地址');
    const model=String(x.model||'').trim();
    if(!model||model.length>150||/\s/.test(model))fail(400,'请填写模型 ID');
    let endpoint=base.href.replace(/\/+$/,'').replace(/\/chat\/completions$/,'');
    if(endpoint==='https://api.deepseek.com')endpoint+='/anthropic';
    const nextKey=String(x.key||'').trim();
    if(nextKey&&!/^[\x21-\x7e]+$/.test(nextKey))fail(400,'密钥格式无效');
    const old=settings();
    if(!/^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,149}$/.test(model))fail(400,'模型 ID 格式无效');
    const tokenEnabled=Boolean(x.tokenEnabled);
    const tokenCap=tokenQuota(Number(x.tokenCap||0));
    if(tokenEnabled&&tokenCap===0)fail(400,'启用 Token 限制时请填写大于 0 的上限');
    db.prepare('UPDATE settings SET base=?,model=?,cap=?,token_enabled=?,token_cap=?,direct=? WHERE id=1').run(endpoint,model,quota(x.cap),tokenEnabled?1:0,tokenCap,x.direct?1:0);
    key=x.clear?'':nextKey||(old.base===endpoint?key:'');
  }else if(req.url==='/students'){
    if(!Array.isArray(x.students)||x.students.length>1500)fail(400,'学生名单无效');
    const add=db.prepare("INSERT INTO students(name,device,cap,used,mode,seen) VALUES(?,NULL,?,0,'pending',0) ON CONFLICT(name) DO UPDATE SET cap=excluded.cap");
    const used=new Set();
    for(const item of x.students){
      const name=String(item?.name||'').normalize('NFKC').trim().replace(/\s+/g,' ');
      if(!/^[\p{L}][\p{L}\p{M}\p{N} ·._-]{0,23}$/u.test(name))fail(400,'名单包含无效姓名，重名请添加学号后缀');
      if(used.has(name))fail(400,'名单中有重复姓名，重名请加学号后缀');
      used.add(name);
      add.run(name,item.limit==null||item.limit===''?null:quota(Number(item.limit)));
    }
  }else if(req.url==='/pause'){
    db.prepare('UPDATE settings SET paused=? WHERE id=1').run(x.paused?1:0);
  }else if(req.url==='/reset'){
    db.exec('UPDATE students SET used=0,token_used=0; DELETE FROM conversation_rounds; DELETE FROM direct_calls');
  }else if(req.url==='/new'){
    db.prepare('UPDATE settings SET code=? WHERE id=1').run(code());
    db.exec("UPDATE students SET used=0,token_used=0,mode='pending',device=NULL,seen=0; DELETE FROM conversation_rounds; DELETE FROM direct_calls");
    revoke();
  }else if(req.url==='/student'){
    const student=byId(Number(x.id));
    if(!student)fail(404,'姓名无效');
    if(x.action==='release'){
      db.prepare("UPDATE students SET device=NULL,mode='pending',seen=0 WHERE id=?").run(student.id);
      revoke(student.id);
    }else if(x.action==='reset'){
      db.prepare('UPDATE students SET used=0,token_used=0 WHERE id=?').run(student.id);
      db.prepare('DELETE FROM direct_calls WHERE student_id=?').run(student.id);
      db.prepare('DELETE FROM conversation_rounds WHERE student_id=?').run(student.id);
    }else if(x.action==='limit'){
      db.prepare('UPDATE students SET cap=? WHERE id=?').run(x.cap===null?null:quota(x.cap),student.id);
    }else if(['active','paused'].includes(x.action)&&student.device){
      db.prepare('UPDATE students SET mode=? WHERE id=?').run(x.action,student.id);
    }else fail(400,'学生需先登录');
  }else if(req.url==='/submission'){
    const row=db.prepare('SELECT id FROM submissions WHERE id=?').get(Number(x.id));
    if(!row)fail(404,'提交作品不存在');
    if(!['approved','rejected'].includes(x.status))fail(400,'审核状态无效');
    db.prepare('UPDATE submissions SET status=? WHERE id=?').run(x.status,row.id);
  }else if(req.url==='/export'){
    const row=db.prepare('SELECT q.*,s.name AS student_name FROM submissions q JOIN students s ON s.id=q.student_id WHERE q.id=?').get(Number(x.id));
    if(!row)fail(404,'提交作品不存在');
    if(row.status!=='approved')fail(403,'请先审核通过作品');
    const bytes=await buildStudentExe({submission:row,config:JSON.parse(row.config),sb3:row.sb3,root:resolve(import.meta.dirname,'../..'),data});
    res.writeHead(200,{'Content-Type':'application/vnd.microsoft.portable-executable','Content-Disposition':'attachment; filename="classroom-game-'+row.id+'.exe"','Content-Length':bytes.length,'Cache-Control':'no-store'});
    return res.end(bytes);
  }else fail(404,'未知操作');
  send(res,200,adminState());
}
function status(s){
  const c=settings(),limit=s.cap??c.cap;
  return {id:s.id,name:s.name,mode:s.mode,paused:!!c.paused,direct:!!c.direct,ready:!!c.direct||!!key,model:c.model,used:s.used,limit,remaining:Math.max(0,limit-s.used),tokenEnabled:!!c.token_enabled,tokenUsed:s.token_used||0,tokenCap:c.token_cap||0};
}
function login(body,res){
  if(String(body.code).trim().toUpperCase()!==settings().code)fail(403,'课堂码错误');
  const name=String(body.name||'').normalize('NFKC').trim().replace(/\s+/g,' ');
  if(!/^[\p{L}][\p{L}\p{M}\p{N} ·._-]{0,23}$/u.test(name)||!/^[a-f0-9]{64}$/.test(body.device))fail(400,'请填写真实姓名，可加学号后缀');
  const device=createHash('sha256').update(body.device).digest('hex');
  let s=db.prepare('SELECT * FROM students WHERE name=?').get(name);
  if(s?.device&&s.device!==device)fail(409,'该姓名已绑定其他电脑。请老师解绑，重名请加学号。');
  if(!s&&db.prepare('SELECT COUNT(*) AS n FROM students').get().n>=1500)fail(403,'名单已满');
  db.prepare('INSERT INTO students(name,device,seen) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET device=excluded.device,seen=excluded.seen').run(name,device,Date.now());
  s=db.prepare('SELECT * FROM students WHERE name=?').get(name);
  revoke(s.id);
  const token=random();
  sessions.set(token,{id:s.id,until:Date.now()+12*3600000});
  send(res,200,{token,...status(s)});
}
function studentSession(req){
  const token=req.headers.authorization?.slice(7),session=sessions.get(token);
  if(!session||session.until<Date.now())fail(401,'请重新登录课堂');
  const student=byId(session.id);
  if(!student)fail(401,'学生账号不存在，请重新登录');
  db.prepare('UPDATE students SET seen=? WHERE id=?').run(Date.now(),student.id);
  return student;
}
function requestBodySize(pathname){
  return pathname==='/upload'?Number.MAX_SAFE_INTEGER:4096;
}
function validateOrigin(req){
  if(!req.headers.origin)return;
  let origin;
  try{origin=new URL(req.headers.origin)}catch{fail(403,'来源地址无效')}
  if(origin.host!==req.headers.host)fail(403,'课堂请求需来自教师机页面');
}
async function gateway(req,res){
  let url;
  try{url=new URL(req.url,'http://127.0.0.1')}catch{fail(400,'地址无效')}
  if(req.method==='GET'&&url.pathname==='/'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
    return res.end('<!doctype html><meta charset="utf-8"><title>课堂教师服务</title><body style="font:16px system-ui;padding:32px"><h1>课堂教师服务正在运行</h1><p>教师请打开 13220 控制台，学生请在本机启动 Harness 学生端。</p></body>');
  }
  if(req.method==='GET'&&url.pathname==='/connection'){
    const c=settings();
    return send(res,200,{direct:Boolean(c.direct),base:c.base,model:c.model});
  }
  if(url.pathname.startsWith('/classroom/v1/'))return proxyStudentApi(req,res,url);
  validateOrigin(req);
  if(req.method!=='POST'||!['/join','/leave','/status','/upload','/permit','/usage'].includes(url.pathname))fail(404,'接口不存在');
  const body=await read(req,requestBodySize(url.pathname));
  if(url.pathname==='/join')return login(body,res);
  const token=req.headers.authorization?.slice(7);
  const student=studentSession(req);
  if(url.pathname==='/permit'){
    const {round,model}=body;
    if(!/^[a-f0-9]{64}$/.test(round))fail(400,'缺少对话轮次');
    if(model!==settings().model)fail(403,'请切换到教师指定的模型 '+settings().model);
    if(student.mode!=='active'||settings().paused)fail(403,student.mode!=='active'?'请等待教师批准或恢复':'教师已暂停请求');
    const pending=db.prepare('SELECT created FROM direct_calls WHERE student_id=? AND amount IS NULL ORDER BY created DESC LIMIT 1').get(student.id);
    if(pending && Date.now()-pending.created<600000)fail(409,'请等待上次模型调用结算');
    const id=random();
    db.exec('BEGIN IMMEDIATE');
    try{
      admit(student,'direct:'+round,'direct',true);
      db.prepare('INSERT INTO direct_calls(id,student_id,created,round_key) VALUES(?,?,?,?)').run(id,student.id,Date.now(),'direct:'+round);
      db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error}
    return send(res,200,{id});
  }
  if(url.pathname==='/usage'){
    const {id,amount}=body;
    if(!Number.isSafeInteger(amount)||amount<0||amount>1e9)fail(400,'用量无效');
    db.exec('BEGIN IMMEDIATE');
    try{
      const result=db.prepare('UPDATE direct_calls SET amount=? WHERE id=? AND student_id=? AND amount IS NULL').run(amount,id,student.id);
      if(result.changes)db.prepare('UPDATE students SET token_used=token_used+? WHERE id=?').run(amount,student.id);
      db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error}
    return send(res,200,{ok:true});
  }
  if(url.pathname==='/leave'){sessions.delete(token);return send(res,200,{ok:true})}
  if(url.pathname==='/status')return send(res,200,status(student));
  if(student.mode!=='active')fail(403,student.mode==='pending'?'等待教师批准':'教师已暂停');
  const data=String(body.data||'');
  if(!/^[A-Za-z0-9+/]+={0,2}$/.test(data)||data.length<4)fail(400,'作品文件格式无效');
  const bytes=Buffer.from(data,'base64');
  if(bytes.length<1)fail(400,'作品文件为空');
  const filename=String(body.fileName||'classroom-work').normalize('NFKC').trim().replace(/[\\/:*?"<>|]/g,'_').slice(0,120)||'classroom-work';
  const name=String(body.name||filename.replace(/\.[^.]*$/,'')).normalize('NFKC').trim().slice(0,48)||'课堂作品';
  const description=String(body.description||'').trim().slice(0,500);
  const mimeType=String(body.mime||'application/octet-stream').slice(0,120);
  const result=db.prepare('INSERT INTO submissions(student_id,name,description,config,sb3,status,created,filename,mime) VALUES(?,?,?,?,?,?,?,?,?)').run(student.id,name,description,'{}',bytes,'pending',Date.now(),filename,mimeType);
  return send(res,200,{ok:true,id:Number(result.lastInsertRowid),message:'作品已交给老师审核。'});
}
function listen(handler,port,bind){
  const server=http.createServer((req,res)=>handler(req,res).catch(e=>{
    if(res.headersSent||res.destroyed)return res.destroy();
    send(res,e.status||500,{error:{message:e.status?e.message:'课堂服务请求失败，请检查网络或配置'}})
  }));
  server.listen(port,bind,()=>console.log('http://'+bind+':'+port));
  return server;
}
listen(admin,adminPort,'127.0.0.1');
listen(gateway,port,host);
