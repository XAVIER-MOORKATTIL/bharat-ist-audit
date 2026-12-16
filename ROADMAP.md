# Roadmap: bharat-ist-audit — Milestones to G.S.R. 761(E) Enforcement (Dec 2026 – Feb 2027)

## Overview

This roadmap maps key milestones from **December 2026** through the **February 2027 enforcement deadline** of **G.S.R. 761(E)** (Legal Metrology (Indian Standard Time) Rules, 2026). Each milestone ties a deliverable to an audit or compliance action.

---

## December 2026

| Date | Milestone | Deliverable | Owner |
|------|-----------|-------------|-------|
| 2026-12-01 | Project kickoff & zero-dependency baseline | `index.js`, `lib/` modules, `.gitignore` | Xavier Moorkattil |
| 2026-12-05 | Core timestamp formatting (`formatIST`) | `core.test.js` passes; IST offset +05:30 | Xavier Moorkattil |
| 2026-12-10 | System audit parsers for NTP peers (foreign/indian) | `system-audit.test.js` covers `parseW32tmStatus`, `parseChronycSources`, etc. | Xavier Moorkattil |
| 2026-12-14 | NTP packet parser & offset math tests | `test/system-audit.test.js` includes "NTP packet + offset math" (48-byte buffer, stratum 2) | Xavier Moorkattil |
| 2026-12-15 | Dossier generator (`generateComplianceReport`) | HTML dossier with `G.S.R. 761(E)`, SHA-256 receipt, `@media print` | Xavier Moorkattil |

### Completed by 2026-12-14
- [x] FormatIST known UTC→IST conversion
- [x] validateGsr761Timestamp (DD-MM-YYYY-HH:MM:SS / HH:MM:SS)
- [x] auditRecord compliant + receipt SHA-256
- [x] exports v1.1 surface + author metadata
- [x] NTP packet build/parse (48 bytes, UDP probe)
- [x] runSystemAudit win32/linux foreign sync detection

---

## January 2027

| Date | Milestone | Deliverable |
|------|-----------|-------------|
| 2027-01-01 | RHEL 9 chrony path edge cases | Issue #RHEL-chrony-path-edge-cases (good first issue) |
| 2027-01-07 | Windows w32time localization fix | Issue #w32time-localization (good first issue) |
| 2027-01-14 | JSON Schema export tests for receipts | Issue #json-schema-export-tests (good first issue) |
| 2027-01-21 | Cross-platform peer classification (NavIC/IRNSS) | Extension to `APPROVED_SOURCES` |
| 2027-01-28 | Middleware header injection (X-IST-Timestamp, X-IST-Compliance-Receipt) | Test coverage in `middleware-report.test.js` |

---

## February 2027 — G.S.R. 761(E) Enforcement Deadline

| Date | Milestone | Action |
|------|-----------|--------|
| 2027-02-01 | Final audit sign-off | Independent security auditor review; merge PRs, tag release |
| 2027-02-03 | Enforce G.S.R. 761(E) on MeitY OpenForge | Submit official distribution via openforge.gov.in plugin |
| 2027-02-07 | Publish npm package with provenance attestation | `npm publish --provenance`; SBOM attached (`sbom.cdx.json`) |
| 2027-02-10 | Release notes & documentation update | README badges, CI matrix, roadmap |

### Key Compliance Checks Before Deadline
- [ ] All test suites pass locally and on all four OSes (ubuntu-latest, redhat/ubi9, macos-latest, windows-latest)
- [ ] CycloneDX SBOM generated and attached to GitHub Releases
- [ ] `npx bharat-ist-audit system-audit --report dossier.html` produces printable HTML containing:
  - `G.S.R. 761(E)` legal metrology compliance
  - Timestamp `14-12-2026-14:45:00`
  - Peer chain (time.windows.com → time.nplindia.org)
  - Offset 412 ms vs `time.nplindia.org`
  - Remediation command mentioning `time.nplindia.org`
  - SHA-256 receipt signed with Xavier Moorkattil / SOVEREIGN-CHRONOS metadata
- [ ] Zero runtime dependencies verified (`npm ls --depth=0` empty)

## Phase Completion — All Phases Complete (v2.0.0)

- [x] **Phase 1** — Governance, Docker, GitHub Action, CI setup (`1c9ecf9`)
- [x] **Phase 2** — Multi-stack wrappers (Python/Go/Java), NTP benchmarks, outreach kit (`74c0831`)
- [x] **Phase 3** — Telemetry, press kit, remediation guides, workshop, MoCA/NIC note (`abbd621`)
- [x] **Phase 4 (v2.0)** — Enforcement readiness: `fleet-audit` multi-server aggregation with deterministic Merkle master hash; RRSL (5-lab) failover + NavIC/PTP local-clock checks in NTP/system audit; public compliance & contributor directory (`DIRECTORY.md`, `directory/index.html`, `scripts/build-directory.js`, directory-listing issue template); `package.json` bumped to `2.0.0`, zero dependencies preserved.

- [ ] Vulnerability disclosure channel active (SECURITY.md)

---

## Dependencies & Resources

- **Source repo**: https://github.com/XAVIER-MOORKATTIL/sovereign-chronos
- **Official Gov Distribution**: https://openforge.gov.in/projects/bharat-ist-audit
- **Documentation**: https://sovereign-chronos.vercel.app/about
- **Contact**: Xavier Moorkattil <xavier-moorkattil.github.io/>

---
*Roadmap last updated: 2026-12-16 — Phases 1–4 complete (v2.0.0)*