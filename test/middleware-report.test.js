'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const lib=require('../index');
function mockRes(){const h={};return{headers:h,setHeader(k,v){h[k]=v;}};}
test('middleware direct + factory set headers and next()',()=>{
 const res=mockRes();let called=false;const req={};
 lib.istAuditMiddleware(req,res,()=>{called=true;});
 assert.equal(called,true);
 assert.match(res.headers['X-IST-Timestamp'],/^\d{2}-\d{2}-\d{4}-\d{2}:\d{2}:\d{2}$/);
 assert.match(res.headers['X-IST-Compliance-Receipt'],/^[0-9a-f]{64}$/);
 assert.equal(req.istTimestamp,res.headers['X-IST-Timestamp']);
 const mw=lib.istAuditMiddleware({source:'UTC(NPLI)'});assert.equal(typeof mw,'function');
 const res2=mockRes();let c2=false;mw({},res2,()=>{c2=true;});assert.equal(c2,true);assert.ok(res2.headers['X-IST-Timestamp']);
 const res3={headers:{_h:{},set(k,v){this._h[k]=v;}}};lib.istAuditMiddleware({},res3,()=>{});assert.ok(res3.headers._h['X-IST-Timestamp']);
});
test('report HTML contains dossier elements, IST, offset, remediation, signed hash',()=>{
 const audit={platform:'win32',hostname:'test-host',checkedAt:'2026-12-14T09:15:00.000Z',verdict:'foreign',summary:'Foreign sync',foreignSyncDetected:true,indianSyncDetected:false,peers:[{host:'time.windows.com',classification:'foreign',label:'Foreign'}],offsetMs:412,networkOffset:{success:true,offsetMs:412,method:'UDP NTP (port 123)'},remediation:['w32tm /config /manualpeerlist:"time.nplindia.org,0x8 time.nplindia.in,0x8"']};
 const r=lib.generateComplianceReport({audit,now:new Date('2026-12-14T09:15:00.000Z')});
 assert.match(r.html,/G\.S\.R\. 761\(E\) Legal Metrology Compliance Dossier/);
 assert.ok(r.html.includes('14-12-2026-14:45:00'));
 assert.ok(r.html.includes('time.windows.com')&&r.html.includes('412'));
 assert.ok(r.html.includes('time.nplindia.org'));
 assert.ok(r.html.includes('Xavier Moorkattil')&&r.html.includes('SOVEREIGN-CHRONOS'));
 assert.match(r.sha256,/^[0-9a-f]{64}$/);assert.ok(r.html.includes(r.sha256));
 assert.ok(r.html.includes('@media print'));
});
test('report escapes HTML in peer host',()=>{
 const audit={platform:'linux',hostname:'<script>x</script>',peers:[{host:'<b>evil</b>',classification:'unknown'}],remediation:['x'],networkOffset:{success:false,offsetMs:null,method:'none'}};
 const r=lib.generateComplianceReport({audit,now:new Date('2026-12-14T09:15:00.000Z')});
 assert.ok(!r.html.includes('<script>x</script>'));assert.ok(r.html.includes('&lt;script&gt;'));
});
test('generateReport with injected audit+now is deterministic hash shape',async()=>{
 const audit={platform:'win32',hostname:'h',checkedAt:new Date().toISOString(),peers:[],remediation:[],networkOffset:{success:false,offsetMs:null}};
 const r=await lib.generateReport({audit,now:new Date('2026-12-14T09:15:00.000Z')});
 assert.match(r.sha256,/^[0-9a-f]{64}$/);
});
test('zero runtime dependencies in package.json',()=>{
 const pkg=require('../package.json');
 assert.equal(pkg.version,'2.1.4');assert.equal(pkg.types,'index.d.ts');
 assert.ok(!pkg.dependencies||Object.keys(pkg.dependencies).length===0);
});
