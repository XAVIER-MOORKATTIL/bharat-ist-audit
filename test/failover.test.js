'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const lib=require('../index');
test('RRSL list has 5 labs with required cities',()=>{
 assert.equal(lib.RRSLs.length,5);
 const cities=lib.RRSLs.map(r=>r.city);
 for(const c of['Ahmedabad','Bengaluru','Bhubaneswar','Faridabad','Guwahati'])assert.ok(cities.includes(c),c);
 assert.ok(lib.RRSLs.every(r=>r.id&&r.lab&&r.host));
});
test('matchRRSL attribution',()=>{
 assert.equal(lib.matchRRSL('rrsl-bengaluru.example').city,'Bengaluru');
 assert.equal(lib.matchRRSL('time.nplindia.org').id,'rrsl-faridabad');
 assert.equal(lib.matchRRSL('time.windows.com'),null);
 assert.equal(lib.matchRRSL(null),null);
});
test('assessFailover verdicts',()=>{
 assert.equal(lib.assessFailover([{host:'time.nplindia.org'}],[]).verdict,'single-source');
 const two=lib.assessFailover([{host:'time.nplindia.org'},{host:'rrsl-guwahati'}],[]);
 assert.equal(two.verdict,'failover-ready');assert.equal(two.secondaryFailover,true);
 assert.equal(lib.assessFailover([{host:'time.windows.com'}],[]).verdict,'no-failover');
 const probed=lib.assessFailover([], [{host:'time.nplindia.org',success:true}]);
 assert.ok(probed.indianReachableCount>=1);
});
test('probeRRSLFailover with injected probeFn',async()=>{
 let calls=0;
 const probeFn=async({host})=>{calls++;return{host,success:calls<3,offsetMs:calls<3?5:null,method:'test'};};
 const r=await lib.probeRRSLFailover({probeFn});
 assert.ok(Array.isArray(r)&&r.length>=1);assert.ok(calls>=1);
});
test('parseChronyRefclocks + detectLocalClockSources linux',()=>{
 const refs=lib.parseChronyRefclocks('refclock PPS /dev/pps0\nrefclock SHM 0\nserver time.nplindia.org iburst\n');
 assert.equal(refs.length,2);assert.equal(refs[0].kind,'hardware');
 const linux=lib.detectLocalClockSources({platform:'linux',readdirFn:()=>['ptp0','ptp1','ttyS0'],chronyConf:'refclock PPS /dev/pps0\n',existsFn:()=>false});
 assert.equal(linux.hardwarePresent,true);assert.ok(linux.sources.some(s=>s.device==='/dev/ptp0'));
 const none=lib.detectLocalClockSources({platform:'linux',readdirFn:()=>[],chronyConf:'server time.nplindia.org\n',existsFn:()=>false});
 assert.equal(none.hardwarePresent,false);
});
test('detectLocalClockSources win32 provider',()=>{
 const w=lib.detectLocalClockSources({platform:'win32',windowsRaw:'PTP provider: Intel\nW32Time\n'});
 assert.equal(w.hardwarePresent,true);
 const w2=lib.detectLocalClockSources({platform:'win32',windowsRaw:'W32Time\n'});
 assert.equal(w2.hardwarePresent,false);
});
test('assessFailoverAndLocalClocks integration (no probe)',async()=>{
 const r=await lib.assessFailoverAndLocalClocks({peers:[{host:'time.nplindia.org'}],probe:false,clockOpts:{platform:'linux',readdirFn:()=>['ptp0'],chronyConf:'',existsFn:()=>false}});
 assert.equal(r.verdict,'single-source');assert.equal(r.navicPtpDetected,true);assert.ok(r.localClocks);
});
test('runSystemAudit linux includes failover/localClocks fields',async()=>{
 const executor=async()=>({stdout:'^* time.nplindia.org 2 10\n',stderr:'',error:null,code:0});
 const r=await lib.runSystemAudit({platform:'linux',executor,measure:false});
 assert.ok('failover' in r);assert.ok('localClocks' in r);assert.ok('navicPtpDetected' in r);
});
