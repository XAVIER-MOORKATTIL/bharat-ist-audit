'use strict';
const crypto = require('node:crypto');
const tls = require('node:tls');

/**
 * NTS-KE (Network Time Security Key Establishment - RFC 8915) Client & Roughtime Proof Engine
 * Zero external dependencies. Uses Node.js built-in 'crypto' and 'tls'.
 */

const RECORD_TYPE_END_OF_MESSAGE = 0;
const RECORD_TYPE_NEXT_PROTOCOL = 1;
const RECORD_TYPE_AEAD_ALGORITHM = 2;
const RECORD_TYPE_SERVER_NEGOTIATION = 3;
const RECORD_TYPE_PORT_NEGOTIATION = 4;
const RECORD_TYPE_COOKIE = 5;

function encodeNtsKeRecord(type, data) {
  let buf;
  if (Buffer.isBuffer(data)) {
    buf = data;
  } else if (typeof data === 'string') {
    buf = Buffer.from(data, 'utf8');
  } else if (typeof data === 'number') {
    buf = Buffer.alloc(2);
    buf.writeUInt16BE(data, 0);
  } else {
    buf = Buffer.alloc(0);
  }
  const header = Buffer.alloc(4);
  header.writeUInt16BE(type & 0x7fff, 0);
  header.writeUInt16BE(buf.length, 2);
  return Buffer.concat([header, buf]);
}

function decodeNtsKeRecords(buffer) {
  const records = [];
  let offset = 0;
  while (offset + 4 <= buffer.length) {
    const headerWord = buffer.readUInt16BE(offset);
    const critical = (headerWord & 0x8000) !== 0;
    const type = headerWord & 0x7fff;
    const length = buffer.readUInt16BE(offset + 2);
    offset += 4;
    if (offset + length > buffer.length) break;
    const value = buffer.subarray(offset, offset + length);
    offset += length;
    records.push({ critical, type, value });
    if (type === RECORD_TYPE_END_OF_MESSAGE) break;
  }
  return records;
}

function probeNtsKe(host, options = {}) {
  const port = options.port || 4460;
  const timeoutMs = options.timeoutMs || 4000;
  return new Promise((resolve) => {
    let resolved = false;
    const timer = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        try { socket.destroy(); } catch (e) {}
        resolve({ host, port, supportsNts: false, error: 'Connection timeout' });
      }
    }, timeoutMs);

    const clientPayloads = [
      encodeNtsKeRecord(RECORD_TYPE_NEXT_PROTOCOL, Buffer.from([0, 0])),
      encodeNtsKeRecord(RECORD_TYPE_AEAD_ALGORITHM, 15),
      encodeNtsKeRecord(RECORD_TYPE_AEAD_ALGORITHM, 1),
      encodeNtsKeRecord(RECORD_TYPE_END_OF_MESSAGE, Buffer.alloc(0))
    ];

    let responseBuffer = Buffer.alloc(0);
    const socket = tls.connect({
      host,
      port,
      ALPNProtocols: ['ntske/1'],
      rejectUnauthorized: options.rejectUnauthorized !== false
    }, () => {
      for (const p of clientPayloads) { socket.write(p); }
    });

    socket.on('data', (chunk) => {
      responseBuffer = Buffer.concat([responseBuffer, chunk]);
    });

    socket.on('end', () => {
      if (resolved) return;
      resolved = true;
      clearTimeout(timer);
      try {
        const records = decodeNtsKeRecords(responseBuffer);
        const aeadAlgorithms = [];
        let ntpv4Server = host;
        let ntpv4Port = 123;
        const cookies = [];
        for (const r of records) {
          if (r.type === RECORD_TYPE_AEAD_ALGORITHM && r.value.length >= 2) {
            aeadAlgorithms.push(r.value.readUInt16BE(0));
          } else if (r.type === RECORD_TYPE_SERVER_NEGOTIATION) {
            ntpv4Server = r.value.toString('utf8');
          } else if (r.type === RECORD_TYPE_PORT_NEGOTIATION && r.value.length >= 2) {
            ntpv4Port = r.value.readUInt16BE(0);
          } else if (r.type === RECORD_TYPE_COOKIE) {
            cookies.push(r.value);
          }
        }
        const supportsNts = cookies.length > 0 || aeadAlgorithms.length > 0;
        resolve({
          host,
          port,
          supportsNts,
          alpn: socket.alpnProtocol || null,
          aeadAlgorithms,
          ntpv4Server,
          ntpv4Port,
          cookieCount: cookies.length,
          tlsVersion: socket.getProtocol() || null,
          certFingerprint: socket.getPeerCertificate()?.fingerprint256 || null
        });
      } catch (e) {
        resolve({ host, port, supportsNts: false, error: e.message });
      }
    });

    socket.on('error', (err) => {
      if (resolved) return;
      resolved = true;
      clearTimeout(timer);
      resolve({ host, port, supportsNts: false, error: err.message });
    });
  });
}

function generateRoughtimeKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });
  return { publicKey, privateKey };
}

function canonicalJson(obj) {
  if (obj === null || typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return '[' + obj.map(canonicalJson).join(',') + ']';
  const keys = Object.keys(obj).sort();
  const sortedObj = {};
  for (const k of keys) sortedObj[k] = obj[k];
  return JSON.stringify(sortedObj);
}

function createSignedTimeProof(payload, privateKeyPem) {
  const required = ['serverIdentity', 'utcTimestampMs', 'radiusUncertaintyMs', 'clientNonce'];
  for (const field of required) {
    if (payload[field] === undefined || payload[field] === null) {
      throw new Error(`Missing required field "${field}" in Roughtime payload.`);
    }
  }
  const cleanPayload = {
    serverIdentity: String(payload.serverIdentity),
    utcTimestampMs: Number(payload.utcTimestampMs),
    radiusUncertaintyMs: Number(payload.radiusUncertaintyMs),
    clientNonce: String(payload.clientNonce),
    merkleRoot: payload.merkleRoot ? String(payload.merkleRoot) : '0'.repeat(64)
  };
  const message = canonicalJson(cleanPayload);
  const signature = crypto.sign(null, Buffer.from(message, 'utf8'), privateKeyPem).toString('base64');
  return { ...cleanPayload, signature, algorithm: 'Ed25519' };
}

function verifySignedTimeProof(proof, publicKeyPem, expectedNonce = null) {
  const errors = [];
  if (!proof || typeof proof !== 'object') return { valid: false, errors: ['Proof must be a valid object.'] };
  if (!proof.signature) errors.push('Missing proof signature.');
  if (expectedNonce && proof.clientNonce !== expectedNonce) {
    errors.push(`Nonce replay mismatch: expected "${expectedNonce}", found "${proof.clientNonce}".`);
  }
  const cleanPayload = {
    serverIdentity: proof.serverIdentity,
    utcTimestampMs: proof.utcTimestampMs,
    radiusUncertaintyMs: proof.radiusUncertaintyMs,
    clientNonce: proof.clientNonce,
    merkleRoot: proof.merkleRoot || '0'.repeat(64)
  };
  const message = canonicalJson(cleanPayload);
  let signatureValid = false;
  try {
    signatureValid = crypto.verify(null, Buffer.from(message, 'utf8'), publicKeyPem, Buffer.from(proof.signature, 'base64'));
  } catch (e) {
    errors.push(`Cryptographic verification exception: ${e.message}`);
  }
  if (!signatureValid) errors.push('Ed25519 signature verification failed.');
  return {
    valid: errors.length === 0 && signatureValid,
    serverIdentity: proof.serverIdentity,
    utcTimestampMs: proof.utcTimestampMs,
    radiusUncertaintyMs: proof.radiusUncertaintyMs,
    errors
  };
}

module.exports = {
  RECORD_TYPE_END_OF_MESSAGE,
  RECORD_TYPE_NEXT_PROTOCOL,
  RECORD_TYPE_AEAD_ALGORITHM,
  RECORD_TYPE_SERVER_NEGOTIATION,
  RECORD_TYPE_PORT_NEGOTIATION,
  RECORD_TYPE_COOKIE,
  encodeNtsKeRecord,
  decodeNtsKeRecords,
  probeNtsKe,
  generateRoughtimeKeyPair,
  createSignedTimeProof,
  verifySignedTimeProof
};
