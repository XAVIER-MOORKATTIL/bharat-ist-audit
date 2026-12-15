'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const lib=require('../index');
test('classify foreign vs indian',()=>{
 assert.equal(lib.classifyNtpPeer('time.windows.com').classification,'foreign');
 assert.equal(lib.classifyNtpPeer('pool.ntp.org').classification,'foreign');
 assert.equal(lib.classifyNtpPeer('time.google.com').classification,'foreign');
 assert.equal(lib.classifyNtpPeer('time.nplindia.org').classification,'indian');
 assert.equal(lib.classifyNtpPeer('time.nplindia.in').classification,'indian');
 assert.equal(lib.classifyNtpPeer('ntp.nic.in').classification,'indian');
 assert.equal(lib.classifyNtpPeer('latency:0.000').classification,'unknown');
 assert.equal(lib.classifyPeers(['time.windows.com']).verdict,'foreign');
 assert.equal(lib.classifyPeers(['time.nplindia.org']).verdict,'indian');
 assert.equal(lib.classifyPeers(['time.windows.com','time.nplindia.org']).verdict,'mixed');
});
test('parsers w32tm / chronyc / ntpq / timedatectl',()=>{
 const st=lib.parseW32tmStatus('Leap Indicator: 0(no warning)\nStratum: 2 (secondary reference)\nSource: time.windows.com\n');
 assert.equal(st.status.Source||st.status.source,'time.windows.com');
 const peers=lib.parseW32tmPeers('#Peers: 1\nPeer: time.windows.com\nState: active\n');
 assert.equal(peers[0].host,'time.windows.com');
 const ch=lib.parseChronycSources('MS Name/IP address         Stratum Poll\n^? time.google.com                2  6\n^* time.nplindia.org             2  10\n');
 assert.ok(ch.some(p=>p.host.includes('nplindia')));
 const nq=lib.parseNtpqPeers(' remote           refid      st t when poll reach delay offset jitter\n*pool.ntp.org  1.2.3.4        2 u   12  64  377    1.2   0.3\n');
 assert.ok(nq.some(p=>p.host==='pool.ntp.org'));
 const td=lib.parseTimedatectl('NTPSynchronized: yes\nSystem clock synchronized: yes\n');
 assert.equal(td.ntpSynchronized,true);
});
test('runSystemAudit win32 foreign via injected executor (no network)',async()=>{
 const executor=async(cmd,args)=>{
  const joined=[cmd,...args].join(' ');
  if(joined.includes('/status'))return{stdout:'Source: time.windows.com\nStratum: 2\n',stderr:'',error:null,code:0};
  if(joined.includes('/peers'))return{stdout:'Peer: time.windows.com\n',stderr:'',error:null,code:0};
  return{stdout:'',stderr:'',error:null,code:0};
 };
 const r=await lib.runSystemAudit({platform:'win32',executor,measure:false});
 assert.equal(r.foreignSyncDetected,true);assert.equal(r.verdict,'foreign');
 assert.equal(r.networkOffset,null);assert.ok(r.remediation.some(c=>c.includes('time.nplindia.org')));
});
test('runSystemAudit linux indian via injected executor',async()=>{
 const executor=async()=>({stdout:'^* time.nplindia.org 2 10\n',stderr:'',error:null,code:0});
 const r=await lib.runSystemAudit({platform:'linux',executor,measure:false});
 assert.equal(r.indianSyncDetected,true);
});
test('NTP packet + offset math',()=>{
 const pkt=lib.buildNtpPacket();assert.equal(pkt.length,48);assert.equal(pkt[0],0x23);
 assert.equal(lib.computeOffsetMs({t1:0,t2:100,t3:100,t4:0}),100);
 assert.equal(lib.computeOffsetMs({t1:1000,t2:1000,t3:1000,t4:1000}),0);
 const buf=Buffer.alloc(48);buf[0]=0x24;buf[1]=2;
 const sec=2208988800+1767225600;buf.writeUInt32BE(sec,40);buf.writeUInt32BE(0,44);
 const parsed=lib.parseNtpPacket(buf);assert.equal(parsed.stratum,2);assert.equal(parsed.transmit.toISOString(),'2026-01-01T00:00:00.000Z');
 assert.throws(()=>lib.parseNtpPacket(Buffer.alloc(10)));
});
test('remediation per platform mentions NPL',()=>{
 for(const p of['win32','linux','darwin'])assert.ok(lib.remediationCommands(p).join(' ').includes('time.nplindia.org'),p);
 assert.equal(lib.remediationCommands('win32')[0],'w32tm /config /manualpeerlist:"time.nplindia.org,0x8 time.nplindia.in,0x8" /syncfromflags:manual /reliable:YES /update');
});
