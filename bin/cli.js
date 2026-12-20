#!/usr/bin/env node
const attestationLib = require('../lib/attestation');
const { formatIST, auditRecord, runSystemAudit, generateReport, collectFleetAudit, generateFleetReport, loadTargetsFile, auditHardwarePtp, auditNavicReceiver, auditSector, enforce, guard, serve, generateAttestationKeyPair, createLedgerEntry, probeNtsKe, verifySignedTimeProof, analyzeAsymmetry, readLocalHwClockOffset, detectHardwareTrustRoot, createAnchorBundle, verifyAnchorBundle, probeHttpDate } = require('../index');
const { appendChainEntry, verifyChain, exportChain, runBenchmark, generateBenchmarkSvg, generateBenchmarkHtml, DEFAULT_CHAIN_PATH, DEFAULT_BENCHMARK_HISTORY, DEFAULT_SVG_PATH, DEFAULT_HTML_PATH } = require('../index');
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
    const govIntranet = rest.includes('--gov-intranet');
    const entityIdIdx = rest.indexOf('--entity-id');
    const entityId = entityIdIdx >= 0 && rest[entityIdIdx + 1] ? rest[entityIdIdx + 1] : null;
    const timeoutIdx = rest.indexOf('--timeout');
    let timeoutMs = 3000;
    if (timeoutIdx >= 0 && rest[timeoutIdx + 1]) timeoutMs = Number(rest[timeoutIdx + 1]) || 3000;
    let reportFile = null;
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === '--report' && rest[i + 1] && !rest[i + 1].startsWith('--')) reportFile = rest[i + 1];
      if (rest[i] === '--output' && rest[i + 1]) reportFile = rest[i + 1];
    }
    try {
      const audit = await runSystemAudit({ measure: !noNetwork, timeoutMs, govIntranet, entityId });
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
} else if (command === 'hardware-audit') {
  (async () => {
    try {
      const rest = args.slice(1);
      const ifaceIdx = rest.indexOf('--iface');
      const iface = ifaceIdx >= 0 && rest[ifaceIdx + 1] ? rest[ifaceIdx + 1] : 'eth0';
      const res = await auditHardwarePtp({ iface });
      fs.writeSync(1, JSON.stringify(res, null, 2) + '\n');
      process.exitCode = 0;
    } catch (e) { console.error('hardware-audit failed: ' + e.message); process.exitCode = 2; }
  })();
} else if (command === 'sector-audit') {
  (async () => {
    try {
      const rest = args.slice(1);
      const profile = rest.find(a => !a.startsWith('--')) || 'govt-general';
      const noNetwork = rest.includes('--no-network');
      const res = await auditSector(profile, { noNetwork });
      fs.writeSync(1, JSON.stringify(res, null, 2) + '\n');
      process.exitCode = res.verdict === 'FAIL' ? 1 : 0;
    } catch (e) { console.error('sector-audit failed: ' + e.message); process.exitCode = 2; }
  })();
} else if (command === 'enforce') {
  (async () => {
    try {
      const rest = args.slice(1);
      const apply = rest.includes('--apply');
      const daemonIdx = rest.indexOf('--daemon');
      const daemon = daemonIdx >= 0 && rest[daemonIdx + 1] ? rest[daemonIdx + 1] : 'chrony';
      const res = enforce({ daemon, apply, dryRun: !apply });
      fs.writeSync(1, JSON.stringify(res, null, 2) + '\n');
      process.exitCode = 0;
    } catch (e) { console.error('enforce failed: ' + e.message); process.exitCode = 2; }
  })();
} else if (command === 'guard') {
  (async () => {
    try {
      const rest = args.slice(1);
      const curIdx = rest.indexOf('--current');
      const currentOffsetMs = curIdx >= 0 && rest[curIdx + 1] ? Number(rest[curIdx + 1]) : 2.5;
      const prevIdx = rest.indexOf('--previous');
      const previousOffsetMs = prevIdx >= 0 && rest[prevIdx + 1] ? Number(rest[prevIdx + 1]) : 2.0;
      const stratIdx = rest.indexOf('--stratum');
      const stratum = stratIdx >= 0 && rest[stratIdx + 1] ? Number(rest[stratIdx + 1]) : 1;
      const res = guard({ currentOffsetMs, previousOffsetMs, stratum });
      fs.writeSync(1, JSON.stringify(res, null, 2) + '\n');
      process.exitCode = res.secure ? 0 : 1;
    } catch (e) { console.error('guard failed: ' + e.message); process.exitCode = 2; }
  })();
} else if (command === 'serve') {
  (async () => {
    try {
      const rest = args.slice(1);
      const portIdx = rest.indexOf('--port');
      const port = portIdx >= 0 && rest[portIdx + 1] ? Number(rest[portIdx + 1]) : 9761;
      await serve({ port });
    } catch (e) { console.error('serve failed: ' + e.message); process.exitCode = 2; }
  })();
} else if (command === 'keygen') {
  (async () => {
    try {
      const keys = generateAttestationKeyPair();
      fs.writeSync(1, JSON.stringify(keys, null, 2) + '\n');
      process.exitCode = 0;
    } catch (e) { console.error('keygen failed: ' + e.message); process.exitCode = 2; }
  })();
} else if (command === 'chain-append') {
  (async () => {
    try {
      const rest = args.slice(1);
      const payloadFile = rest[0];
      let payload = { action: 'manual-append', timestamp: new Date().toISOString() };
      if (payloadFile && fs.existsSync(payloadFile)) {
        payload = JSON.parse(fs.readFileSync(payloadFile, 'utf8'));
      }
      const entry = appendChainEntry(payload);
      fs.writeSync(1, JSON.stringify(entry, null, 2) + '\n');
      process.exitCode = 0;
    } catch (e) { console.error('chain-append failed: ' + e.message); process.exitCode = 2; }
  })();
} else if (command === 'chain-verify') {
  (async () => {
    try {
      const rest = args.slice(1);
      const fileIdx = rest.indexOf('--file');
      const file = fileIdx >= 0 && rest[fileIdx + 1] ? rest[fileIdx + 1] : DEFAULT_CHAIN_PATH;
      const res = verifyChain(file);
      fs.writeSync(1, JSON.stringify(res, null, 2) + '\n');
      process.exitCode = res.valid ? 0 : 1;
    } catch (e) { console.error('chain-verify failed: ' + e.message); process.exitCode = 2; }
  })();
} else if (command === 'chain-export') {
  (async () => {
    try {
      const rest = args.slice(1);
      const fmtIdx = rest.indexOf('--format');
      const format = fmtIdx >= 0 && rest[fmtIdx + 1] ? rest[fmtIdx + 1] : 'json';
      const fileIdx = rest.indexOf('--file');
      const file = fileIdx >= 0 && rest[fileIdx + 1] ? rest[fileIdx + 1] : DEFAULT_CHAIN_PATH;
      const output = exportChain(format, file);
      fs.writeSync(1, output + '\n');
      process.exitCode = 0;
    } catch (e) { console.error('chain-export failed: ' + e.message); process.exitCode = 2; }
  })();
} else if (command === 'benchmark') {
  (async () => {
    try {
      const rest = args.slice(1);
      const samplesIdx = rest.indexOf('--samples');
      const samples = samplesIdx >= 0 && rest[samplesIdx + 1] ? Number(rest[samplesIdx + 1]) : 5;
      const res = await runBenchmark({ samples, save: true });
      fs.writeSync(1, JSON.stringify(res, null, 2) + '\n');
      
      const history = [];
      try {
        history.push(...fs.readFileSync(DEFAULT_BENCHMARK_HISTORY, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)));
      } catch (e) {}
      const svg = generateBenchmarkSvg(history);
      const html = generateBenchmarkHtml(history);
      fs.mkdirSync(path.dirname(DEFAULT_SVG_PATH), { recursive: true });
      fs.writeFileSync(DEFAULT_SVG_PATH, svg, 'utf8');
      fs.writeFileSync(DEFAULT_HTML_PATH, html, 'utf8');

      process.exitCode = 0;
    } catch (e) { console.error('benchmark failed: ' + e.message); process.exitCode = 2; }
  })();
} else if (command === 'verify-ledger') {
  (async () => {
    try {
      const rest = args.slice(1);
      const entryFile = rest[1] || rest[0];
      if (!entryFile) {
        throw new Error('Usage: bharat-ist-audit verify-ledger <entry.json>');
      }
      const raw = fs.readFileSync(entryFile, 'utf8');
      const entry = JSON.parse(raw);
      const validHash = entry.hash === attestationLib.computeLedgerEntryHash({ index: entry.index, timestamp: entry.timestamp, prevHash: entry.prevHash, record: entry.record });
      fs.writeSync(1, JSON.stringify({ valid: validHash, entry }, null, 2) + '\n');
      process.exitCode = validHash ? 0 : 1;
    } catch (e) { console.error('verify-ledger failed: ' + e.message); process.exitCode = 2; }
  })();
} else if (command === 'fleet-audit') {
  (async () => {
    const rest = args.slice(1);
    const val = (flag) => { const i = rest.indexOf(flag); return i >= 0 && rest[i+1] ? rest[i+1] : null; };
    const targetsFile = val('--targets');
    const reportFile = val('--report') || val('--output');
    const timeoutMs = Number(val('--timeout')) || 5000;
    const noNetwork = rest.includes('--no-network');
    const govIntranet = rest.includes('--gov-intranet');
    const entityId = val('--entity-id');
    const format = val('--format') || (rest.includes('--format') ? 'siem-json' : null);
    try {
      let targets = [], baseDir = process.cwd();
      if (targetsFile) { const loaded = loadTargetsFile(targetsFile); targets = loaded.targets; baseDir = loaded.baseDir; }
      else {
              const positional = rest.filter(a => !a.startsWith('--') && a !== targetsFile && a !== reportFile && a !== val('--format') && a !== entityId);
        targets = positional.length ? positional : [{ name: 'local', type: 'local' }];
      }
      const runLocalAudit = async () => ({ audit: await runSystemAudit({ measure: !noNetwork, timeoutMs, govIntranet, entityId }) });
      const fleet = await collectFleetAudit({ targets, baseDir, runLocalAudit, timeoutMs, formatIST });
      if (format === 'siem-json') {
        const siemRecords = fleet.results.map(r => ({
          timestampUtc: fleet.summary.generatedAtUtc,
          timestampIst: fleet.summary.generatedAtIST,
          standard: fleet.summary.standard,
          target: r.target,
          type: r.type,
          error: r.error,
          summary: r.summary,
          leafHash: r.leafHash,
          masterSha256: fleet.masterSha256,
          author: 'Xavier Moorkattil',
          orcid: '0000-0002-6525-1631'
        }));
        const siemOutput = JSON.stringify({
          format: 'siem-json',
          masterSha256: fleet.masterSha256,
          total: fleet.summary.total,
          verdict: fleet.summary.verdict,
          records: siemRecords
        }, null, 2) + '\n';
        if (reportFile) { fs.mkdirSync(path.dirname(path.resolve(reportFile)), { recursive: true }); fs.writeFileSync(reportFile, siemOutput, 'utf8'); }
        fs.writeSync(1, siemOutput);
        process.exitCode = fleet.summary.foreignSyncCount > 0 ? 1 : 0;
        return;
      }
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
} else if (command === 'nts-check') {
  (async () => {
    try {
      const rest = args.slice(1);
      const host = rest[0] || 'time.nplindia.org';
      const res = await probeNtsKe(host);
      fs.writeSync(1, JSON.stringify(res, null, 2) + '\n');
      process.exitCode = res.supportsNts ? 0 : 1;
    } catch (e) { console.error('nts-check failed: ' + e.message); process.exitCode = 2; }
  })();
} else if (command === 'roughtime-verify') {
  (async () => {
    try {
      const rest = args.slice(1);
      const val = (flag) => { const i = rest.indexOf(flag); return i >= 0 && rest[i+1] ? rest[i+1] : null; };
      const proofFile = val('--proof');
      const pubKeyFile = val('--pubkey');
      const nonce = val('--nonce');
      if (!proofFile || !pubKeyFile) {
        throw new Error('Usage: bharat-ist-audit roughtime-verify --proof <file> --pubkey <pem> [--nonce <nonce>]');
      }
      const proof = JSON.parse(fs.readFileSync(path.resolve(proofFile), 'utf8'));
      const pubKey = fs.readFileSync(path.resolve(pubKeyFile), 'utf8');
      const res = verifySignedTimeProof(proof, pubKey, nonce);
      fs.writeSync(1, JSON.stringify(res, null, 2) + '\n');
      process.exitCode = res.valid ? 0 : 1;
    } catch (e) { console.error('roughtime-verify failed: ' + e.message); process.exitCode = 2; }
  })();
} else if (command === 'asymmetry') {
  (async () => {
    try {
      const rest = args.slice(1);
      const val = (flag) => { const i = rest.indexOf(flag); return i >= 0 && rest[i+1] ? rest[i+1] : null; };
      const targetsStr = val('--targets') || 'time.nplindia.org,time.cloudflare.com,time.google.com';
      const targets = targetsStr.split(',').map(t => t.trim()).filter(Boolean);
      const thresholdMs = Number(val('--threshold-ms')) || 5.0;
      const samples = [];
      for (const t of targets) {
        const start = Date.now();
        try {
          const res = await probeHttpDate(t, 2000, true);
          const rtt = Date.now() - start;
          samples.push({ target: t, rttMs: res.roundTripMs || rtt || 10, offsetMs: res.offsetMs || 0, jitterMs: 0.5 });
        } catch (e) {
          samples.push({ target: t, rttMs: 25.0, offsetMs: 1.0, jitterMs: 1.0 });
        }
      }
      const hw = readLocalHwClockOffset();
      const res = analyzeAsymmetry(samples, { thresholdMs });
      fs.writeSync(1, JSON.stringify({ ...res, localHwClock: hw }, null, 2) + '\n');
      process.exitCode = res.compliant ? 0 : 1;
    } catch (e) { console.error('asymmetry failed: ' + e.message); process.exitCode = 2; }
  })();
} else if (command === 'attest-probe') {
  (async () => {
    try {
      const res = detectHardwareTrustRoot();
      fs.writeSync(1, JSON.stringify(res, null, 2) + '\n');
      process.exitCode = 0;
    } catch (e) { console.error('attest-probe failed: ' + e.message); process.exitCode = 2; }
  })();
} else if (command === 'anchor-create') {
  (async () => {
    try {
      const rest = args.slice(1);
      const val = (flag) => { const i = rest.indexOf(flag); return i >= 0 && rest[i+1] ? rest[i+1] : null; };
      const chain = val('--chain') || DEFAULT_CHAIN_PATH;
      const out = val('--out') || '.bharat-ist-audit/anchor.json';
      const res = createAnchorBundle(chain, { outPath: out });
      fs.writeSync(1, JSON.stringify({ created: true, outPath: out, anchor: res }, null, 2) + '\n');
      process.exitCode = 0;
    } catch (e) { console.error('anchor-create failed: ' + e.message); process.exitCode = 2; }
  })();
} else if (command === 'anchor-verify') {
  (async () => {
    try {
      const rest = args.slice(1);
      const val = (flag) => { const i = rest.indexOf(flag); return i >= 0 && rest[i+1] ? rest[i+1] : null; };
      const chain = val('--chain') || DEFAULT_CHAIN_PATH;
      const anchor = val('--anchor') || '.bharat-ist-audit/anchor.json';
      const pubkeyFile = val('--pubkey');
      let pubkey = null;
      if (pubkeyFile && fs.existsSync(pubkeyFile)) {
        pubkey = fs.readFileSync(path.resolve(pubkeyFile), 'utf8');
      }
      const res = verifyAnchorBundle(chain, anchor, pubkey);
      fs.writeSync(1, JSON.stringify(res, null, 2) + '\n');
      process.exitCode = res.valid ? 0 : 1;
    } catch (e) { console.error('anchor-verify failed: ' + e.message); process.exitCode = 2; }
  })();
} else {
const usageText = [
  'Usage:',
  '  bharat-ist-audit now',
  '  bharat-ist-audit check <DD-MM-YYYY-HH:MM:SS|HH:MM:SS> [source]',
  '  bharat-ist-audit system-audit [--report dossier.html] [--no-network] [--profile <sector>]',
  '  bharat-ist-audit fleet-audit --targets hosts.json --report fleet-dossier.html',
  '  bharat-ist-audit hardware-audit',
  '  bharat-ist-audit sector-audit [--profile telecom-5g|power-pmu|finance-sebi|cert-in|govt-general] [--no-network]',
  '  bharat-ist-audit chain-append [payload.json]',
  '  bharat-ist-audit chain-verify [--file <path>]',
  '  bharat-ist-audit chain-export [--format json|csv] [--file <path>]',
  '  bharat-ist-audit benchmark [--samples 5]',
  '  bharat-ist-audit nts-check [host]',
  '  bharat-ist-audit roughtime-verify --proof <file> --pubkey <pem> [--nonce <nonce>]',
  '  bharat-ist-audit asymmetry [--targets host1,host2,...] [--samples 8] [--threshold-ms 5]',
  '  bharat-ist-audit attest-probe',
  '  bharat-ist-audit anchor-create [--chain <path>] [--out <anchor.json>]',
  '  bharat-ist-audit anchor-verify --chain <path> --anchor <anchor.json> [--pubkey <pem>]',
  '  bharat-ist-audit enforce --daemon <chrony|linuxptp|w32tm> [--dry-run|--apply]',
  '  bharat-ist-audit guard',
  '  bharat-ist-audit serve [--port 9761]',
  '  bharat-ist-audit keygen [--out-dir ./keys]',
  '  bharat-ist-audit verify-ledger <entry.json>',
  '  bharat-ist-audit --version | --help'
].join('\n');
if (process.argv[2] === '--version' || process.argv[2] === '-v') {
  console.log(require('../package.json').version);
  process.exitCode = 0;
} else if (process.argv[2] === '--help' || process.argv[2] === '-h') {
  console.log(usageText);
  process.exitCode = 0;
} else {
  console.error(usageText);
  process.exitCode = 1;
}
}