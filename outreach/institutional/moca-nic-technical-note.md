# Technical Note — Proposed Non-Binding Open-Source Reference Utility for the G.S.R. 761(E) Transition

- **To:** Department of Consumer Affairs, Ministry of Consumer Affairs, Food and Public Distribution (Legal Metrology Division); National Informatics Centre (NIC)
- **From:** Xavier Moorkattil, Project SOVEREIGN-CHRONOS (`bharat-ist-audit`) — maintainer, via MeitY OpenForge distribution
- **Subject:** Proposal to list `bharat-ist-audit` as a non-binding open-source reference utility on MeitY OpenForge (`openforge.gov.in`) supporting the Legal Metrology (Indian Standard Time) Rules, 2026 (G.S.R. 761(E)) transition
- **Date:** 16 December 2026 (IST) — countdown figures as harvested in `outreach/media/telemetry-snapshot.json`
- **Status of this note:** Invitation to consider; seeks no approval, certification, or endorsement. The utility explicitly claims none today.

---

## 1. Purpose

This note proposes that `bharat-ist-audit` — an MIT-licensed, zero-runtime-dependency CLI/SDK already distributed via MeitY OpenForge (`openforge.gov.in/projects/bharat-ist-audit`) — be treated as a *non-binding open-source reference utility* for organisations preparing for enforcement of G.S.R. 761(E) on 23 February 2027. It is offered as measurement tooling for the transition: it shows an operator where a machine's clock actually comes from, whether that chain traces to CSIR-NPL's UTC(NPLI), and how far the machine has drifted — with a signed dossier as evidence. It certifies nothing, and this note asks for nothing stronger than consideration for reference listing.

## 2. Regulatory context (as documented by the reference platform)

- Legal Metrology (Indian Standard Time) Rules, 2026, issued as G.S.R. 761(E), notified 27 August 2026 under Section 52 of the Legal Metrology Act, 2009
- Gazetted IST formats: `HH:MM:SS` (time of day) and `DD-MM-YYYY-HH:MM:SS` (full date-time)
- Traceability requirement: IST is defined as UTC(NPLI) + 05:30:00; timestamps must be reconcilable against the national time scale maintained by CSIR-NPL
- Enforcement deadline per live reference telemetry (`/api/bharat/ist-compliance`): 23 February 2027 (IST) — 69 days remaining at harvest on 16 Dec 2026 (IST); independently recomputed locally: 68.55 whole days

## 3. The operational gap this utility addresses

Default operating-system and cloud images synchronise to foreign NTP sources (`time.windows.com`, `pool.ntp.org`, `time.google.com`, cloud metadata time services) by design. The resulting clocks are typically accurate to milliseconds — in our reproducible single-host benchmark (5 UDP probes per server, 16 Dec 2026), `pool.ntp.org`, `time.nplindia.org`, and `time.nplindia.in` agreed the test host was ~180 ms behind (mean |offset| 192.4 / 182.6 / 180.0 ms respectively). What defaults do not provide is *provenance*: a demonstrable chain to UTC(NPLI). Sectors whose records depend on IST — banking and payment settlement, SEBI-regulated exchange clocks (≤1 µs precision expectation), TEC 5G TDD synchronisation (±1.5 µs), power-grid telemetry and event recorders, telecom billing — currently have no uniform, low-friction way to inventory their peer chains before the deadline. (`docs/benchmarks/README.md` carries the method and the single-host caveat.)

## 4. What the utility does

- **Format validation:** validates `HH:MM:SS` / `DD-MM-YYYY-HH:MM:SS` including real-calendar correctness, and maps traceability sources (`UTC(NPLI)`, CSIR-NPL, NIC-NTP, SAMAY1/2, NAVIC/IRNSS) — SDK + CLI, with Express/Next.js middleware emitting `X-IST-Timestamp` / `X-IST-Compliance-Receipt` headers
- **Peer-chain inventory:** reads host NTP state without a shell (`w32tm` on Windows; `chronyc`/`ntpq`/`timedatectl` on Linux/macOS) and classifies each peer Indian (CSIR-NPL/NIC/NavIC) vs foreign
- **Live drift measurement:** UDP NTP (port 123) probe against `time.nplindia.org` with HTTPS/HTTP `Date`-header fallback; reports per-sample stratum so the chain can be verified independently
- **Evidence artefact:** `npx bharat-ist-audit system-audit --report dossier.html` emits a print-ready dossier — peer chain, ms offset from UTC(NPLI), IST stamp, remediation to `time.nplindia.org`, SHA-256 receipt bound to author/project metadata; exit code 1 on foreign sync makes it CI-gateable
- **Remediation playbooks:** copy-paste configurations for AWS EC2, Google Cloud, Azure, Ubuntu (chrony and systemd-timesyncd), and Windows Server (w32time), all pointing at `time.nplindia.org` and `time.nplindia.in` (`docs/remediation/`)
- **Live reference APIs:** GET/POST validation at `/api/audit/gsr-761` (accepted sources include `utc-npli`, `navic-l1/l5/s`, `gagan`) and countdown/telemetry at `/api/bharat/ist-compliance`; harvester shipped as `scripts/fetch-telemetry.js` for independent re-measurement

## 5. Distribution and licence posture

- Hosted on MeitY OpenForge (`.gov.in`): project portal, official Git repository (v1.1.1), and G.S.R. 761(E)/CSIR-NPL wiki guide
- MIT License; zero runtime dependencies (Node built-ins only); Python, Go, and Java/Spring Boot wrappers hash identical receipt payloads for cross-language verification
- SBOM (CycloneDX) and npm provenance attestation attach at release; `SECURITY.md` provides a public disclosure channel

## 6. What is requested of the Department / NIC

- Consider listing the utility as a non-binding reference (measurement, not certification) alongside transition guidance for G.S.R. 761(E)
- Advise any evidence-field requirements (peer-chain contents, offset reporting, retention) so the dossier schema can align with auditor practice in the Jan–Feb 2027 window
- Identify preferred official source ordering (e.g., `time.nplindia.org` vs `.in`, NIC NTP, NavIC/IRNSS references) for the remediation playbooks' default ordering
- Any NIC-hosted pilot interest (read-only 5-minute audits; no changes without written permission) would be welcomed, with anonymised case-study publication only on permission

## 7. Limitations stated upfront

- The utility measures and reports; it does not certify compliance, and no endorsement by CSIR-NPL, NIC, or the Department is claimed or implied anywhere in the tooling or outreach material
- Benchmark figures are single-host, single-moment measurements (methodology and caveats in `docs/benchmarks/`); they demonstrate provenance-vs-accuracy, not national readiness statistics
- Live-API behaviour (including the `source` slug vocabulary, which differs from the SDK's display labels) is documented from verified interaction on 16 Dec 2026; endpoint operators may evolve schemas before enforcement

## 8. Contact & reproducibility

- Maintainer: Xavier Moorkattil, Project SOVEREIGN-CHRONOS (Mumbai) — https://sovereign-chronos.vercel.app/about
- OpenForge: https://openforge.gov.in/projects/bharat-ist-audit
- Reproduce every figure in this note: `node scripts/fetch-telemetry.js` · `node scripts/benchmark-ntp.js` · `npx bharat-ist-audit system-audit --report dossier.html`

Respectfully submitted for consideration ahead of the 23 February 2027 enforcement date. The maintainer welcomes correction on any regulatory detail above and will align the utility's defaults to Department/NIC guidance if offered.

