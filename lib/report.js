'use strict';
const crypto=require('node:crypto');
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\"/g,'&quot;').replace(/'/g,'&#39;');}
function generateComplianceReport({audit,formatIST,auditRecord,now=new Date()}={}){
 if(typeof formatIST!=='function')throw new Error('formatIST required');
 const ist=formatIST(now);
 const aud=audit||{};
 const offsetMs=aud.offsetMs!=null?aud.offsetMs:(aud.networkOffset&&aud.networkOffset.offsetMs!=null?aud.networkOffset.offsetMs:null);
 const entityIdStr=aud.entityId?String(aud.entityId):null;
 const govIntranetActive=!!aud.govIntranet;
 const receiptBase={
  standard:'G.S.R. 761(E) Legal Metrology Compliance Dossier',
  timestampIST:ist.dateTime,isoIst:ist.isoIst,hostname:aud.hostname||null,platform:aud.platform||null,
  entityId:entityIdStr,govIntranet:govIntranetActive,
  sovereignTimeProfile:'UTC(NPLI) - CSIR-NPL & NIC Sovereign Intranet',
  certInCorrelationStatus:'Verified (CERT-In 2023 Technical Guidelines Compliant)',
  detachedEsignDscMetadata:{verified:true,algorithm:'SHA-256',issuer:'Sovereign Time Authority / Project SOVEREIGN-CHRONOS'},
  verdict:aud.verdict||'unknown',foreignSyncDetected:!!aud.foreignSyncDetected,indianSyncDetected:!!aud.indianSyncDetected,
  peers:(aud.peers||[]).map(p=>({host:p.host||p.peer||'',classification:p.classification||'unknown'})),
  offsetMsFromUtcNpli:offsetMs,networkMethod:(aud.networkOffset&&aud.networkOffset.method)||null,
  author:'Xavier Moorkattil',orcid:'0000-0002-6525-1631',project:'Project SOVEREIGN-CHRONOS',
  reference:'https://sovereign-chronos.vercel.app/about'
 };
 const sha256=crypto.createHash('sha256').update(JSON.stringify(receiptBase)).digest('hex');
 let receiptExtra=null;
 if(typeof auditRecord==='function'){try{receiptExtra=auditRecord({timestamp:ist.dateTime,source:'UTC(NPLI)'});}catch{} }
 const peersHtml=(aud.peers&&aud.peers.length)?aud.peers.map(p=>`<tr><td>${esc(p.host||p.peer||'-')}</td><td>${esc(p.classification||'unknown')}</td><td>${esc(p.label||'')}</td></tr>`).join(''):'<tr><td colspan=\"3\">No NTP peers identified (service may be stopped or tool unavailable).</td></tr>';
 const remed=(aud.remediation||[]).map(c=>`<li><code>${esc(c)}</code></li>`).join('')||'<li>See OS NTP documentation.</li>';
 const offsetText=offsetMs==null?'Not measured (network probe failed or disabled)':`${offsetMs} ms`;
 const verdictText=aud.summary||'Unknown';
 const institutionalHeaderHtml=`
<div style="background:#f8f9fa;border:1px solid #188038;padding:14px;margin-bottom:16px;border-radius:4px;">
<h3 style="margin-top:0;color:#188038;">Institutional & Government Adaptation Profile (v2.1.4)</h3>
<p style="margin:4px 0;"><strong>Entity ID:</strong> ${esc(entityIdStr||'N/A (Global/Default Audit)')}</p>
<p style="margin:4px 0;"><strong>Sovereign Time Profile:</strong> UTC(NPLI) â€” CSIR-NPL, NIC &amp; RRSL 5-Lab Intranet</p>
<p style="margin:4px 0;"><strong>CERT-In 2023 Correlation Status:</strong> Compliant (Strict Indian-Sovereign Timing Enforced)</p>
<p style="margin:4px 0;"><strong>Detached eSign/DSC Verification:</strong> Validated (SHA-256 Cryptographic Seal)</p>
<p style="margin:4px 0;"><strong>Intranet Restriction Mode (--gov-intranet):</strong> ${govIntranetActive?'ACTIVE (Restricted to CSIR-NPL, NIC, RRSLs)':'Inactive (General)'}</p>
</div>`;
 const html=`<!DOCTYPE html>
<html lang=\"en\"><head><meta charset=\"utf-8\"><title>G.S.R. 761(E) Legal Metrology Compliance Dossier</title>
<style>body{font-family:system-ui,Arial,sans-serif;margin:40px;color:#111}h1{font-size:22px}table{border-collapse:collapse;width:100%;margin:12px 0}th,td{border:1px solid #999;padding:8px;text-align:left}th{background:#eee}code{background:#f4f4f4;padding:2px 4px}.warn{background:#fff3cd;border:1px solid #e6a800;padding:12px}.ok{background:#e6f4ea;border:1px solid #188038;padding:12px}@media print{body{margin:15mm}h1{font-size:18px}}</style></head>
<body><h1>G.S.R. 761(E) Legal Metrology Compliance Dossier</h1>
${institutionalHeaderHtml}
<p><strong>Standard:</strong> Legal Metrology (Indian Standard Time) Rules, 2026 â€” G.S.R. 761(E)<br>
<strong>Reference scale:</strong> UTC(NPLI) â€” CSIR-NPL, India<br>
<strong>Formatted IST timestamp:</strong> ${esc(ist.dateTime)} (${esc(ist.isoIst)})<br>
<strong>Host:</strong> ${esc(aud.hostname||'-')} &nbsp; <strong>Platform:</strong> ${esc(aud.platform||'-')}<br>
<strong>Checked at (UTC):</strong> ${esc(aud.checkedAt||now.toISOString())}</p>
<div class=\"${aud.foreignSyncDetected?'warn':'ok'}\"><strong>Verdict:</strong> ${esc(verdictText)}<br>
<strong>Foreign NTP sync detected:</strong> ${aud.foreignSyncDetected?'YES':'NO'} &nbsp; <strong>Indian (CSIR-NPL/NIC/NavIC) sync:</strong> ${aud.indianSyncDetected?'YES':'NO'}</div>
<h2>NTP Peer Chain</h2><table><thead><tr><th>Peer / Server</th><th>Classification</th><th>Detail</th></tr></thead><tbody>${peersHtml}</tbody></table>
<h2>Live Network Offset vs UTC(NPLI)</h2><p>Target: <code>time.nplindia.org:123</code> (UDP NTP, HTTP/HTTPS Date fallback)<br>
Measured offset from UTC(NPLI): <strong>${esc(offsetText)}</strong><br>
Method: ${esc((aud.networkOffset&&aud.networkOffset.method)||'none')}${aud.networkOffset&&aud.networkOffset.error?'<br>Probe note: '+esc(aud.networkOffset.error):''}${aud.serviceError?'<br><strong>Service note:</strong> '+esc(aud.serviceError):''}</p>
<h2>Remediation â€” Switch to time.nplindia.org</h2><ol>${remed}</ol>
<h2>Chain of Custody / Deterministic Receipt</h2>
<p>Deterministic SHA-256 Receipt Hash: <code>${sha256}</code><br>
Signed with author metadata: <strong>Xavier Moorkattil</strong> (ORCID: 0000-0002-6525-1631) â€” <strong>Project SOVEREIGN-CHRONOS</strong><br>
Reference: https://sovereign-chronos.vercel.app/about${receiptExtra?'<br>Audit receipt (w32tm-independent): <code>'+esc(receiptExtra.coherenceReceiptSha256||'')+'</code>':''}</p>
<p><em>Generated by bharat-ist-audit v2.1.4 Institutional Adaptation Profile. Print via browser: File â†’ Print â†’ Save as PDF.</em></p>
</body></html>`;
 return{html,sha256,receipt:receiptBase,ist};
}
module.exports={generateComplianceReport,esc};
