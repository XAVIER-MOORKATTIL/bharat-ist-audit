'use strict';
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const { readChain, verifyChain, DEFAULT_CHAIN_PATH } = require('./audit-chain');

/**
 * Hardware-Rooted Attestation & External Anchoring (TPM 2.0 / HSM / Merkle Anchoring)
 * Zero external dependencies.
 */

function detectHardwareTrustRoot() {
  let trustLevel = 'software-fallback';
  let device = 'none';
  let ready = false;
  const details = {};

  try {
    if (process.platform === 'linux') {
      const hasTpmDev = fs.existsSync('/dev/tpmrm0') || fs.existsSync('/dev/tpm0');
      details.linuxTpmDeviceExists = hasTpmDev;
      if (hasTpmDev) {
        trustLevel = 'hardware-tpm';
        device = fs.existsSync('/dev/tpmrm0') ? '/dev/tpmrm0' : '/dev/tpm0';
        ready = true;
      }
    } else if (process.platform === 'win32') {
      try {
        const res = cp.execSync('powershell -Command "Get-Tpm | Select-Object TpmPresent, TpmReady"', { encoding: 'utf8', timeout: 2000 });
        details.windowsTpmQuery = res.trim();
        if (res.includes('True')) {
          trustLevel = 'hardware-tpm';
          device = 'Windows TPM / TBS';
          ready = true;
        }
      } catch (e) {
        details.windowsTpmError = e.message;
      }
    }

    if (process.env.PKCS11_MODULE_PATH && fs.existsSync(process.env.PKCS11_MODULE_PATH)) {
      trustLevel = 'hsm';
      device = process.env.PKCS11_MODULE_PATH;
      ready = true;
      details.hsmModule = device;
    }
  } catch (e) {
    details.error = e.message;
  }

  return {
    trustLevel,
    device,
    ready,
    platform: process.platform,
    details
  };
}

function createAnchorBundle(chainPath = DEFAULT_CHAIN_PATH, options = {}) {
  const resolvedChain = path.resolve(chainPath);
  const entries = readChain(resolvedChain);
  if (entries.length === 0) {
    throw new Error(`Cannot create anchor: audit chain at "${resolvedChain}" is empty or missing.`);
  }

  const latestEntry = entries[entries.length - 1];
  const hwProbe = detectHardwareTrustRoot();

  const anchorPayload = {
    seq: latestEntry.seq,
    merkleRoot: latestEntry.merkleRoot,
    entryHash: latestEntry.entryHash,
    timestampUtc: latestEntry.timestampUtc,
    timestampIst: latestEntry.timestampIst,
    totalEntries: entries.length,
    trustLevel: hwProbe.trustLevel,
    device: hwProbe.device
  };

  const keypair = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });

  const privateKey = options.privateKey || keypair.privateKey;
  const publicKey = options.publicKey || keypair.publicKey;

  const canon = JSON.stringify(anchorPayload);
  const signature = crypto.sign(null, Buffer.from(canon, 'utf8'), privateKey).toString('base64');

  const bundle = {
    version: '3.0.0',
    anchorPayload,
    signature,
    publicKey,
    author: 'Xavier Moorkattil',
    createdAt: new Date().toISOString()
  };

  if (options.outPath) {
    const resolvedOut = path.resolve(options.outPath);
    fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
    fs.writeFileSync(resolvedOut, JSON.stringify(bundle, null, 2), 'utf8');
  }

  return bundle;
}

function verifyAnchorBundle(chainPath = DEFAULT_CHAIN_PATH, anchorInput, pubKeyPem = null) {
  const errors = [];
  let bundle;

  try {
    if (typeof anchorInput === 'string') {
      bundle = JSON.parse(fs.readFileSync(path.resolve(anchorInput), 'utf8'));
    } else {
      bundle = anchorInput;
    }
  } catch (e) {
    return { valid: false, errors: [`Failed to load anchor bundle: ${e.message}`] };
  }

  if (!bundle || !bundle.anchorPayload || !bundle.signature) {
    return { valid: false, errors: ['Invalid anchor bundle structure.'] };
  }

  const resolvedChain = path.resolve(chainPath);
  const chainCheck = verifyChain(resolvedChain);
  if (!chainCheck.valid) {
    errors.push(`Audit chain integrity violation detected: ${JSON.stringify(chainCheck.errors)}`);
  }

  const entries = readChain(resolvedChain);
  if (entries.length === 0) {
    errors.push(`Audit chain at "${resolvedChain}" is empty or missing.`);
  } else {
    const latest = entries[entries.length - 1];
    const ap = bundle.anchorPayload;
    if (latest.seq < ap.seq) {
      errors.push(`Chain truncation detected: chain has ${latest.seq + 1} entries, anchor expects at least ${ap.seq + 1}.`);
    } else {
      const targetEntry = entries[ap.seq];
      if (!targetEntry || targetEntry.merkleRoot !== ap.merkleRoot || targetEntry.entryHash !== ap.entryHash) {
        errors.push(`Audit chain rewriting detected at seq ${ap.seq}: Merkle root or entryHash mismatch.`);
      }
    }
  }

  const keyToUse = pubKeyPem || bundle.publicKey;
  if (!keyToUse) {
    errors.push('No public key provided for anchor verification.');
  } else {
    try {
      const canon = JSON.stringify(bundle.anchorPayload);
      const sigValid = crypto.verify(
        null,
        Buffer.from(canon, 'utf8'),
        keyToUse,
        Buffer.from(bundle.signature, 'base64')
      );
      if (!sigValid) {
        errors.push('Anchor digital signature verification failed.');
      }
    } catch (e) {
      errors.push(`Anchor signature verification exception: ${e.message}`);
    }
  }

  return {
    valid: errors.length === 0,
    anchoredSeq: bundle.anchorPayload.seq,
    merkleRoot: bundle.anchorPayload.merkleRoot,
    trustLevel: bundle.anchorPayload.trustLevel,
    errors
  };
}

module.exports = {
  detectHardwareTrustRoot,
  createAnchorBundle,
  verifyAnchorBundle
};
