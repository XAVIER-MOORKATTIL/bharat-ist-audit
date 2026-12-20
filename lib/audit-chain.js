'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_CHAIN_PATH = path.join('.bharat-ist-audit', 'audit-chain.jsonl');

function canonicalJson(obj) {
  if (obj === null || typeof obj !== 'object') {
    return JSON.stringify(obj);
  }
  if (Array.isArray(obj)) {
    return '[' + obj.map(canonicalJson).join(',') + ']';
  }
  const keys = Object.keys(obj).sort();
  const sortedObj = {};
  for (const k of keys) {
    sortedObj[k] = obj[k];
  }
  return JSON.stringify(sortedObj);
}

function sha256(str) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

function computeMerkleRoot(leafHashes) {
  if (!leafHashes || leafHashes.length === 0) {
    return sha256('genesis-merkle');
  }
  let currentLevel = [...leafHashes];
  while (currentLevel.length > 1) {
    const nextLevel = [];
    for (let i = 0; i < currentLevel.length; i += 2) {
      const left = currentLevel[i];
      const right = (i + 1 < currentLevel.length) ? currentLevel[i + 1] : left;
      nextLevel.push(sha256(left + right));
    }
    currentLevel = nextLevel;
  }
  return currentLevel[0];
}

function readChain(filePath = DEFAULT_CHAIN_PATH) {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    return [];
  }
  const content = fs.readFileSync(resolved, 'utf8');
  const lines = content.split('\n').map(l => l.trim()).filter(Boolean);
  const entries = [];
  for (const line of lines) {
    try {
      entries.push(JSON.parse(line));
    } catch (e) {
      // Ignore malformed line or let verifier catch it
    }
  }
  return entries;
}

function appendChainEntry(payload, options = {}) {
  const filePath = options.filePath || DEFAULT_CHAIN_PATH;
  const resolved = path.resolve(filePath);
  const dir = path.dirname(resolved);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const existing = readChain(resolved);
  const seq = existing.length;
  const prevHash = seq === 0 ? '0'.repeat(64) : existing[existing.length - 1].entryHash;
  
  const now = options.now || new Date();
  // Format timestamps
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(now.getTime() + istOffset);
  const pad = n => String(n).padStart(2, '0');
  const timestampUtc = now.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const timestampIst = `${pad(istDate.getUTCDate())}-${pad(istDate.getUTCMonth() + 1)}-${istDate.getUTCFullYear()}-${pad(istDate.getUTCHours())}:${pad(istDate.getUTCMinutes())}:${pad(istDate.getUTCSeconds())}`;

  const canonPayload = canonicalJson(payload);
  const payloadHash = sha256(canonPayload);

  const leafHashes = [...existing.map(e => e.payloadHash), payloadHash];
  const merkleRoot = computeMerkleRoot(leafHashes);

  const entryHashInput = `${seq}:${prevHash}:${payloadHash}:${timestampUtc}`;
  const entryHash = sha256(entryHashInput);

  const entry = {
    seq,
    timestampUtc,
    timestampIst,
    prevHash,
    payloadHash,
    merkleRoot,
    entryHash,
    payload
  };

  fs.appendFileSync(resolved, JSON.stringify(entry) + '\n', 'utf8');
  return entry;
}

function verifyChain(filePath = DEFAULT_CHAIN_PATH) {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    return { valid: true, totalEntries: 0, errors: [] };
  }

  const entries = readChain(resolved);
  const errors = [];
  const leafHashes = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    
    // Check seq monotonic
    if (entry.seq !== i) {
      errors.push({ seq: entry.seq, error: `Sequence mismatch: expected ${i}, found ${entry.seq}` });
    }

    // Check prevHash
    const expectedPrev = i === 0 ? '0'.repeat(64) : entries[i - 1].entryHash;
    if (entry.prevHash !== expectedPrev) {
      errors.push({ seq: entry.seq, error: `prevHash mismatch: expected ${expectedPrev}, found ${entry.prevHash}` });
    }

    // Check payloadHash
    const canonPayload = canonicalJson(entry.payload);
    const expectedPayloadHash = sha256(canonPayload);
    if (entry.payloadHash !== expectedPayloadHash) {
      errors.push({ seq: entry.seq, error: `payloadHash integrity failure at seq ${entry.seq}` });
    }

    leafHashes.push(entry.payloadHash);
    const expectedMerkle = computeMerkleRoot(leafHashes);
    if (entry.merkleRoot !== expectedMerkle) {
      errors.push({ seq: entry.seq, error: `Merkle root mismatch at seq ${entry.seq}` });
    }

    // Check entryHash
    const expectedEntryHash = sha256(`${entry.seq}:${entry.prevHash}:${entry.payloadHash}:${entry.timestampUtc}`);
    if (entry.entryHash !== expectedEntryHash) {
      errors.push({ seq: entry.seq, error: `entryHash cryptographic signature failure at seq ${entry.seq}` });
    }
  }

  return {
    valid: errors.length === 0,
    totalEntries: entries.length,
    errors
  };
}

function exportChain(format = 'json', filePath = DEFAULT_CHAIN_PATH) {
  const entries = readChain(filePath);
  if (format === 'csv') {
    const headers = ['seq', 'timestampUtc', 'timestampIst', 'prevHash', 'payloadHash', 'merkleRoot', 'entryHash'];
    const rows = [headers.join(',')];
    for (const e of entries) {
      rows.push([
        e.seq,
        `"${e.timestampUtc}"`,
        `"${e.timestampIst}"`,
        `"${e.prevHash}"`,
        `"${e.payloadHash}"`,
        `"${e.merkleRoot}"`,
        `"${e.entryHash}"`
      ].join(','));
    }
    return rows.join('\n');
  }
  return JSON.stringify(entries, null, 2);
}

module.exports = {
  DEFAULT_CHAIN_PATH,
  canonicalJson,
  sha256,
  computeMerkleRoot,
  readChain,
  appendChainEntry,
  verifyChain,
  exportChain
};
