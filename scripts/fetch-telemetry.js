'use strict';
/**
 * fetch-telemetry.js — Phase 3 media-kit telemetry harvester.
 *
 * Pulls live public metrics from https://sovereign-chronos.vercel.app using
 * Node's built-in fetch (Node >= 18; no dependencies, no installs) and
 * writes outreach/media/telemetry-snapshot.json.
 *
 * Endpoint strategy:
 *   1. JSON APIs first (/api/audit/gsr-761 GET+POST probe,
 *      /api/bharat/ist-compliance, /.well-known/chronos-coherence).
 *   2. /about (server-rendered) and /llms.txt (text) as corroboration.
 *   3. Homepage / — client-rendered SPA shell; its HTML is NOT treated as
 *      metrics. SPA markers are recorded and drift figures fall back to
 *      docs/benchmarks/ntp-comparison.json (graceful local fallback).
 *
 * Usage:
 *   node scripts/fetch-telemetry.js [--base URL] [--timeout MS] [--out PATH]
 *                                   [--benchmark PATH] [--no-post]
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : dflt;
};
const BASE = String(opt('--base', 'https://sovereign-chronos.vercel.app')).replace(/\/+$/, '');
const TIMEOUT_MS = Math.max(1000, parseInt(opt('--timeout', '15000'), 10) || 15000);
const ROOT = path.join(__dirname, '..');
const OUT = opt('--out', path.join(ROOT, 'outreach', 'media', 'telemetry-snapshot.json'));
const BENCHMARKS = opt('--benchmark', path.join(ROOT, 'docs', 'benchmarks', 'ntp-comparison.json'));
const DO_POST = !args.includes('--no-post');
const USER_AGENT = 'bharat-ist-audit/fetch-telemetry (Phase 3 media kit; +https://sovereign-chronos.vercel.app/about)';

const trimText = (t, n = 4000) => (typeof t === 'string' ? t.slice(0, n) : t);
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

function localIST(now = new Date()) {
  try {
    const { formatIST } = require('../index');
    return formatIST(now);
  } catch {
    return null;
  }
}

/** Fetch one URL; never throws. Returns a status record (+ parsed body). */
async function fetchSource(name, urlPath, { json = false, method = 'GET', body } = {}) {
  const url = BASE + urlPath;
  const started = Date.now();
  const rec = { name, url, method, ok: false };
  try {
    const res = await fetch(url, {
      method,
      headers: {
        'user-agent': USER_AGENT,
        accept: json ? 'application/json, text/plain;q=0.5' : 'text/html, text/plain;q=0.8',
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: 'follow',
    });
    rec.status = res.status;
    rec.contentType = res.headers.get('content-type') || null;
    rec.elapsedMs = Date.now() - started;
    const text = await res.text();
    rec.bytes = text.length;
    rec.sha256 = sha256(text);
    if (!res.ok) {
      rec.error = `HTTP ${res.status}`;
      rec.bodyPreview = trimText(text, 500);
      return rec;
    }
    if (json) {
      try {
        rec.data = JSON.parse(text);
        rec.ok = true;
      } catch (e) {
        rec.error = `Response was not JSON (${e.message}); treated as static/non-API — fallback applies.`;
        rec.bodyPreview = trimText(text, 500);
      }
    } else {
      rec.text = text;
      rec.ok = true;
    }
  } catch (e) {
    rec.elapsedMs = Date.now() - started;
    rec.error = e && e.name === 'TimeoutError' ? `Timed out after ${TIMEOUT_MS}ms` : String((e && e.message) || e);
  }
  return rec;
}
/**
 * Detect client-rendered SPA shells: mount node + script bundles with
 * little/no server-rendered copy. Homepage metrics are then browser
 * state, not fetchable telemetry — hence the local-benchmark fallback.
 */
function spaAnalysis(html) {
  const text = String(html || '');
  const signals = [];
  if (/id=["']root["']/.test(text)) signals.push('#root mount node');
  if (/id=["']__next["']/.test(text) || text.includes('/_next/static/')) signals.push('Next.js bundle markers');
  const scriptCount = (text.match(/<script[\s>]/gi) || []).length;
  if (scriptCount >= 3) signals.push(`${scriptCount} <script> tags`);
  const visibleText = text.replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const looksStaticShell = signals.length > 0 && visibleText.length < 2000;
  return { signals, visibleTextChars: visibleText.length, isStaticOrSpaShell: looksStaticShell };
}

function loadBenchmark() {
  try {
    const raw = fs.readFileSync(BENCHMARKS, 'utf8');
    return { path: path.relative(ROOT, BENCHMARKS), data: JSON.parse(raw), error: null };
  } catch (e) {
    return { path: path.relative(ROOT, BENCHMARKS), data: null, error: String(e.message || e) };
  }
}

async function main() {
  const now = new Date();
  const ist = localIST(now);
  const stamp = ist ? ist.dateTime : now.toISOString();

  process.stderr.write(`[fetch-telemetry] base=${BASE} timeout=${TIMEOUT_MS}ms\n`);

  const auditGet = await fetchSource('gsr761-audit-get', '/api/audit/gsr-761', { json: true });
  process.stderr.write(`[fetch-telemetry] GET /api/audit/gsr-761 -> ${auditGet.ok ? 'OK' : auditGet.error || auditGet.status} (${auditGet.elapsedMs}ms)\n`);

  let auditPost = null;
  if (DO_POST) {
    // Live validation probe: proves the endpoint validates (not static JSON).
    // Verified live 2026-12-16: accepted `source` slugs are
    // utc-npli | navic-l1 | navic-l5 | navic-s | gagan | sovereign-chronos
    // (the local SDK's 'UTC(NPLI)' label is NOT accepted here). A compliant
    // probe plus a negative control (foreign pool source, must be rejected)
    // proves the endpoint validates rather than replaying static JSON.
    const probeTs = ist ? ist.dateTime : now.toISOString();
    auditPost = await fetchSource('gsr761-audit-post-probe', '/api/audit/gsr-761', {
      json: true, method: 'POST',
      body: { timestamp: probeTs, source: 'utc-npli' },
    });
    auditPost.probe = { timestamp: probeTs, source: 'utc-npli' };
    auditPost.negativeControl = await fetchSource('gsr761-audit-post-negative-control', '/api/audit/gsr-761', {
      json: true, method: 'POST',
      body: { timestamp: probeTs, source: 'pool.ntp.org' },
    });
    auditPost.negativeControl.probe = { timestamp: probeTs, source: 'pool.ntp.org' };
    process.stderr.write(`[fetch-telemetry] POST probe -> ${auditPost.ok ? 'OK' : auditPost.error || auditPost.status}\n`);
  }

  const compliance = await fetchSource('bharat-ist-compliance', '/api/bharat/ist-compliance', { json: true });
  process.stderr.write(`[fetch-telemetry] GET /api/bharat/ist-compliance -> ${compliance.ok ? 'OK' : compliance.error || compliance.status}\n`);

  const coherence = await fetchSource('chronos-coherence-wellknown', '/.well-known/chronos-coherence', { json: true });
  const about = await fetchSource('about-page', '/about');
  const llms = await fetchSource('llms-txt', '/llms.txt');

  const home = await fetchSource('homepage', '/');
  const homeSpa = home.ok && home.text ? spaAnalysis(home.text) : null;
  process.stderr.write(`[fetch-telemetry] GET / -> ${home.ok ? `OK (${home.bytes} bytes; spaShell=${homeSpa && homeSpa.isStaticOrSpaShell})` : home.error}\n`);

  const benchmark = loadBenchmark();

  // ---- Derive headline figures (live first, benchmark fallback) ----
  const comp = compliance.ok ? compliance.data : null;
  const lm = comp && comp.legalMetrology2026 ? comp.legalMetrology2026 : null;
  const navic = comp && comp.navic ? comp.navic : null;
  const benchResults = benchmark.data && Array.isArray(benchmark.data.results) ? benchmark.data.results : [];
  const benchByHost = (h) => benchResults.find((r) => r.host === h) || null;
  const pool = benchByHost('pool.ntp.org');
  const nplOrg = benchByHost('time.nplindia.org');
  const nplIn = benchByHost('time.nplindia.in');
  const usedFallback = !compliance.ok || (homeSpa && homeSpa.isStaticOrSpaShell) || !lm;

  // Local countdown recomputation (IST deadline 2027-02-23T00:00:00+05:30).
  const deadlineMs = Date.parse('2027-02-23T00:00:00+05:30');
  const remainingMs = deadlineMs - now.getTime();
  const daysExact = remainingMs / 86400000;

  const strip = (rec) => rec ? Object.fromEntries(Object.entries(rec).filter(([k]) => k !== 'text')) : null;
  const snapshot = {
    tool: 'bharat-ist-audit fetch-telemetry',
    version: '1.1.1',
    phase: 'Phase 3 — 30-Day Countdown Media Kit',
    generatedAtUtc: now.toISOString(),
    generatedAtIST: stamp,
    host: { hostname: os.hostname(), platform: process.platform, nodeVersion: process.version },
    baseUrl: BASE,
    method: 'Node built-in fetch (global fetch, AbortSignal.timeout); zero dependencies, no installs. '
      + 'JSON APIs harvested directly; homepage treated as client-rendered shell if SPA markers detected.',
    dataQuality: {
      liveJsonEndpointsOk: [auditGet, compliance, coherence].filter((r) => r.ok).map((r) => r.name),
      fallbackUsed: usedFallback,
      fallbackReason: !compliance.ok
        ? 'Structured compliance endpoint unavailable — local benchmark merged.'
        : homeSpa && homeSpa.isStaticOrSpaShell
          ? 'Homepage is a client-rendered/static shell; drift figures fall back to docs/benchmarks/ntp-comparison.json.'
          : !lm ? 'Compliance payload lacked legalMetrology2026 countdown — local benchmark merged.'
            : 'Live APIs only; benchmark included as corroborating drift evidence.',
      note: 'Figures in `headline` prefer live API values; `benchmarkFallback` always carries the committed local snapshot for reproducibility.',
    },
    headline: {
      istNow: auditGet.ok && auditGet.data && auditGet.data.ist ? auditGet.data.ist : (comp && comp.ist ? comp.ist : null),
      traceability: auditGet.ok && auditGet.data ? auditGet.data.traceability : null,
      traceabilityChain: comp && comp.ist ? comp.ist.traceabilityChain : null,
      npliReference: comp && comp.ist ? comp.ist.npliReference : 'time.nplindia.in',
      gsr: auditGet.ok && auditGet.data ? { gsr: auditGet.data.gsr, notified: auditGet.data.notified, legalBasis: auditGet.data.legalBasis, rules: auditGet.data.rules } : null,
      enforcementDeadlineIst: lm ? lm.enforcementDeadlineIst : '2027-02-23T00:00:00.000+05:30',
      enforcementDeadlineUtc: lm ? lm.enforcementDeadlineUtc : '2027-02-22T18:30:00.000Z',
      countdown: lm ? {
        daysUntilEnforcement: lm.daysUntilEnforcement,
        remainingDays: lm.remainingDays, remainingHours: lm.remainingHours,
        remainingMinutes: lm.remainingMinutes, remainingSeconds: lm.remainingSeconds,
        isEnforced: lm.isEnforced,
      } : null,
      countdownRecomputedLocally: {
        atUtc: now.toISOString(),
        deadlineIst: '2027-02-23T00:00:00+05:30',
        daysExact: Math.round(daysExact * 100) / 100,
        wholeDaysRemaining: Math.floor(daysExact),
      },
      sebiMicrosecondAudit: comp ? comp.sebiMicrosecondAudit : null,
      navic: navic ? {
        system: navic.system, operator: navic.operator, bandsHz: navic.bandsHz,
        satellitesInView: navic.satellitesInView,
        satellites: (navic.geometry || []).map((g) => ({ satellite: g.satellite, bands: g.bands, inView: g.inView })),
      } : null,
      coherenceAuthority: coherence.ok && coherence.data ? {
        region: coherence.data.region, city: coherence.data.city,
        timescale: coherence.data.timescale,
        leapSecondOffsetSec: coherence.data.taiUtcAlignment && coherence.data.taiUtcAlignment.leapSecondOffsetSec,
      } : null,
    },
    benchmarkFallback: benchmark.data ? {
      source: benchmark.path,
      generatedAtUtc: benchmark.data.generatedAtUtc,
      generatedAtIST: benchmark.data.generatedAtIST,
      hostname: benchmark.data.hostname,
      conclusion: benchmark.data.conclusion,
      hosts: benchResults.map((r) => ({
        host: r.host,
        successfulProbes: r.successfulProbes, totalProbes: r.totalProbes,
        offsetStats: r.offsetStats, rttStats: r.rttStats,
        sampleStrata: (r.samples || []).map((s) => s.stratum),
      })),
      poolVsNpl: {
        poolMeanAbsOffsetMs: pool && pool.offsetStats ? pool.offsetStats.meanAbsOffsetMs : null,
        nplOrgMeanAbsOffsetMs: nplOrg && nplOrg.offsetStats ? nplOrg.offsetStats.meanAbsOffsetMs : null,
        nplInMeanAbsOffsetMs: nplIn && nplIn.offsetStats ? nplIn.offsetStats.meanAbsOffsetMs : null,
        nplOrgJitterMs: nplOrg && nplOrg.offsetStats ? nplOrg.offsetStats.jitterMs : null,
        poolJitterMs: pool && pool.offsetStats ? pool.offsetStats.jitterMs : null,
      },
    } : null,
    normalization: {
      officialInHosts: ['time.nplindia.org', 'time.nplindia.in'],
      defaultForeignHosts: ['time.windows.com', 'pool.ntp.org', 'time.google.com'],
      approvedTraceabilitySources: ['UTC(NPLI)', 'CSIR-NPL', 'NIC-NTP', 'SAMAY1', 'SAMAY2', 'NAVIC', 'IRNSS'],
      gazettedFormats: ['HH:MM:SS', 'DD-MM-YYYY-HH:MM:SS'],
      distribution: {
        meityOpenForge: 'https://openforge.gov.in/projects/bharat-ist-audit',
        license: 'MIT',
        npm: 'npx bharat-ist-audit system-audit --report dossier.html',
      },
    },
    sources: {
      gsr761AuditGet: auditGet.ok ? { ...strip(auditGet), data: auditGet.data } : strip(auditGet),
      gsr761AuditPostProbe: auditPost ? (auditPost.ok ? { ...strip(auditPost), data: auditPost.data } : strip(auditPost)) : null,
      bharatIstCompliance: compliance.ok ? { ...strip(compliance), data: compliance.data } : strip(compliance),
      chronosCoherence: coherence.ok ? { ...strip(coherence), data: coherence.data } : strip(coherence),
      aboutPage: about.ok ? { ...strip(about), textPreview: trimText(about.text, 600) } : strip(about),
      llmsTxt: llms.ok ? { ...strip(llms), textPreview: trimText(llms.text, 600) } : strip(llms),
      homepage: home.ok ? { ...strip(home), spa: homeSpa, textPreview: trimText(home.text, 600) } : strip(home),
      localBenchmark: { path: benchmark.path, loaded: !!benchmark.data, error: benchmark.error },
    },
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const json = JSON.stringify(snapshot, null, 2) + '\n';
  fs.writeFileSync(OUT, json, 'utf8');
  console.log(`[fetch-telemetry] Wrote ${OUT}`);
  console.log(`[fetch-telemetry] IST=${snapshot.generatedAtIST} liveOk=${snapshot.dataQuality.liveJsonEndpointsOk.join(',') || 'none'} fallback=${snapshot.dataQuality.fallbackUsed}`);
  console.log(`[fetch-telemetry] countdown daysUntilEnforcement=${snapshot.headline.countdown ? snapshot.headline.countdown.daysUntilEnforcement : 'n/a'} (local wholeDays=${snapshot.headline.countdownRecomputedLocally.wholeDaysRemaining})`);
  console.log(`[fetch-telemetry] snapshot sha256=${sha256(json)}`);
  console.log('Reproduce: node scripts/fetch-telemetry.js   (snapshot: outreach/media/telemetry-snapshot.json)');
}

main().catch((e) => { console.error('[fetch-telemetry] FAILED:', (e && e.stack) || e); process.exit(1); });
