'use strict';

/**
 * lib/control-plane.js — Sovereign Timing Control Plane HTTP Server (Port 9761)
 * Zero external dependencies. Uses node:http.
 * Serves GET /metrics (Prometheus exposition), GET /api/v1/audit (with X-IST-Signature),
 * and GET / (live HTML Sovereign Timing Control Plane dashboard with countdown to 25 Feb 2027).
 */

const http = require('node:http');
const crypto = require('node:crypto');
const { runSystemAudit } = require('./system-audit');

const TARGET_DATE = new Date('2027-02-25T00:00:00+05:30');

function renderControlPlaneHtml(auditData = {}) {
  const { formatIST } = require('../index');
  const ist = formatIST(new Date());
  const nowMs = Date.now();
  const targetMs = TARGET_DATE.getTime();
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;

  const verdict = auditData.verdict || 'unknown';
  const offsetMs = auditData.offsetMs != null ? `${auditData.offsetMs} ms` : 'Not measured';
  const receiptSha256 = auditData.coherenceReceiptSha256 || crypto.createHash('sha256').update(JSON.stringify(auditData)).digest('hex');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Sovereign Timing Control Plane — G.S.R. 761(E)</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; background: #0f172a; color: #f8fafc; padding: 30px; }
    .container { max-width: 1000px; margin: 0 auto; background: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 30px; box-shadow: 0 10px 25px rgba(0,0,0,0.5); }
    h1 { color: #38bdf8; margin-top: 0; font-size: 24px; display: flex; align-items: center; justify-content: space-between; }
    .badge { background: #0284c7; color: #fff; padding: 4px 10px; border-radius: 4px; font-size: 12px; font-weight: bold; }
    .countdown-box { background: #0f172a; border: 2px solid #0284c7; border-radius: 6px; padding: 20px; text-align: center; margin: 20px 0; }
    .countdown-timer { font-size: 32px; font-weight: bold; font-family: monospace; color: #38bdf8; margin-top: 10px; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px; margin: 20px 0; }
    .card { background: #0f172a; padding: 15px; border-radius: 6px; border: 1px solid #334155; }
    .card h3 { margin-top: 0; color: #cbd5e1; font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em; }
    .card p { font-size: 18px; font-weight: bold; margin: 5px 0; color: #f8fafc; font-family: monospace; }
    code { background: #0f172a; padding: 2px 6px; border-radius: 4px; color: #38bdf8; font-size: 13px; word-break: break-all; }
    .footer { margin-top: 25px; border-top: 1px solid #334155; padding-top: 15px; font-size: 13px; color: #94a3b8; display: flex; justify-content: space-between; align-items: center; }
    .ok { color: #4ade80; }
    .warn { color: #f87171; }
  </style>
</head>
<body>
  <div class="container">
    <h1>
      <span>🇮🇳 Sovereign Timing Control Plane</span>
      <span class="badge">G.S.R. 761(E) v3.0.0</span>
    </h1>
    <p>Real-time telemetry, cryptographic audit ledger, and compliance telemetry for Legal Metrology (Indian Standard Time) Rules, 2026.</p>

    <div class="countdown-box">
      <div style="font-size: 15px; color: #cbd5e1; font-weight: 600;">Countdown to Full Statutory Enforcement Deadline (25 Feb 2027)</div>
      <div class="countdown-timer">${days}d ${hours}h ${mins}m ${secs}s</div>
    </div>

    <div class="grid">
      <div class="card">
        <h3>Live IST Timestamp (Rule 5)</h3>
        <p>${ist.dateTime}</p>
      </div>
      <div class="card">
        <h3>Traceability Source</h3>
        <p style="color: #4ade80;">UTC(NPLI) / CSIR-NPL</p>
      </div>
      <div class="card">
        <h3>System Compliance Verdict</h3>
        <p class="${verdict === 'indian' || verdict === 'PASS' ? 'ok' : 'warn'}">${verdict.toUpperCase()}</p>
      </div>
      <div class="card">
        <h3>Measured Offset vs NPL</h3>
        <p>${offsetMs}</p>
      </div>
    </div>

    <div class="card" style="margin-top: 20px;">
      <h3>Coherence Cryptographic Receipt SHA-256</h3>
      <p style="font-size: 13px; word-break: break-all;"><code>${receiptSha256}</code></p>
    </div>

    <div class="footer">
      <div>Created by <strong>Xavier Moorkattil</strong> (ORCID 0000-0002-6525-1631) · Project SOVEREIGN-CHRONOS</div>
      <div>Endpoints: <a href="/metrics" style="color: #38bdf8;">/metrics</a> | <a href="/api/v1/audit" style="color: #38bdf8;">/api/v1/audit</a></div>
    </div>
  </div>
</body>
</html>`;
}


function renderPrometheusMetrics(auditData = {}) {
  const offset = auditData.offsetMs != null ? auditData.offsetMs : 0;
  const compliant = auditData.foreignSyncDetected === false ? 1 : 0;
  const stratum = auditData.stratum != null ? auditData.stratum : 1;
  const peersCount = auditData.peers ? auditData.peers.length : 0;

  return `# HELP bharat_ist_offset_ms Measured clock offset from UTC(NPLI) in milliseconds
# TYPE bharat_ist_offset_ms gauge
bharat_ist_offset_ms{source="UTC(NPLI)"} ${offset}

# HELP bharat_ist_compliant Compliance status under G.S.R. 761(E) (1 = compliant, 0 = non-compliant)
# TYPE bharat_ist_compliant gauge
bharat_ist_compliant ${compliant}

# HELP bharat_ist_stratum Upstream NTP / PTP Stratum level
# TYPE bharat_ist_stratum gauge
bharat_ist_stratum ${stratum}

# HELP bharat_ist_peers_total Total active NTP peers configured
# TYPE bharat_ist_peers_total gauge
bharat_ist_peers_total ${peersCount}
`;
}

function createControlPlaneServer(options = {}) {
  const auditFn = options.auditFn || runSystemAudit;

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    try {
      if (pathname === '/metrics') {
        let auditData = {};
        try { auditData = await auditFn({ measure: false }); } catch {}
        const metrics = renderPrometheusMetrics(auditData);
        res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' });
        res.end(metrics);
        return;
      }

      if (pathname === '/api/v1/audit') {
        const { formatIST, auditRecord } = require('../index');
        let auditData = {};
        try { auditData = await auditFn({ measure: true }); } catch (e) { auditData = { error: e.message }; }
        const ist = formatIST(new Date());
        const record = auditRecord({ timestamp: ist.dateTime, source: 'UTC(NPLI)' });
        const responsePayload = {
          standard: 'Legal Metrology (Indian Standard Time) Rules, 2026 — G.S.R. 761(E)',
          generatedAt: ist.dateTime,
          audit: auditData,
          receipt: record
        };
        const canonical = JSON.stringify(responsePayload);
        const signature = crypto.createHash('sha256').update(canonical).digest('hex');

        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'X-IST-Timestamp': ist.dateTime,
          'X-IST-Compliance-Receipt': record.coherenceReceiptSha256,
          'X-IST-Signature': signature
        });
        res.end(canonical + '\n');
        return;
      }

      if (pathname === '/' || pathname === '/dashboard') {
        let auditData = {};
        try { auditData = await auditFn({ measure: false }); } catch {}
        const html = renderControlPlaneHtml(auditData);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
        return;
      }

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found. Available endpoints: GET /, GET /metrics, GET /api/v1/audit\n');
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: e.message }) + '\n');
    }
  });

  return server;
}

function serve(options = {}) {
  const port = options.port || 9761;
  const server = createControlPlaneServer(options);
  return new Promise((resolve) => {
    server.listen(port, () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      const message = `[bharat-ist-audit] Sovereign Timing Control Plane running on http://localhost:${actualPort} (Metrics: /metrics, Audit API: /api/v1/audit)`;
      if (!options.silent) {
        console.error(message);
      }
      resolve({ server, port: actualPort, message });
    });
  });
}

module.exports = {
  TARGET_DATE,
  renderControlPlaneHtml,
  renderPrometheusMetrics,
  createControlPlaneServer,
  serve
};
