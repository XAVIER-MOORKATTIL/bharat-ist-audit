'use strict';
/** Zero-dependency generator: directory/compliance-directory.json -> DIRECTORY.md + directory/index.html
 * Usage: node scripts/build-directory.js [--verify] */
const fs=require('node:fs');const path=require('node:path');const crypto=require('node:crypto');
const root=path.join(__dirname,'..');
const src=path.join(root,'directory','compliance-directory.json');
const outMd=path.join(root,'DIRECTORY.md');const outHtml=path.join(root,'directory','index.html');
const verify=process.argv.includes('--verify');
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function entryLine(e){const bits=[e.name,e.role?`_${e.role}_`:'',e.organization,e.url?`<${e.url}>`:'',e.focus||e.note||'',e.verified?'✓ verified':''].filter(Boolean);return `- ${bits.join(' · ')}`;}
function section(title,items){
 if(!items||!items.length)return`## ${title}\n\n_No verified entries yet — be the first: open a directory-listing issue (see below)._`;
 return`## ${title}\n\n${items.map(entryLine).join('\n')}`;
}
function build(data){
 const md=[`# ${data.title||'Compliance & Contributor Directory'}`,`Standard: **${data.standard||''}** · Directory version: ${data.version||''}`,`> ${data.generatedNote||''}`,section('Maintainers',data.maintainers),section('Co-maintainers',data.coMaintainers),section('Independent security auditors',data.securityAuditors),section('Adopting organizations',data.adoptingOrganizations),`## How to be listed`,`${data.listingHowTo||''}`,`1. Use the structured template: \`.github/ISSUE_TEMPLATE/directory-listing.yml\``, `2. Or add an entry to \`directory/compliance-directory.json\` and run \`node scripts/build-directory.js\``,``].join('\n\n');
 const rows=(items)=> (items||[]).map(e=>`<tr><td>${esc(e.name)}</td><td>${esc(e.role||'')}</td><td>${esc(e.organization||'')}</td><td>${e.url?`<a href="${esc(e.url)}">${esc(e.url)}</a>`:''}</td><td>${esc(e.focus||e.note||'')}</td><td>${e.verified?'✓':''}</td></tr>`).join('')||'<tr><td colspan="6">No verified entries yet.</td></tr>';
 const html=`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(data.title||'Directory')}</title><style>body{font-family:system-ui,Arial,sans-serif;margin:40px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:8px;text-align:left}th{background:#eee}@media print{body{margin:15mm}}</style></head><body><h1>${esc(data.title||'')}</h1><p><strong>Standard:</strong> ${esc(data.standard||'')}</p><p>${esc(data.listingHowTo||'')}</p><h2>Maintainers</h2><table><thead><tr><th>Name</th><th>Role</th><th>Organization</th><th>URL</th><th>Focus</th><th>Verified</th></tr></thead><tbody>${rows(data.maintainers)}</tbody></table><h2>Co-maintainers</h2><table><tbody>${rows(data.coMaintainers)}</tbody></table><h2>Security auditors</h2><table><tbody>${rows(data.securityAuditors)}</tbody></table><h2>Adopting organizations</h2><table><tbody>${rows(data.adoptingOrganizations)}</tbody></table></body></html>`;
 return{md,html};
}
const data=JSON.parse(fs.readFileSync(src,'utf8'));
function validate(d){
 const errs=[];
 for(const k of['maintainers','coMaintainers','securityAuditors','adoptingOrganizations']){if(!Array.isArray(d[k]))errs.push(k+' must be an array');else for(const e of d[k])if(!e.name)errs.push(k+' entry missing name');}
 return errs;
}
const errs=validate(data);if(errs.length){console.error('Invalid directory JSON:\n'+errs.join('\n'));process.exit(2);}
const{md,html}=build(data);
const hash=crypto.createHash('sha256').update(md).digest('hex');
if(verify){
 let ok=true;
 for(const f of[outMd,outHtml]){if(!fs.existsSync(f)){console.error('Missing '+f);ok=false;}}
 if(ok&&fs.readFileSync(outMd,'utf8')!==md){console.error('DIRECTORY.md out of sync — re-run generator');ok=false;}
 if(ok&&fs.readFileSync(outHtml,'utf8')!==html){console.error('directory/index.html out of sync — re-run generator');ok=false;}
 console.log(ok?'Directory verification OK sha256='+hash:'Directory verification FAILED');
 process.exit(ok?0:1);
}
fs.mkdirSync(path.dirname(outMd),{recursive:true});fs.mkdirSync(path.dirname(outHtml),{recursive:true});
fs.writeFileSync(outMd,md,'utf8');fs.writeFileSync(outHtml,html,'utf8');
console.log(`Wrote ${outMd}`);console.log(`Wrote ${outHtml}`);console.log('sha256(DIRECTORY.md)='+hash);
