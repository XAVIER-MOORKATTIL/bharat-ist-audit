'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const http=require('node:http');
const {spawnSync}=require('node:child_process');
const lib=require('../index');
const auditIndian={hostname:'host-a',platform:'linux',verdict:'indian',foreignSyncDetected:false,indianSyncDetected:true,offsetMs:12,peers:[{host:'time.nplindia.org',classification:'indian'}],failover:{verdict:'single-source'},navicPtpDetected:false};
const auditForeign={hostname:'host-b',platform:'win32',verdict:'foreign',foreignSyncDetected:true,indianSyncDetected:false,offsetMs:412,peers:[{host:'time.windows.com',classification:'foreign'}],navicPtpDetected:false};
test('canonical + merkle deterministic',()=>{
 assert.equal(lib.canonicalJson({b:1,a:2}),'{"a":2,"b":1}');
 const r1=lib.merkleRoot(['a','b']);assert.match(r1,/^[0-9a-f]{64}$/);assert.equal(lib.merkleRoot(['a','b']),r1);
 assert.notEqual(lib.merkleRoot(['a']),lib.merkleRoot(['a','b']));
 assert.match(lib.merkleRoot([]),/^[0-9a-f]{64}$/);
});
test('normalize targets + parse text',()=>{
 const n=lib.normalizeFleetTargets([{name:'a'}],'C:/tmp');
 assert.equal(n[0].type,'local');
 assert.equal(lib.normalizeFleetTargets(['https://x/y'])[0].type,'http');
 assert.equal(lib.normalizeFleetTargets(['ssh://h1'])[0].host,'h1');
 assert.equal(lib.normalizeFleetTargets(['rep.json'])[0].type,'report');
 assert.equal(lib.parseTargetsText('[{"name":"a"}]').length,1);
 assert.equal(lib.parseTargetsText('line-host\n# comment\n').length,1);
});
test('collectFleet local+report+http injected, deterministic master',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fleet-'));
 const rep=path.join(dir,'a.json');fs.writeFileSync(rep,JSON.stringify({audit:auditIndian}));
 const targets=[{name:'local1',type:'local'},{name:'rep1',type:'report',path:'a.json'},{name:'http1',type:'http',url:'http://127.0.0.1/x'}];
 const mk=()=>lib.collectFleetAudit({targets,baseDir:dir,formatIST:lib.formatIST,now:new Date('2026-12-14T09:15:00.000Z'),runLocalAudit:async()=>({audit:auditForeign}),httpGetJson:async()=>({audit:auditIndian})});
 const f1=await mk();const f2=await mk();
 assert.equal(f1.summary.total,3);assert.match(f1.masterSha256,/^[0-9a-f]{64}$/);
 assert.equal(f1.masterSha256,f2.masterSha256,'master hash deterministic');
 assert.equal(f1.summary.foreignSyncCount,1);
 const r=lib.generateFleetReport({fleet:f1,formatIST:lib.formatIST,now:new Date('2026-12-14T09:15:00.000Z')});
 assert.ok(r.html.includes('G.S.R. 761(E)'));assert.ok(r.html.includes(f1.masterSha256));assert.ok(r.html.includes('host-a'));
 fs.rmSync(dir,{recursive:true,force:true});
});
test('collectFleet handles per-target errors',async()=>{
 const f=await lib.collectFleetAudit({targets:[{name:'bad',type:'http',url:'http://x'}],httpGetJson:async()=>{throw new Error('boom');},formatIST:lib.formatIST});
 assert.equal(f.summary.errorCount,1);assert.equal(f.results[0].error,'boom');
});
test('collectFleet via loopback HTTP server',async(t)=>{
 const srv=http.createServer((req,res)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({audit:auditIndian}));});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));
 t.after(()=>srv.close());
 const url=`http://127.0.0.1:${srv.address().port}/audit`;
 const f=await lib.collectFleetAudit({targets:[{name:'srv',type:'http',url}],formatIST:lib.formatIST});
 assert.equal(f.summary.indianSyncCount,1);
});
test('CLI fleet-audit with report file target',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fleetcli-'));
 const rep=path.join(dir,'a.json');fs.writeFileSync(rep,JSON.stringify({audit:auditIndian}));
 const hosts=path.join(dir,'hosts.json');fs.writeFileSync(hosts,JSON.stringify({targets:[{name:'rep1',type:'report',path:'a.json'}]}));
 const out=path.join(dir,'fleet.html');
 const cli=path.join(__dirname,'..','bin','cli.js');
 const r=spawnSync(process.execPath,[cli,'fleet-audit','--targets',hosts,'--report',out,'--no-network'],{encoding:'utf8',timeout:20000});
 assert.equal(r.status,0,'stderr '+r.stderr+' stdout '+r.stdout);
 assert.ok(fs.existsSync(out));const html=fs.readFileSync(out,'utf8');
 assert.ok(html.includes('G.S.R. 761(E)'));assert.ok(html.includes('host-a'));
 const j=JSON.parse(r.stdout);assert.match(j.summary.masterSha256,/^[0-9a-f]{64}$/);
 fs.rmSync(dir,{recursive:true,force:true});
});
test('version 2.1.0 + zero deps',()=>{
 assert.equal(lib.VERSION,'2.1.0');
 const pkg=require('../package.json');assert.equal(pkg.version,'2.1.0');
 assert.ok(!pkg.dependencies||Object.keys(pkg.dependencies).length===0);
});
