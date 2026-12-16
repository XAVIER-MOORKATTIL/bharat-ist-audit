'use strict';

const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const {
  enforce,
  generateEnforcerConfig,
  guard,
  serve,
  createControlPlaneServer,
  renderPrometheusMetrics,
  renderControlPlaneHtml,
  auditSector,
  evaluateSectorCompliance,
  auditHardwarePtp,
  auditNavicReceiver,
  generateAttestationKeyPair,
  signAuditBundle,
  verifyAuditBundle,
  createLedgerEntry,
  computeLedgerEntryHash,
  VERSION
} = require('../index');

test('v3.0.1 version and metadata exports', () => {
  assert.strictEqual(VERSION, '3.0.1');
  assert.strictEqual(typeof enforce, 'function');
  assert.strictEqual(typeof generateEnforcerConfig, 'function');
  assert.strictEqual(typeof guard, 'function');
  assert.strictEqual(typeof serve, 'function');
  assert.strictEqual(typeof createControlPlaneServer, 'function');
  assert.strictEqual(typeof auditSector, 'function');
  assert.strictEqual(typeof evaluateSectorCompliance, 'function');
  assert.strictEqual(typeof auditHardwarePtp, 'function');
  assert.strictEqual(typeof auditNavicReceiver, 'function');
  assert.strictEqual(typeof generateAttestationKeyPair, 'function');
});

test('enforcer generates chrony, linuxptp and w32tm configs', () => {
  const chronyRes = generateEnforcerConfig({ daemon: 'chrony' });
  assert.strictEqual(chronyRes.daemon, 'chrony');
  assert.ok(chronyRes.config.includes('time.nplindia.org'));
  assert.ok(chronyRes.config.includes('samay1.nic.in'));

  const ptpRes = generateEnforcerConfig({ daemon: 'linuxptp' });
  assert.strictEqual(ptpRes.daemon, 'linuxptp');
  assert.ok(ptpRes.config.includes('clockClass'));

  const winRes = generateEnforcerConfig({ daemon: 'w32tm' });
  assert.strictEqual(winRes.daemon, 'w32tm');
  assert.ok(winRes.config.includes('w32tm /config'));

  const dry = enforce({ daemon: 'chrony', dryRun: true });
  assert.strictEqual(dry.dryRun, true);
  assert.strictEqual(dry.applied, false);
});

test('guard clock jump and stratum anti-spoofing monitor', () => {
  const normal = guard({ currentOffsetMs: 2.1, previousOffsetMs: 2.0, stratum: 1 });
  assert.strictEqual(normal.secure, true);
  assert.strictEqual(normal.jumpDetected, false);
  assert.strictEqual(normal.stratumSpoofed, false);

  const jump = guard({ currentOffsetMs: 1500, previousOffsetMs: 2.0, stratum: 1 });
  assert.strictEqual(jump.secure, false);
  assert.strictEqual(jump.jumpDetected, true);

  const stratum = guard({ currentOffsetMs: 2.0, previousOffsetMs: 2.0, stratum: 3 });
  assert.strictEqual(stratum.secure, false);
  assert.strictEqual(stratum.stratumSpoofed, true);
});

test('sector compliance evaluation for telecommunications, power, and finance', () => {
  const telecom = evaluateSectorCompliance('telecom-5g', { offsetNs: 500, timestampingTier: 'PTP_HARDWARE_NIC' });
  assert.strictEqual(telecom.verdict, 'PASS');

  const power = evaluateSectorCompliance('power-pmu', { offsetNs: 500, navicReceiver: { navicLocked: true, ppsLocked: true } });
  assert.strictEqual(power.verdict, 'PASS');

  const financeFail = evaluateSectorCompliance('finance-sebi', { foreignSyncDetected: true, offsetNs: 500 });
  assert.strictEqual(financeFail.verdict, 'FAIL');
  assert.ok(financeFail.gapAnalysis.some(g => g.includes('foreign NTP')));
});

test('attestation keypair, signing, verification and Rule 10 ledger entry', () => {
  const keys = generateAttestationKeyPair();
  assert.ok(keys.publicKey);
  assert.ok(keys.privateKey);

  const bundle = { test: 'G.S.R. 761(E)', timestamp: '16-12-2026-12:00:00' };
  const signed = signAuditBundle(bundle, keys.privateKey);
  assert.ok(signed.signature);

  const verified = verifyAuditBundle(bundle, signed.signature, keys.publicKey);
  assert.strictEqual(verified, true);

  const entry = createLedgerEntry({ index: 1, timestamp: new Date().toISOString(), record: bundle, privateKey: keys.privateKey });
  assert.strictEqual(entry.index, 1);
  assert.ok(entry.hash);
  assert.ok(entry.signature);

  const hashMatch = entry.hash === computeLedgerEntryHash({ index: entry.index, timestamp: entry.timestamp, prevHash: entry.prevHash, record: entry.record });
  assert.strictEqual(hashMatch, true);
});

test('control plane HTTP server serves metrics, audit API and dashboard', async () => {
  const server = createControlPlaneServer({
    auditFn: async () => ({
      verdict: 'indian',
      foreignSyncDetected: false,
      offsetMs: 1.5,
      stratum: 1,
      peers: [{ host: 'time.nplindia.org', classification: 'indian' }]
    })
  });

  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;

  try {
    const metricsRes = await new Promise((resolve) => {
      http.get(`http://localhost:${port}/metrics`, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, data }));
      });
    });
    assert.strictEqual(metricsRes.statusCode, 200);
    assert.ok(metricsRes.data.includes('bharat_ist_offset_ms'));

    const apiRes = await new Promise((resolve) => {
      http.get(`http://localhost:${port}/api/v1/audit`, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, data }));
      });
    });
    assert.strictEqual(apiRes.statusCode, 200);
    assert.ok(apiRes.headers['x-ist-signature']);
    assert.ok(apiRes.headers['x-ist-compliance-receipt']);
    const parsedApi = JSON.parse(apiRes.data);
    assert.ok(parsedApi.audit);

    const dashRes = await new Promise((resolve) => {
      http.get(`http://localhost:${port}/`, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, data }));
      });
    });
    assert.strictEqual(dashRes.statusCode, 200);
    assert.ok(dashRes.data.includes('Sovereign Timing Control Plane'));
    assert.ok(dashRes.data.includes('25 Feb 2027'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
