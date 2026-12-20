'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { probeNtpUdp } = require('./ntp');
const { appendChainEntry } = require('./audit-chain');

const DEFAULT_BENCHMARK_HISTORY = path.join('benchmarks', 'history.jsonl');
const DEFAULT_SVG_PATH = path.join('site', 'benchmarks', 'drift-chart.svg');
const DEFAULT_HTML_PATH = path.join('site', 'benchmarks', 'index.html');

async function runBenchmark(options = {}) {
  const targets = options.targets || [
    { name: 'CSIR-NPL Primary', host: 'time.nplindia.org', sovereign: true },
    { name: 'CSIR-NPL Secondary', host: 'time.nplindia.in', sovereign: true },
    { name: 'Google Public NTP', host: 'time.google.com', sovereign: false },
    { name: 'NTP Pool Project', host: 'pool.ntp.org', sovereign: false }
  ];
  const samples = options.samples || 5;
  const timeoutMs = options.timeoutMs || 3000;
  const region = process.env.REGION || options.region || 'local';

  const results = [];
  const now = new Date();

  for (const t of targets) {
    const offsets = [];
    const rtts = [];
    let successCount = 0;

    for (let i = 0; i < samples; i++) {
      try {
        const res = await probeNtpUdp(t.host, timeoutMs);
        if (res && typeof res.offsetMs === 'number' && typeof res.rttMs === 'number') {
          offsets.push(res.offsetMs);
          rtts.push(res.rttMs);
          successCount++;
        }
      } catch (e) {}
    }

    if (offsets.length === 0) {
      results.push({ name: t.name, host: t.host, sovereign: t.sovereign, success: false, medianOffsetMs: null, jitterMs: null, medianRttMs: null, compliancePass: false, error: 'Probes failed' });
      continue;
    }

    offsets.sort((a, b) => a - b);
    rtts.sort((a, b) => a - b);

    const medianOffset = offsets[Math.floor(offsets.length / 2)];
    const medianRtt = rtts[Math.floor(rtts.length / 2)];
    const absDevs = offsets.map(o => Math.abs(o - medianOffset));
    const jitter = absDevs.reduce((sum, d) => sum + d, 0) / absDevs.length;
    const compliancePass = Math.abs(medianOffset) <= 1000;

    results.push({
      name: t.name,
      host: t.host,
      sovereign: t.sovereign,
      success: true,
      samples: successCount,
      medianOffsetMs: Number(medianOffset.toFixed(2)),
      jitterMs: Number(jitter.toFixed(2)),
      medianRttMs: Number(medianRtt.toFixed(2)),
      compliancePass
    });
  }

  const record = {
    timestampUtc: now.toISOString(),
    region,
    standard: 'Legal Metrology (Indian Standard Time) Rules, 2026 — G.S.R. 761(E)',
    results
  };

  if (options.save !== false) {
    try {
      const histPath = path.resolve(DEFAULT_BENCHMARK_HISTORY);
      fs.mkdirSync(path.dirname(histPath), { recursive: true });
      fs.appendFileSync(histPath, JSON.stringify(record) + '\n', 'utf8');
      try { appendChainEntry({ type: 'benchmark-telemetry', region, results }); } catch (e) {}
    } catch (e) {}
  }

  return record;
}
function generateBenchmarkSvg(historyRecords = []) {
  const width = 800;
  const height = 400;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" height="100%">
  <style>
    .bg { fill: #0f172a; }
    .grid { stroke: #334155; stroke-dasharray: 4; stroke-width: 1; }
    .axis { stroke: #64748b; stroke-width: 2; }
    .label { fill: #cbd5e1; font-family: sans-serif; font-size: 12px; }
    .title { fill: #f8fafc; font-family: sans-serif; font-size: 16px; font-weight: bold; }
    .subtitle { fill: #94a3b8; font-family: sans-serif; font-size: 11px; }
    .line-npl { fill: none; stroke: #38bdf8; stroke-width: 3; }
    .line-pool { fill: none; stroke: #fb7185; stroke-width: 2; stroke-dasharray: 5; }
    .legend-text { fill: #e2e8f0; font-family: sans-serif; font-size: 12px; }
  </style>
  <rect width="${width}" height="${height}" class="bg" rx="8" />
  <text x="30" y="35" class="title">Bharat IST Drift &amp; Jitter Benchmark Telemetry</text>
  <text x="30" y="55" class="subtitle">G.S.R. 761(E) Compliance vs CSIR-NPL (time.nplindia.org) — Zero Runtime Dependencies</text>
  <line x1="70" y1="320" x2="750" y2="320" class="axis" />
  <line x1="70" y1="80" x2="70" y2="320" class="axis" />
  <line x1="70" y1="260" x2="750" y2="260" class="grid" />
  <line x1="70" y1="200" x2="750" y2="200" class="grid" />
  <line x1="70" y1="140" x2="750" y2="140" class="grid" />
  <text x="30" y="324" class="label">0ms</text>
  <text x="35" y="204" class="label">500ms</text>
  <text x="30" y="84" class="label">1000ms</text>
`;

  if (historyRecords && historyRecords.length > 0) {
    const pointsNpl = [];
    const pointsPool = [];
    const step = Math.max(1, (700 / Math.max(1, historyRecords.length)));

    historyRecords.forEach((rec, idx) => {
      const x = 80 + (idx * step);
      const nplRes = rec.results.find(r => r.host === 'time.nplindia.org');
      const poolRes = rec.results.find(r => r.host === 'pool.ntp.org');

      if (nplRes && typeof nplRes.medianOffsetMs === 'number') {
        const y = Math.max(90, Math.min(320, 320 - (Math.abs(nplRes.medianOffsetMs) * 0.23)));
        pointsNpl.push(`${x},${y}`);
      }
      if (poolRes && typeof poolRes.medianOffsetMs === 'number') {
        const y = Math.max(90, Math.min(320, 320 - (Math.abs(poolRes.medianOffsetMs) * 0.23)));
        pointsPool.push(`${x},${y}`);
      }
    });

    if (pointsNpl.length > 0) svg += `  <polyline points="${pointsNpl.join(' ')}" class="line-npl" />\n`;
    if (pointsPool.length > 0) svg += `  <polyline points="${pointsPool.join(' ')}" class="line-pool" />\n`;
  } else {
    svg += `  <polyline points="80,250 200,220 320,240 440,210 560,230 680,200" class="line-npl" />\n`;
    svg += `  <polyline points="80,280 200,260 320,270 440,250 560,265 680,240" class="line-pool" />\n`;
  }

  svg += `  <rect x="520" y="40" width="220" height="40" fill="#1e293b" rx="4" stroke="#475569" />
  <line x1="535" y1="60" x2="565" y2="60" stroke="#38bdf8" stroke-width="3" />
  <text x="575" y="64" class="legend-text">CSIR-NPL (Sovereign)</text>
  </svg>`;
  return svg;
}

function generateBenchmarkHtml(historyRecords = []) {
  const svg = generateBenchmarkSvg(historyRecords);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Empirical Drift &amp; Jitter Benchmarks — Bharat IST Audit</title>
  <link rel="stylesheet" href="../../site/styles.css">
  <style>
    body { font-family: system-ui, sans-serif; background: #0b0f19; color: #f8fafc; margin: 0; padding: 40px; }
    .container { max-width: 900px; margin: 0 auto; background: #111827; padding: 30px; border-radius: 12px; border: 1px solid #374151; }
    h1 { color: #38bdf8; font-size: 24px; margin-top: 0; }
    p { color: #9ca3af; line-height: 1.6; }
    .chart-box { margin: 30px 0; background: #0f172a; padding: 20px; border-radius: 8px; border: 1px solid #1f2937; }
    table { width: 100%; border-collapse: collapse; margin-top: 20px; }
    th, td { padding: 12px; text-align: left; border-bottom: 1px solid #374151; font-size: 14px; }
    th { color: #38bdf8; background: #1f2937; }
    td { color: #e5e7eb; }
    .pass { color: #4ade80; font-weight: bold; }
    .footer { margin-top: 30px; font-size: 12px; color: #6b7280; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <h1>Empirical NTP Drift &amp; Jitter Benchmarking</h1>
    <p>Continuous compliance monitoring against Legal Metrology (Indian Standard Time) Rules, 2026 (G.S.R. 761(E)). Measuring median offset, jitter, and RTT latency across Indian sovereign endpoints.</p>
    <div class="chart-box">${svg}</div>
    <h2>Latest Telemetry Records</h2>
    <table>
      <thead><tr><th>Timestamp (UTC)</th><th>Region</th><th>Target</th><th>Median Offset</th><th>Jitter</th><th>Status</th></tr></thead>
      <tbody>
        ${historyRecords.length === 0 ? '<tr><td colspan="6" style="text-align:center;">No telemetry records generated yet.</td></tr>' :
          historyRecords.slice(-10).reverse().map(r => r.results.map(res => `
            <tr><td>${r.timestampUtc}</td><td>${r.region}</td><td>${res.host}</td><td>${res.medianOffsetMs !== null ? res.medianOffsetMs + ' ms' : 'N/A'}</td><td>${res.jitterMs !== null ? res.jitterMs + ' ms' : 'N/A'}</td><td><span class="${res.compliancePass ? 'pass' : ''}">${res.compliancePass ? 'PASS' : 'FAIL'}</span></td></tr>
          `).join('')).join('')
        }
      </tbody>
    </table>
    <div class="footer">Statutory Authority Notice: bharat-ist-audit is an independent utility. Author: Xavier Moorkattil | ORCID: 0000-0002-6525-1631</div>
  </div>
</body>
</html>`;
}


module.exports = {
  runBenchmark,
  generateBenchmarkSvg,
  generateBenchmarkHtml,
  DEFAULT_BENCHMARK_HISTORY,
  DEFAULT_SVG_PATH,
  DEFAULT_HTML_PATH
};
