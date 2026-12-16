'use strict';
/**
 * Live NTP drift benchmark: pool.ntp.org vs time.nplindia.org / time.nplindia.in
 * Usage: node scripts/benchmark-ntp.js [--samples N] [--timeout MS] [--out docs/benchmarks/ntp-comparison.json]
 * Re-running overwrites the committed JSON snapshot (checkedAt distinguishes runs).
 */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { probeNtpUdp, probeHttpDate, formatIST } = require('../index');

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt;
};
const SAMPLES = Math.max(1, parseInt(opt('--samples', '5'), 10) || 5);
const TIMEOUT = Math.max(500, parseInt(opt('--timeout', '3000'), 10) || 3000);
const OUT = opt('--out', path.join(__dirname, '..', 'docs', 'benchmarks', 'ntp-comparison.json'));
const TARGETS = ['pool.ntp.org', 'time.nplindia.org', 'time.nplindia.in'];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stats = (xs) => {
  if (!xs.length) return null;
  const sorted = [...xs].sort((a, b) => a - b);
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const median = sorted.length % 2 ? sorted[(sorted.length - 1) / 2]
    : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  const jitter = xs.length > 1
    ? Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / xs.length) : 0;
  return { n: xs.length, minMs: sorted[0], maxMs: sorted[sorted.length - 1],
    meanMs: Math.round(mean * 10) / 10, medianMs: Math.round(median * 10) / 10,
    jitterMs: Math.round(jitter * 10) / 10, meanAbsOffsetMs: Math.round(
      xs.reduce((a, x) => a + Math.abs(x), 0) / xs.length * 10) / 10 };
};

async function sampleHost(host) {
  const samples = [];
  for (let i = 0; i < SAMPLES; i++) {
    const r = await probeNtpUdp(host, TIMEOUT);
    if (r.success) {
      samples.push({ offsetMs: r.offsetMs, roundTripMs: r.roundTripMs,
        stratum: r.stratum, serverTime: r.serverTime });
    } else {
      const fb = await probeHttpDate(host, Math.max(TIMEOUT, 4000), true);
      samples.push(fb.success
        ? { offsetMs: fb.offsetMs, roundTripMs: fb.roundTripMs, stratum: null,
            serverTime: fb.serverTime, method: 'HTTPS Date header fallback', udpError: r.error }
        : { error: r.error, fallbackError: fb.error });
    }
    if (i < SAMPLES - 1) await sleep(250);
  }
  const ok = samples.filter((s) => s.offsetMs != null);
  return { host, samples, offsetStats: stats(ok.map((s) => s.offsetMs)),
    rttStats: stats(ok.map((s) => s.roundTripMs).filter((x) => x != null)),
    successfulProbes: ok.length, totalProbes: SAMPLES };
}

(async () => {
  const now = new Date();
  const results = [];
  for (const host of TARGETS) {
    process.stderr.write(`Probing ${host} (${SAMPLES} samples)...\n`);
    results.push(await sampleHost(host));
  }
  const [pool, nplOrg, nplIn] = results;
  const npl = [nplOrg, nplIn].filter((r) => r.offsetStats);
  const conclusion = !npl.length
    ? 'Indian NPL servers unreachable from this host during the benchmark window; see per-host errors.'
    : pool.offsetStats && nplOrg.offsetStats
      ? `Mean |offset| pool.ntp.org=${pool.offsetStats.meanAbsOffsetMs}ms vs time.nplindia.org=`
        + `${nplOrg.offsetStats.meanAbsOffsetMs}ms (n=${pool.successfulProbes}/${nplOrg.successfulProbes}). `
        + 'Both are live drift measurements from this host, not stratum guarantees.'
      : 'Partial reachability: compare per-host stats in the JSON.';
  const doc = {
    tool: 'bharat-ist-audit benchmark-ntp', version: '1.1.1',
    generatedAtUtc: now.toISOString(), generatedAtIST: formatIST(now).dateTime,
    hostname: os.hostname(), platform: process.platform, nodeVersion: process.version,
    samplesPerHost: SAMPLES, timeoutMs: TIMEOUT, targets: TARGETS,
    methodology: 'UDP NTP port 123 via lib probeNtpUdp (offset theta=((t2-t1)+(t3-t4))/2); '
      + 'HTTPS Date header fallback when UDP fails. 250ms between samples. Offset is '
      + 'server-minus-local; jitter here is stddev of offset samples, not RFC 5905 root dispersion.',
    results, conclusion,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(doc, null, 2) + '\n');
  console.log(JSON.stringify(doc, null, 2));
  console.error(`Wrote ${OUT}`);
})().catch((e) => { console.error(e); process.exit(1); });
