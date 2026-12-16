'use strict';

/**
 * lib/attestation.js — Sovereign Attestation, Ed25519 Cryptographic Bundles & Rule 10 Ledger
 * G.S.R. 761(E) Statutory Audit Engine
 * Zero external dependencies.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const GENESIS_HASH = '0'.repeat(64);

/**
 * Deterministic JSON stringify with recursively sorted object keys.
 */
function canonicalStringify(obj) {
  if (obj === null || typeof obj !== 'object') {
    return JSON.stringify(obj);
  }
  if (Array.isArray(obj)) {
    return '[' + obj.map(canonicalStringify).join(',') + ']';
  }
  const keys = Object.keys(obj).sort();
  const entries = keys.map(k => JSON.stringify(k) + ':' + canonicalStringify(obj[k]));
  return '{' + entries.join(',') + '}';
}

/**
 * Generate Ed25519 keypair for statutory audit signing.
 */
function generateAttestationKeyPair(options = {}) {
  const format = options.format || 'pem';
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format },
    privateKeyEncoding: { type: 'pkcs8', format }
  });
  return { publicKey, privateKey };
}

/**
 * Sign an audit bundle using an Ed25519 private key.
 */
function signAuditBundle(bundle, privateKeyPem) {
  if (!bundle) throw new Error('Cannot sign null or undefined bundle');
  if (!privateKeyPem) throw new Error('Private key is required for signing');

  const canonical = typeof bundle === 'string' ? bundle : canonicalStringify(bundle);
  const signature = crypto.sign(null, Buffer.from(canonical, 'utf8'), privateKeyPem).toString('hex');

  return {
    canonical,
    signature,
    algorithm: 'Ed25519'
  };
}

/**
 * Verify an Ed25519 signature over an audit bundle.
 */
function verifyAuditBundle(bundle, signature, publicKeyPem) {
  if (!bundle || !signature || !publicKeyPem) return false;
  try {
    const canonical = typeof bundle === 'string' ? bundle : canonicalStringify(bundle);
    const sigBuf = Buffer.isBuffer(signature) ? signature : Buffer.from(signature, 'hex');
    return crypto.verify(null, Buffer.from(canonical, 'utf8'), publicKeyPem, sigBuf);
  } catch {
    return false;
  }
}

/**
 * Compute SHA-256 hash for a Rule 10 ledger entry.
 */
function computeLedgerEntryHash({ index, timestamp, prevHash, record }) {
  const payload = `${index}:${timestamp}:${prevHash}:${canonicalStringify(record)}`;
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex');
}

/**
 * Create a single Rule 10 ledger entry.
 */
function createLedgerEntry({ index = 0, timestamp, prevHash = GENESIS_HASH, record = {}, privateKey } = {}) {
  const ts = timestamp || new Date().toISOString();
  const hash = computeLedgerEntryHash({ index, timestamp: ts, prevHash, record });
  const entry = {
    index,
    timestamp: ts,
    prevHash,
    record,
    hash
  };

  if (privateKey) {
    const sigRes = signAuditBundle(entry.hash, privateKey);
    entry.signature = sigRes.signature;
    entry.algorithm = 'Ed25519';
  }

  return entry;
}

module.exports = {
  GENESIS_HASH,
  canonicalStringify,
  generateAttestationKeyPair,
  signAuditBundle,
  verifyAuditBundle,
  computeLedgerEntryHash,
  createLedgerEntry
};
