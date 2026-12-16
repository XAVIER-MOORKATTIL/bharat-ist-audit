'use strict';
const fs=require('node:fs');
const RRSLs=[
 {id:'rrsl-ahmedabad',city:'Ahmedabad',lab:'Regional Reference Standard Laboratory, Ahmedabad',state:'Gujarat',host:'time.nplindia.org',region:'west'},
 {id:'rrsl-bengaluru',city:'Bengaluru',lab:'Regional Reference Standard Laboratory, Bengaluru',state:'Karnataka',host:'time.nplindia.org',region:'south'},
 {id:'rrsl-bhubaneswar',city:'Bhubaneswar',lab:'Regional Reference Standard Laboratory, Bhubaneswar',state:'Odisha',host:'time.nplindia.org',region:'east'},
 {id:'rrsl-faridabad',city:'Faridabad',lab:'Regional Reference Standard Laboratory, Faridabad (CSIR-NPL HQ)',state:'Haryana',host:'time.nplindia.org',region:'north'},
 {id:'rrsl-guwahati',city:'Guwahati',lab:'Regional Reference Standard Laboratory, Guwahati',state:'Assam',host:'time.nplindia.org',region:'northeast'},
];
function matchRRSL(host){
 if(!host||typeof host!=='string')return null;
 const h=host.toLowerCase();
 for(const r of RRSLs){if(h.includes(r.city.toLowerCase())||h.includes(r.id)||h.includes(r.id.replace('rrsl-','')))return r;}
 if(/npl|nic\.in|gov\.in|navic|irnss/.test(h))return RRSLs.find(r=>r.id==='rrsl-faridabad');
 return null;
}
function assessFailover(peers,probeResults){
 const covered=new Set();let indianReachable=0;
 for(const p of (peers||[])){const h=typeof p==='string'?p:(p.host||p.peer||p.server||'');const r=matchRRSL(h);if(r)covered.add(r.id);}
 for(const pr of (probeResults||[])){if(pr&&pr.success){indianReachable++;const r=matchRRSL(pr.host||pr.target||'');if(r)covered.add(r.id);}}
 const cov=[...covered];let verdict,summary;
 if(cov.length>=2){verdict='failover-ready';summary=`Failover ready: ${cov.length} RRSL/NPL source(s) configured/reachable (${cov.join(', ')}).`;}
 else if(cov.length===1){verdict='single-source';summary=`Single Indian source (${cov[0]}); no secondary RRSL failover. Add another RRSL/NPL peer.`;}
 else if(indianReachable>0){verdict='indian-reachable';summary='Indian NPL source reachable via probe but not attributed to a specific RRSL.';}
 else{verdict='no-failover';summary='No RRSL/NPL/UTC(NPLI) failover source configured or reachable.';}
 return{verdict,summary,primarySource:cov.length>0,secondaryFailover:cov.length>=2,rrslCovered:cov,rrslMissing:RRSLs.map(r=>r.id).filter(id=>!cov.includes(id)),indianReachableCount:indianReachable,checkedRrsls:RRSLs};
}
async function probeRRSLFailover({probeFn,timeoutMs=3000,hosts}={}){
 let probe=probeFn;
 if(!probe){try{probe=require('./ntp').measureOffsetAgainstNpl;}catch{probe=null;}}
 const uniq=[...new Set(hosts&&hosts.length?hosts:RRSLs.map(r=>r.host))];const results=[];
 for(const h of uniq){
  if(probe){try{results.push(await probe({host:h,timeoutMs}));}catch(e){results.push({host:h,success:false,error:e.message,offsetMs:null});}}
  else results.push({host:h,success:false,error:'probeFn unavailable',offsetMs:null});
 }
 return results;
}
function parseChronyRefclocks(out){
 if(!out)return[];const refs=[];
 for(const line of String(out).split(/\r?\n/)){
  const m=line.match(/refclock\s+(\S+)\s+(\S+)(.*)/i);
  if(m)refs.push({driver:m[1],source:m[2],raw:line.trim(),kind:/ptp|pps|navic|irnss|nmea|gps/i.test(m[1]+' '+m[2])?'hardware':'refclock'});
 }
 return refs;
}
function detectLocalClockSources(opts={}){
 const platform=opts.platform||process.platform;
 const exists=opts.existsFn||((p)=>{try{fs.accessSync(p);return true;}catch{return false;}});
 const readdir=opts.readdirFn||((p)=>{try{return fs.readdirSync(p);}catch{return [];}});
 const readText=opts.readTextFn||((p)=>{try{return fs.readFileSync(p,'utf8');}catch{return '';}});
 const sources=[];
 if(platform==='win32'){
  if(opts.windowsProviders)sources.push(...opts.windowsProviders);
  if(opts.windowsRaw){for(const line of String(opts.windowsRaw).split(/\r?\n/)){if(/ptp|nmea|navic|irnss|gps|pps/i.test(line))sources.push({kind:'windows-provider',name:line.trim(),raw:line.trim()});}}
  return{platform,sources,hardwarePresent:sources.length>0,summary:sources.length?'Windows PTP/NMEA/NavIC provider(s) detected.':'No Windows PTP/NMEA/NavIC provider detected.'};
 }
 let entries=[];try{entries=readdir('/dev')||[];}catch{}
 for(const e of entries){if(/^ptp\d*$/.test(e))sources.push({kind:'ptp-device',device:'/dev/'+e,name:e});}
 if(opts.ptpDevices)for(const d of opts.ptpDevices)sources.push({kind:'ptp-device',device:d,name:d});
 const chronyConf=opts.chronyConf!=null?String(opts.chronyConf):readText('/etc/chrony/chrony.conf');
 if(chronyConf){for(const r of parseChronyRefclocks(chronyConf))sources.push({kind:'chrony-refclock',...r});}
 if(opts.chronycSources){
  const t=String(opts.chronycSources);
  if(/ptp/i.test(t)&&!sources.some(s=>s.kind==='ptp-device'))sources.push({kind:'ptp-device',device:'/dev/ptp0 (inferred from chronyc)',name:'ptp-inferred'});
  if(/pps/i.test(t))sources.push({kind:'pps-refclock',name:'PPS refclock (chronyc)'});
  if(/navic|irnss|nmea/i.test(t))sources.push({kind:'navic-refclock',name:'NavIC/IRNSS/NMEA refclock (chronyc)'});
 }
 for(const p of['/dev/pps0','/dev/ptp0']){if(exists(p)&&!sources.some(s=>s.device===p))sources.push({kind:p.includes('pps')?'pps-device':'ptp-device',device:p,name:p});}
 const hw=sources.filter(s=>/ptp|pps|navic|nmea|gps|hardware/i.test(s.kind||'')||/ptp|pps|navic/i.test((s.device||'')+(s.name||'')));
 return{platform,sources,hardwarePresent:hw.length>0,summary:hw.length?`Local hardware clock source(s): ${hw.map(s=>s.device||s.name||s.source).join(', ')}.`:'No local NavIC/PTP/PPS hardware clock source exposed (software NTP only).'};
}
async function assessFailoverAndLocalClocks({peers,probeFn,timeoutMs,clockOpts,probe=true}={}){
 let probeResults=null;
 if(probe)probeResults=await probeRRSLFailover({probeFn,timeoutMs});
 const failover=assessFailover(peers||[],probeResults||[]);
 const localClocks=detectLocalClockSources(clockOpts||{});
 return{...failover,probeResults,localClocks,navicPtpDetected:localClocks.hardwarePresent};
}
module.exports={RRSLs,matchRRSL,assessFailover,probeRRSLFailover,parseChronyRefclocks,detectLocalClockSources,assessFailoverAndLocalClocks};
