# bharat-ist-audit

Zero-dependency CLI and Node.js SDK for validating **Legal Metrology (Indian Standard Time) Rules, 2026 (`G.S.R. 761(E)`)** timestamp formats (`HH:MM:SS` and `DD-MM-YYYY-HH:MM:SS`) and `UTC(NPLI)` traceability receipts.

[![Zenodo DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25298045.svg)](https://doi.org/10.5281/zenodo.25298045)
[![CI Matrix](https://github.com/XAVIER-MOORKATTIL/sovereign-chronos/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/XAVIER-MOORKATTIL/sovereign-chronos/actions/workflows/ci.yml)
[![SBOM (CycloneDX)](https://img.shields.io/badge/SBOM-sbom.cdx.json-brightgreen)](https://github.com/XAVIER-MOORKATTIL/sovereign-chronos/releases)
[![npm Provenance](https://img.shields.io/badge/npm%20provenance-attested-blue)](https://github.com/XAVIER-MOORKATTIL/sovereign-chronos/releases)
[![Docker](https://img.shields.io/badge/docker-xaviermoorkattil%2Fbharat--ist--audit-blue)](https://github.com/XAVIER-MOORKATTIL/sovereign-chronos/blob/main/Dockerfile)

Created by **Xavier Moorkattil** ([Portfolio](https://xavier-moorkattil.github.io/) · [Project SOVEREIGN-CHRONOS](https://sovereign-chronos.vercel.app/about)).

## Quick Start (top)

```bash
npx bharat-ist-audit system-audit --report dossier.html
```

## Installation & CLI Usage

```bash
npx bharat-ist-audit now
npx bharat-ist-audit check 14-12-2026-14:45:00 "UTC(NPLI)"
```

## Programmatic API

```javascript
const { formatIST, validateGsr761Timestamp, auditRecord } = require('bharat-ist-audit');

console.log(formatIST());
console.log(validateGsr761Timestamp('14-12-2026-14:45:00'));
console.log(auditRecord({ timestamp: '14-12-2026-14:45:00', source: 'UTC(NPLI)' }));
```

## v1.1.0 — System Audit, Compliance Dossier & Middleware

```bash
npx bharat-ist-audit system-audit                 # JSON: OS NTP peers + live offset vs time.nplindia.org (exit 1 if foreign sync)
npx bharat-ist-audit system-audit --no-network    # skip the live probe
npx bharat-ist-audit system-audit --report dossier.html   # self-contained printable HTML dossier (+ stdout)
```

- **Host inspection:** `w32tm /query /status` + `/peers` (Windows); `chronyc sources` / `ntpq -p` / `timedatectl` (Linux/macOS) — via `execFile`, no shell.
- **Classification:** foreign (`time.windows.com`, `pool.ntp.org`, `time.google.com`, …) vs official Indian (`time.nplindia.org`, `time.nplindia.in`, NIC, NavIC/IRNSS).
- **Live offset:** UDP NTP :123 to `time.nplindia.org` with HTTPS/HTTP `Date` fallback (`measureOffsetAgainstNpl`).
- **Dossier:** `--report` emits a print-ready *G.S.R. 761(E) Legal Metrology Compliance Dossier* — peer chain, ms offset from UTC(NPLI), `DD-MM-YYYY-HH:MM:SS` IST stamp, remediation to `time.nplindia.org`, SHA-256 receipt signed with Xavier Moorkattil / Project SOVEREIGN-CHRONOS metadata. Open in a browser → Print → Save as PDF.

### Programmatic (v1.1.0)

```javascript
const { runSystemAudit, generateReport, generateComplianceReport,
        classifyNtpPeer, measureOffsetAgainstNpl, istAuditMiddleware } = require('bharat-ist-audit');

const audit = await runSystemAudit();            // { peers, verdict, foreignSyncDetected, offsetMs, remediation, ... }
await measureOffsetAgainstNpl();                 // live probe vs time.nplindia.org
const { html, sha256 } = await generateReport(); // dossier
```

### Express / Next.js middleware

```javascript
const { istAuditMiddleware } = require('bharat-ist-audit');
app.use(istAuditMiddleware);                     // or istAuditMiddleware({ source: 'UTC(NPLI)' })
// Sets: X-IST-Timestamp: DD-MM-YYYY-HH:MM:SS
//       X-IST-Compliance-Receipt: <sha256>
// Next.js Pages API: export default function handler(req,res){ istAuditMiddleware(req,res,()=>{ /* ... */ }); }
```

TypeScript types ship in `index.d.ts` (`"types": "./index.d.ts"`). Still **zero runtime dependencies**; tests use `node:test` (`npm test`).

## Reference Architecture

- **Live Telemetry & Audit API:** https://sovereign-chronos.vercel.app/api/audit/gsr-761
- **Author & Specification:** https://sovereign-chronos.vercel.app/about
- **Source Repository:** https://github.com/XAVIER-MOORKATTIL/sovereign-chronos

## Official Government Distribution (MeitY OpenForge)

- [MeitY OpenForge Project Portal](https://openforge.gov.in/projects/bharat-ist-audit)
- [Official .gov.in Git Repository (v1.1.1)](https://openforge.gov.in/plugins/git/bharat-ist-audit/bharat-ist-audit)
- [G.S.R. 761(E) Compliance & CSIR-NPL Wiki Guide](https://openforge.gov.in/wiki/index.php?group_id=5862&pagename=BharatIstAuditGuide)

## v2.0.0 — Enforcement Readiness (Phase 4)

```bash
npx bharat-ist-audit fleet-audit --targets hosts.json --report fleet-dossier.html
# hosts.json targets: {"name":"web-1","type":"local"} | {"type":"http","url":"https://host/api/audit"}
#                       {"type":"ssh","host":"user@host"} | {"type":"report","path":"web-1.json"}
```

- **Fleet aggregation:** many servers/containers → one inspection-ready dossier with deterministic master SHA-256 Merkle root over per-host canonical-JSON leaf hashes (`collectFleetAudit`, `generateFleetReport`, `merkleRoot`).
- **RRSL failover:** secondary sync checked against India's 5 RRSLs (Ahmedabad, Bengaluru, Bhubaneswar, Faridabad, Guwahati) via `assessFailover` / `probeRRSLFailover`; every `runSystemAudit` result now carries `failover` + `localClocks`.
- **NavIC/PTP hardware clocks:** `/dev/ptp*`, chrony `refclock` PPS/PTP/NMEA, or Windows PTP/NMEA providers via `detectLocalClockSources` / `parseChronyRefclocks`.
- **Directory:** `DIRECTORY.md` + `directory/index.html`, generated zero-dependency by `node scripts/build-directory.js` from `directory/compliance-directory.json`. List yourself via `.github/ISSUE_TEMPLATE/directory-listing.yml`.
- Still **zero runtime dependencies**; `npm test` runs the full suite (core, system-audit, middleware/report, CLI, failover, fleet).


