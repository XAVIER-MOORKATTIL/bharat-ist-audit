'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { measureOffsetAgainstNpl, SOVEREIGN_INTRANET_ENDPOINTS } = require('../lib/ntp');
const { runSystemAudit } = require('../lib/system-audit');
const { generateReport } = require('../index');

test('SOVEREIGN_INTRANET_ENDPOINTS contains CSIR-NPL, NIC, and 5 RRSL servers', () => {
  assert.ok(SOVEREIGN_INTRANET_ENDPOINTS.includes('time.nplindia.org'));
  assert.ok(SOVEREIGN_INTRANET_ENDPOINTS.includes('time.nplindia.in'));
  assert.ok(SOVEREIGN_INTRANET_ENDPOINTS.includes('ntp.nic.in'));
  assert.ok(SOVEREIGN_INTRANET_ENDPOINTS.includes('rrsl.bengaluru.gov.in'));
  assert.ok(SOVEREIGN_INTRANET_ENDPOINTS.includes('rrsl.bhopal.gov.in'));
  assert.ok(SOVEREIGN_INTRANET_ENDPOINTS.includes('rrsl.bhubaneswar.gov.in'));
  assert.ok(SOVEREIGN_INTRANET_ENDPOINTS.includes('rrsl.faridabad.gov.in'));
  assert.ok(SOVEREIGN_INTRANET_ENDPOINTS.includes('rrsl.ahmedabad.gov.in'));
});

test('measureOffsetAgainstNpl with govIntranet=true blocks non-sovereign hosts', async () => {
  const res = await measureOffsetAgainstNpl({ host: 'time.windows.com', govIntranet: true });
  assert.equal(res.success, false);
  assert.ok(res.error.includes('--gov-intranet enabled'));
});

test('measureOffsetAgainstNpl with govIntranet=true allows approved sovereign host', async () => {
  const res = await measureOffsetAgainstNpl({ host: 'ntp.nic.in', timeoutMs: 100, govIntranet: true });
  assert.ok(res.error == null || !res.error.includes('--gov-intranet enabled'));
});

test('runSystemAudit includes govIntranet and entityId metadata', async () => {
  const audit = await runSystemAudit({ measure: false, govIntranet: true, entityId: 'GOV-TEST-99' });
  assert.equal(audit.govIntranet, true);
  assert.equal(audit.entityId, 'GOV-TEST-99');
});

test('generateReport with govIntranet and entityId renders Institutional Inspection Header and ORCID attribution', async () => {
  const audit = await runSystemAudit({ measure: false, govIntranet: true, entityId: 'GOV-NIC-01' });
  const rep = await generateReport({ audit });
  assert.ok(rep.html.includes('Institutional & Government Adaptation Profile (v2.1.4)'));
  assert.ok(rep.html.includes('GOV-NIC-01'));
  assert.ok(rep.html.includes('0000-0002-6525-1631'));
  assert.equal(rep.receipt.entityId, 'GOV-NIC-01');
  assert.equal(rep.receipt.govIntranet, true);
});

test('CLI fleet-audit --format siem-json outputs deterministic SIEM records and master hash', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'siemcli-'));
  const targets = path.join(dir, 'hosts.json');
  fs.writeFileSync(targets, JSON.stringify([{ name: 'local-node', type: 'local' }]));
  const cli = path.join(__dirname, '..', 'bin', 'cli.js');
  const r = spawnSync(process.execPath, [cli, 'fleet-audit', '--targets', targets, '--format', 'siem-json', '--gov-intranet', '--entity-id', 'GOV-SIEM-07'], { encoding: 'utf8', timeout: 20000 });
  assert.ok([0, 1].includes(r.status), 'stderr ' + r.stderr + ' stdout ' + r.stdout);
  const json = JSON.parse(r.stdout);
  assert.equal(json.format, 'siem-json');
  assert.ok(json.masterSha256);
  assert.equal(json.records.length, 1);
  assert.equal(json.records[0].target, 'local-node');
  assert.equal(json.records[0].orcid, '0000-0002-6525-1631');
});
