'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { appendChainEntry, verifyChain, exportChain } = require('../lib/audit-chain');
const { enforce } = require('../lib/enforce');
const { runBenchmark, generateBenchmarkSvg, generateBenchmarkHtml } = require('../lib/benchmark');

test('Audit Chain: append, verify, tamper detection and export', () => {
  const testChainPath = path.join('.bharat-ist-audit', 'test-chain.jsonl');
  try { fs.unlinkSync(testChainPath); } catch (e) {}

  const e1 = appendChainEntry({ auditId: 'test-1', compliant: true }, { filePath: testChainPath });
  assert.equal(e1.seq, 0);
  assert.equal(e1.prevHash, '0'.repeat(64));
  assert.match(e1.entryHash, /^[0-9a-f]{64}$/);

  const e2 = appendChainEntry({ auditId: 'test-2', compliant: false }, { filePath: testChainPath });
  assert.equal(e2.seq, 1);
  assert.equal(e2.prevHash, e1.entryHash);

  // Verify valid chain
  const v1 = verifyChain(testChainPath);
  assert.equal(v1.valid, true);
  assert.equal(v1.totalEntries, 2);

  // Tamper with payload in file
  const raw = fs.readFileSync(testChainPath, 'utf8');
  const lines = raw.split('\n').filter(Boolean);
  const parsed0 = JSON.parse(lines[0]);
  parsed0.payload.compliant = false; // tamper
  lines[0] = JSON.stringify(parsed0);
  fs.writeFileSync(testChainPath, lines.join('\n') + '\n', 'utf8');

  const v2 = verifyChain(testChainPath);
  assert.equal(v2.valid, false);
  assert.ok(v2.errors.length > 0);

  // Test CSV export
  const csv = exportChain('csv', testChainPath);
  assert.ok(csv.includes('seq,timestampUtc'));

  try { fs.unlinkSync(testChainPath); } catch (e) {}
});

test('Enforce: dry-run diff and rollback', () => {
  const resDry = enforce({ daemon: 'chrony', apply: false, platform: 'linux' });
  assert.equal(resDry.success, true);
  assert.equal(resDry.action, 'dry-run');
  assert.ok(resDry.unifiedDiff.includes('proposed Bharat IST'));

  const resRollback = enforce({ daemon: 'chrony', rollback: true, apply: false });
  assert.equal(resRollback.success, true);
  assert.equal(resRollback.action, 'rollback');
});

test('Benchmark: calculations, SVG generation and HTML summary', () => {
  const mockHistory = [
    {
      timestampUtc: '2026-12-20T12:00:00.000Z',
      region: 'local',
      results: [
        { host: 'time.nplindia.org', medianOffsetMs: 4.2, jitterMs: 1.1, medianRttMs: 12.0, compliancePass: true },
        { host: 'pool.ntp.org', medianOffsetMs: 185.3, jitterMs: 14.2, medianRttMs: 45.0, compliancePass: true }
      ]
    }
  ];

  const svg = generateBenchmarkSvg(mockHistory);
  assert.ok(svg.includes('<svg'));
  assert.ok(svg.includes('CSIR-NPL'));

  const html = generateBenchmarkHtml(mockHistory);
  assert.equal(typeof html, 'string');
  assert.ok(html.includes('Empirical NTP Drift &amp; Jitter Benchmarking'));
  assert.ok(html.includes('time.nplindia.org'));
});
