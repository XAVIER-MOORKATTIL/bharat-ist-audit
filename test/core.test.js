'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const lib=require('../index');
test('formatIST known UTC->IST',()=>{
 const r=lib.formatIST(new Date('2026-12-14T09:15:00.000Z'));
 assert.equal(r.dateTime,'14-12-2026-14:45:00');assert.equal(r.timeOnly,'14:45:00');
 assert.equal(r.isoIst,'2026-12-14T14:45:00+05:30');assert.equal(r.offset,'+05:30');assert.equal(r.referenceScale,'UTC(NPLI)');
});
test('formatIST rejects invalid',()=>assert.throws(()=>lib.formatIST('not-a-date')));
test('validate formats',()=>{
 assert.equal(lib.validateGsr761Timestamp('14:45:00').valid,true);
 assert.equal(lib.validateGsr761Timestamp('14-12-2026-14:45:00').format,'DD-MM-YYYY-HH:MM:SS');
 assert.equal(lib.validateGsr761Timestamp('31-02-2026-10:00:00').valid,false);
 assert.equal(lib.validateGsr761Timestamp('2026-12-14 14:45:00').valid,false);
 assert.equal(lib.validateGsr761Timestamp('').valid,false);
});
test('auditRecord compliant + receipt',()=>{
 const r=lib.auditRecord({timestamp:'14-12-2026-14:45:00',source:'UTC(NPLI)'});
 assert.equal(r.compliant,true);assert.match(r.coherenceReceiptSha256,/^[0-9a-f]{64}$/);assert.equal(r.author,'Xavier Moorkattil');
 const bad=lib.auditRecord({timestamp:'14-12-2026-14:45:00',source:'time.windows.com'});
 assert.equal(bad.compliant,false);
});
test('exports v1.1 surface + author metadata',()=>{
 for(const k of['runSystemAudit','generateReport','generateComplianceReport','istAuditMiddleware','classifyNtpPeer','measureOffsetAgainstNpl','remediationCommands'])assert.equal(typeof lib[k],'function',k);
 assert.equal(lib.NPL_HOST,'time.nplindia.org');
 assert.equal(lib.AUTHOR_METADATA.author,'Xavier Moorkattil');
 assert.match(lib.AUTHOR_METADATA.project,/SOVEREIGN-CHRONOS/);
});
