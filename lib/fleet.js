'use strict';
const crypto=require('node:crypto');const fs=require('node:fs');const path=require('node:path');const http=require('node:http');const https=require('node:https');
const {execFile}=require('node:child_process');
function sha256(s){return crypto.createHash('sha256').update(s).digest('hex');}
function canonical(v){
 if(v===null||typeof v!=='object')return JSON.stringify(v===undefined?null:v);
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
}
function merkleRoot(leaves){
 if(!leaves||!leaves.length)return sha256('');
 let level=leaves.slice();
 while(level.length>1){const next=[];for(let i=0;i<level.length;i+=2){const a=level[i];const b=i+1<level.length?level[i+1]:a;next.push(sha256(a+b));}level=next;}
 return level[0];
}
function summarizeAudit(a){
 const aud=(a&&a.audit)||a||{};
 return{hostname:aud.hostname||null,platform:aud.platform||null,verdict:aud.verdict||'unknown',foreignSyncDetected:!!aud.foreignSyncDetected,indianSyncDetected:!!aud.indianSyncDetected,offsetMs:aud.offsetMs!=null?aud.offsetMs:null,peers:(aud.peers||[]).map(p=>({host:p.host||p.peer||'',classification:p.classification||'unknown'})),failoverVerdict:(aud.failover&&aud.failover.verdict)||(aud.rrslFailover&&aud.rrslFailover.verdict)||null,navicPtpDetected:!!aud.navicPtpDetected};
}
function leafHashFor(summary){return sha256(canonical(summary));}
function buildFleetSummary(results,{now=new Date(),formatIST}={}){
 const summaries=results.map(r=>({target:r.target,summary:r.summary,leafHash:r.leafHash,error:r.error||null}));
 const leaves=summaries.filter(s=>s.leafHash).map(s=>s.leafHash);
 const masterHash=merkleRoot(leaves);
 const ist=formatIST?formatIST(now):null;
 const total=results.length;
 const foreign=results.filter(r=>r.summary&&r.summary.foreignSyncDetected).length;
 const indian=results.filter(r=>r.summary&&r.summary.indianSyncDetected).length;
 const errors=results.filter(r=>r.error).length;
 const verdict=errors===total&&total>0?'error':foreign>0?'foreign-sync-detected':total>0?'ok':'unknown';
 return{standard:'G.S.R. 761(E) Fleet Legal Metrology Dossier',generatedAtUtc:now.toISOString(),generatedAtIST:ist?ist.dateTime:null,total,foreignSyncCount:foreign,indianSyncCount:indian,errorCount:errors,verdict,masterSha256:masterHash,merkleRoot:masterHash,targets:summaries,author:'Xavier Moorkattil',project:'Project SOVEREIGN-CHRONOS',reference:'https://sovereign-chronos.vercel.app/about'};
}
function normalizeTargets(input,baseDir){
 let list=[];
 if(Array.isArray(input))list=input;
 else if(input&&Array.isArray(input.targets))list=input.targets;
 else if(input&&typeof input==='object')list=[input];
 else if(typeof input==='string')list=[input];
 return list.map((t,i)=>{
  if(typeof t==='string'){
   if(/^https?:\/\//i.test(t))return{name:t,type:'http',url:t};
   if(t.startsWith('ssh://')){const h=t.slice(6);return{name:h,type:'ssh',host:h};}
   if(/\.json$/i.test(t))return{name:t,type:'report',path:t};
   return{name:t,type:'local'};
  }
  const o=t||{};
  const type=o.type||(o.path||o.report?'report':o.url?'http':o.host?'ssh':'local');
  const p=o.path||o.report||null;
  return{name:o.name||o.host||o.url||p||`target-${i+1}`,type,host:o.host||null,url:o.url||null,path:p?(baseDir&&!path.isAbsolute(p)?path.join(baseDir,p):p):null,raw:o};
 });
}
function extractAudit(payload){
 if(!payload||typeof payload!=='object')throw new Error('Empty or invalid audit payload');
 return payload.audit||payload;
}
function parseTargetsText(text){
 const trimmed=String(text||'').trim();if(!trimmed)return[];
 try{const j=JSON.parse(trimmed);return Array.isArray(j)?j:(j.targets||[j]);}
 catch{return trimmed.split(/\r?\n/).map(l=>l.trim()).filter(l=>l&&!l.startsWith('#')).map(l=>{try{return JSON.parse(l);}catch{return l;}});}
}
function loadTargetsFile(file){
 const text=fs.readFileSync(file,'utf8');return{targets:parseTargetsText(text),baseDir:path.dirname(path.resolve(file))};
}
function defaultHttpGetJson(url,timeoutMs=5000){
 return new Promise((resolve,reject)=>{
  const lib=url.startsWith('https')?https:http;
  const req=lib.get(url,{timeout:timeoutMs},(res)=>{let data='';res.setEncoding('utf8');res.on('data',c=>{data+=c;if(data.length>5e6)req.destroy(new Error('Response too large'));});res.on('end',()=>{try{resolve(JSON.parse(data));}catch(e){reject(e);}});});
  req.on('timeout',()=>req.destroy(new Error('HTTP probe timeout')));req.on('error',reject);
 });
}
function defaultSsh(target,timeoutMs=10000){
 return new Promise((resolve,reject)=>{
  const host=target.host;if(!host)return reject(new Error('ssh target missing host'));
  execFile('ssh',['-o','BatchMode=yes','-o',`ConnectTimeout=${Math.ceil(timeoutMs/1000)}`,host,'bharat-ist-audit system-audit --no-network'],{encoding:'utf8',timeout:timeoutMs,windowsHide:true},(err,stdout,stderr)=>{
   if(err)return reject(new Error(`ssh ${host}: ${(stderr||err.message||'').trim()}`));
   try{resolve(JSON.parse(stdout));}catch(e){reject(e);}
  });
 });
}
async function collectFleet({targets,baseDir,runLocalAudit,httpGetJson=defaultHttpGetJson,sshFn=defaultSsh,readFileFn,timeoutMs=5000,now=new Date(),formatIST}={}){
 const normalized=normalizeTargets(targets,baseDir);const results=[];
 for(const t of normalized){
  try{
   let audit;
   if(t.type==='local'){
    if(!runLocalAudit)throw new Error('runLocalAudit not provided for local target');
    audit=extractAudit(await runLocalAudit(t));
   }else if(t.type==='report'){
    const text=readFileFn?await readFileFn(t.path):fs.readFileSync(t.path,'utf8');
    audit=extractAudit(typeof text==='string'?JSON.parse(text):text);
   }else if(t.type==='http'){
    audit=extractAudit(await httpGetJson(t.url,timeoutMs));
   }else if(t.type==='ssh'){
    audit=extractAudit(await sshFn(t,timeoutMs));
   }else throw new Error(`Unsupported target type "${t.type}"`);
   const summary=summarizeAudit(audit);const leafHash=leafHashFor(summary);
   results.push({target:t.name,type:t.type,host:t.host||null,url:t.url||null,path:t.path||null,summary,leafHash,audit,error:null});
  }catch(e){results.push({target:t.name,type:t.type,host:t.host||null,url:t.url||null,path:t.path||null,summary:null,leafHash:null,audit:null,error:e.message});}
 }
 const summary=buildFleetSummary(results,{now,formatIST});
 return{summary,results,masterSha256:summary.masterSha256,merkleRoot:summary.merkleRoot};
}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function generateFleetReport({fleet,formatIST,now=new Date()}={}){
 if(!fleet||!fleet.summary)throw new Error('fleet summary required');
 const s=fleet.summary;const ist=formatIST?formatIST(now):null;
 const rows=fleet.results.map(r=>{
  if(r.error)return`<tr><td>${esc(r.target)}</td><td>${esc(r.type)}</td><td colspan="3">ERROR: ${esc(r.error)}</td><td>-</td></tr>`;
  const sm=r.summary||{};
  return`<tr><td>${esc(r.target)}</td><td>${esc(r.type)}</td><td>${esc(sm.hostname||'-')}</td><td>${esc(sm.verdict||'unknown')} foreign=${sm.foreignSyncDetected?'YES':'NO'} indian=${sm.indianSyncDetected?'YES':'NO'} offset=${sm.offsetMs==null?'?':sm.offsetMs+'ms'} failover=${esc(sm.failoverVerdict||'-')} navicPtp=${sm.navicPtpDetected?'YES':'NO'}</td><td>${(sm.peers||[]).map(p=>esc(p.host)+'('+esc(p.classification)+')').join(', ')||'-'}</td><td><code>${esc(r.leafHash||'')}</code></td></tr>`;
 }).join('');
 const html=`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>G.S.R. 761(E) Fleet Legal Metrology Dossier</title><style>body{font-family:system-ui,Arial,sans-serif;margin:40px;color:#111}table{border-collapse:collapse;width:100%;margin:12px 0}th,td{border:1px solid #999;padding:8px;text-align:left}th{background:#eee}code{background:#f4f4f4;padding:2px 4px}.warn{background:#fff3cd;border:1px solid #e6a800;padding:12px}.ok{background:#e6f4ea;border:1px solid #188038;padding:12px}@media print{body{margin:15mm}}</style></head><body><h1>G.S.R. 761(E) Fleet Legal Metrology Dossier</h1><p><strong>Standard:</strong> Legal Metrology (Indian Standard Time) Rules, 2026 — G.S.R. 761(E)<br><strong>Generated (IST):</strong> ${esc(s.generatedAtIST||(ist?ist.dateTime:''))} &nbsp; <strong>UTC:</strong> ${esc(s.generatedAtUtc)}</p><div class="${s.foreignSyncCount?'warn':'ok'}"><strong>Fleet verdict:</strong> ${esc(s.verdict)}<br>Targets: ${s.total} · Foreign-sync: ${s.foreignSyncCount} · Indian-sync: ${s.indianSyncCount} · Errors: ${s.errorCount}</div><h2>Master Merkle Hash</h2><p>Master SHA-256 (Merkle root over per-host leaf hashes, canonical JSON): <code>${esc(s.masterSha256)}</code></p><h2>Hosts</h2><table><thead><tr><th>Target</th><th>Type</th><th>Hostname</th><th>Verdict / Failover</th><th>Peers</th><th>Leaf SHA-256</th></tr></thead><tbody>${rows}</tbody></table><h2>Chain of Custody</h2><p>Signed with author metadata: <strong>Xavier Moorkattil</strong> — <strong>Project SOVEREIGN-CHRONOS</strong><br>Reference: https://sovereign-chronos.vercel.app/about</p><p><em>Generated by bharat-ist-audit v2.0.0 fleet-audit.</em></p></body></html>`;
 return{html,sha256:s.masterSha256,masterSha256:s.masterSha256,summary:s};
}
module.exports={sha256,canonical,merkleRoot,summarizeAudit,leafHashFor,buildFleetSummary,normalizeTargets,extractAudit,parseTargetsText,loadTargetsFile,defaultHttpGetJson,defaultSsh,collectFleet,generateFleetReport,esc};
