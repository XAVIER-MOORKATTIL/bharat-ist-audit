'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');const path=require('node:path');const fs=require('node:fs');const os=require('node:os');
const cli=path.join(__dirname,'..','bin','cli.js');
function run(args){return spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:20000});}
test('CLI now + check still work',()=>{
 const now=run(['now']);assert.equal(now.status,0);const j=JSON.parse(now.stdout);assert.ok(j.current.dateTime);assert.ok(j.receipt.coherenceReceiptSha256);
 const ok=run(['check','14-12-2026-14:45:00','UTC(NPLI)']);assert.equal(ok.status,0);
 const bad=run(['check','14-12-2026-14:45:00','time.windows.com']);assert.equal(bad.status,1);
});
test('CLI system-audit --no-network returns JSON audit (exit 0/1)',()=>{
 const r=run(['system-audit','--no-network']);assert.ok(r.status===0||r.status===1,'status '+r.status+' stderr '+r.stderr);
 const j=JSON.parse(r.stdout);assert.ok(j.audit);assert.ok('foreignSyncDetected' in j.audit);assert.ok(Array.isArray(j.audit.remediation));
});
test('CLI system-audit --report writes file and prints HTML',()=>{
 const tmp=path.join(os.tmpdir(),`bharat-report-${Date.now()}.html`);
 const r=run(['system-audit','--report',tmp,'--no-network']);assert.equal(r.status,0,'stderr '+r.stderr);
 assert.ok(fs.existsSync(tmp));const html=fs.readFileSync(tmp,'utf8');
 assert.ok(html.includes('G.S.R. 761(E)'));assert.ok(r.stdout.includes('G.S.R. 761(E)'));
 fs.unlinkSync(tmp);
});
