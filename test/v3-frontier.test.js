'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  encodeNtsKeRecord,
  decodeNtsKeRecords,
  generateRoughtimeKeyPair,
  createSignedTimeProof,
  verifySignedTimeProof
} = require('../lib/nts-roughtime');

const { analyzeAsymmetry, readLocalHwClockOffset } = require('../lib/asymmetry');
const { detectHardwareTrustRoot, createAnchorBundle, verifyAnchorBundle } = require('../lib/hw-attest');
const { appendChainEntry } = require('../lib/audit-chain');

test('Pillar 1: NTS-KE Binary Records & Ed25519 Roughtime Signed Proofs', () => {
  // Test NTS-KE record encoding & decoding
  const rec = encodeNtsKeRecord(2, 15);
  assert.equal(rec.length, 6); // 4 bytes header + 2 bytes value
  const decoded = decodeNtsKeRecords(rec);
  assert.equal(decoded.length, 1);
  assert.equal(decoded[0].type, 2);
  assert.equal(decoded[0].value.readUInt16BE(0), 15);

  // Test Roughtime Keypair & Proof creation / verification
  const kp = generateRoughtimeKeyPair();
  assert.ok(kp.publicKey.includes('PUBLIC KEY'));
  assert.ok(kp.privateKey.includes('PRIVATE KEY'));

  const payload = {
    serverIdentity: 'time.nplindia.org',
    utcTimestampMs: Date.now(),
    radiusUncertaintyMs: 2.5,
    clientNonce: 'nonce-123456',
    merkleRoot: 'a'.repeat(64)
  };

  const proof = createSignedTimeProof(payload, kp.privateKey);
  assert.equal(proof.algorithm, 'Ed25519');
  assert.ok(proof.signature);

  // Valid verification
  const v1 = verifySignedTimeProof(proof, kp.publicKey, 'nonce-123456');
  assert.equal(v1.valid, true);
  assert.equal(v1.serverIdentity, 'time.nplindia.org');

  // Nonce replay rejection
  const v2 = verifySignedTimeProof(proof, kp.publicKey, 'wrong-nonce');
  assert.equal(v2.valid, false);
  assert.ok(v2.errors.some(e => e.includes('Nonce replay mismatch')));

  // Tampered timestamp rejection
  const tamperedProof = { ...proof, utcTimestampMs: proof.utcTimestampMs + 10000 };
  const v3 = verifySignedTimeProof(tamperedProof, kp.publicKey, 'nonce-123456');
  assert.equal(v3.valid, false);
  assert.ok(v3.errors.some(e => e.includes('Ed25519 signature verification failed')));
});

test('Pillar 2: Asymmetric Network Delay Compensation & Error Bounds', () => {
  const samples = [
    { target: 'time.nplindia.org', rttMs: 10.0, offsetMs: 0.5, jitterMs: 0.2 },
    { target: 'time.cloudflare.com', rttMs: 30.0, offsetMs: 3.5, jitterMs: 1.5 },
    { target: 'time.google.com', rttMs: 50.0, offsetMs: 8.0, jitterMs: 2.0 }
  ];

  const res = analyzeAsymmetry(samples, { thresholdMs: 5.0 });
  assert.equal(res.rttMinMs, 10.0);
  assert.ok(res.maxErrorBoundMs > 0);
  assert.equal(typeof res.asymmetryAlert, 'boolean');

  // Test high asymmetry threshold triggering alert
  const resStrict = analyzeAsymmetry(samples, { thresholdMs: 1.0 });
  assert.equal(resStrict.asymmetryAlert, true);
  assert.ok(resStrict.errors.length > 0);

  // Test local hardware clock fallback helper
  const hw = readLocalHwClockOffset();
  assert.ok(hw);
  assert.equal(typeof hw.hardwareAvailable, 'boolean');
});

test('Pillar 3: Hardware Trust Probe, Merkle Root Anchoring & Tamper Detection', () => {
  const probe = detectHardwareTrustRoot();
  assert.ok(probe);
  assert.ok(['hardware-tpm', 'hsm', 'software-fallback'].includes(probe.trustLevel));

  const testChainPath = path.join('.bharat-ist-audit', 'test-anchor-chain.jsonl');
  const testAnchorPath = path.join('.bharat-ist-audit', 'test-anchor.json');
  try { fs.unlinkSync(testChainPath); } catch (e) {}
  try { fs.unlinkSync(testAnchorPath); } catch (e) {}

  // Append entry to chain
  appendChainEntry({ test: 'anchor-data' }, { filePath: testChainPath });

  // Create anchor bundle
  const kp = generateRoughtimeKeyPair();
  const bundle = createAnchorBundle(testChainPath, {
    outPath: testAnchorPath,
    privateKey: kp.privateKey,
    publicKey: kp.publicKey
  });

  assert.equal(bundle.anchorPayload.seq, 0);
  assert.ok(bundle.signature);

  // Verify valid anchor
  const v1 = verifyAnchorBundle(testChainPath, testAnchorPath, kp.publicKey);
  assert.equal(v1.valid, true);

  // Tamper with audit chain post-anchor (rewrite entry)
  const raw = fs.readFileSync(testChainPath, 'utf8');
  const lines = raw.split('\n').filter(Boolean);
  const parsed = JSON.parse(lines[0]);
  parsed.payload.test = 'tampered-data';
  lines[0] = JSON.stringify(parsed);
  fs.writeFileSync(testChainPath, lines.join('\n') + '\n', 'utf8');

  // Verify anchor after chain tampering -> should fail
  const v2 = verifyAnchorBundle(testChainPath, testAnchorPath, kp.publicKey);
  assert.equal(v2.valid, false);
  assert.ok(v2.errors.some(e => e.includes('Merkle root or entryHash mismatch') || e.includes('verification failed') || e.includes('integrity violation')));

  try { fs.unlinkSync(testChainPath); } catch (e) {}
  try { fs.unlinkSync(testAnchorPath); } catch (e) {}
});
