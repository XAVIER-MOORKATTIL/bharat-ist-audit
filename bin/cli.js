#!/usr/bin/env node
const { formatIST, auditRecord, runSystemAudit, generateReport, collectFleetAudit, generateFleetReport, loadTargetsFile } = require('../index');
const fs = require('node:fs');
const path = require('node:path');

const args = process.argv.slice(2);
const command = args[0] || 'now';

if (command === 'now') {
  const current = formatIST(new Date());
  const receipt = auditRecord({ timestamp: current.dateTime, source: 'UTC(NPLI)' });
  fs.writeSync(1, JSON.stringify({ current, receipt }, null, 2) + '\n');
  process.exitCode = 0;
} else if (command === 'check') {
  const timestamp = args[1];
  const source = args[2] || 'UTC(NPLI)';
  const result = auditRecord({ timestamp, source });
  fs.writeSync(1, JSON.stringify(result, null, 2) + '\n');
  process.exitCode = result.compliant ? 0 : 1;
} else if (command === 'system-audit') {
  (async () => {
    const rest = args.slice(1);
    const wantsReport = rest.includes('--report');
    const noNetwork = rest.includes('--no-network');
    const timeoutIdx = rest.indexOf('--timeout');
    let timeoutMs = 3000;
    if (timeoutIdx >= 0 && rest[timeoutIdx + 1]) timeoutMs = Number(rest[timeoutIdx + 1]) || 3000;
    let reportFile = null;
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === '--report' && rest[i + 1] && !rest[i + 1].startsWith('--')) reportFile = rest[i + 1];
      if (rest[i] === '--output' && rest[i + 1]) reportFile = rest[i + 1];
    }
    try {
      const audit = await runSystemAudit({ measure: !noNetwork, timeoutMs });
      if (wantsReport) {
        const r = await generateReport({ audit });
        if (reportFile) { fs.mkdirSync(path.dirname(path.resolve(reportFile)), { recursive: true }); fs.writeFileSync(reportFile, r.html, 'utf8'); }
        fs.writeSync(1, r.html);
        if (reportFile) console.error(`\n[bharat-ist-audit] Report written to ${reportFile} SHA256=${r.sha256}`);
        process.exitCode = 0; return;
      }
      fs.writeSync(1, JSON.stringify({ audit }, null, 2) + '\n');
      process.exitCode = audit.foreignSyncDetected ? 1 : 0; return;
    } catch (e) { console.error('system-audit failed: ' + e.message); process.exitCode = 2; return; }
  })();
} else if (command === 'fleet-audit') {
  (async () => {
    const rest = args.slice(1);
    const val = (flag) => { const i = rest.indexOf(flag); return i >= 0 && rest[i+1] ? rest[i+1] : null; };
    const targetsFile = val('--targets');
    const reportFile = val('--report') || val('--output');
    const timeoutMs = Number(val('--timeout')) || 5000;
    const noNetwork = rest.includes('--no-network');
    try {
      let targets = [], baseDir = process.cwd();
      if (targetsFile) { const loaded = loadTargetsFile(targetsFile); targets = loaded.targets; baseDir = loaded.baseDir; }
      else {
        const positional = rest.filter(a => !a.startsWith('--') && a !== targetsFile && a !== reportFile);
        targets = positional.length ? positional : [{ name: 'local', type: 'local' }];
      }
      const runLocalAudit = async () => ({ audit: await runSystemAudit({ measure: !noNetwork, timeoutMs }) });
      const fleet = await collectFleetAudit({ targets, baseDir, runLocalAudit, timeoutMs, formatIST });
      if (reportFile || rest.includes('--report')) {
        const r = generateFleetReport({ fleet, formatIST });
        if (reportFile) { fs.mkdirSync(path.dirname(path.resolve(reportFile)), { recursive: true }); fs.writeFileSync(reportFile, r.html, 'utf8'); }
        fs.writeSync(1, JSON.stringify({ summary: fleet.summary, results: fleet.results.map(x => ({ target: x.target, type: x.type, summary: x.summary, leafHash: x.leafHash, error: x.error })) }, null, 2) + '\n');
        if (reportFile) console.error(`\n[bharat-ist-audit] Fleet dossier written to ${reportFile} MASTER_SHA256=${fleet.masterSha256}`);
      } else {
        fs.writeSync(1, JSON.stringify({ summary: fleet.summary, results: fleet.results.map(x => ({ target: x.target, type: x.type, summary: x.summary, leafHash: x.leafHash, error: x.error })) }, null, 2) + '\n');
      }
      process.exitCode = fleet.summary.foreignSyncCount > 0 ? 1 : (fleet.summary.errorCount === fleet.summary.total && fleet.summary.total > 0 ? 2 : 0);
      return;
    } catch (e) { console.error('fleet-audit failed: ' + e.message); process.exitCode = 2; return; }
  })();
} else {
console.error('Usage:\n  bharat-ist-audit now\n  bharat-ist-audit check <DD-MM-YYYY-HH:MM:SS|HH:MM:SS> [source]\n  bharat-ist-audit system-audit [--report dossier.html] [--no-network]\n  bharat-ist-audit fleet-audit --targets hosts.json --report fleet-dossier.html');
process.exitCode = 1;
}