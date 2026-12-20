# Bharat IST Audit — Architectural DNA (Persistent Guardrails)

This file encodes the immutable architectural DNA of `bharat-ist-audit`. It is always-on; no frontmatter means it cannot be toggled off. Every change, PR, and release MUST satisfy these constraints.

---

## 1. Zero Runtime Dependencies — Hard Invariant

- `package.json` MUST keep `"dependencies": {}` exactly.
- Only Node.js built-in modules (`node:crypto`, `node:fs`, `node:dgram`, `node:https`, `node:http`, `node:os`, `node:child_process`, `node:path`, `node:url`, etc.) may be used at runtime.
- Dev dependencies (test runners, SBOM generators, TypeScript tooling) are allowed in `devDependencies` ONLY.
- Any PR introducing a runtime dependency is automatically rejected.

---

## 2. Strict G.S.R. 761(E) Rule 5 Timestamp Formats

Only two timestamp formats are legally valid under the Legal Metrology (Indian Standard Time) Rules, 2026 (G.S.R. 761(E)):

| Format | Regex | Example |
|--------|-------|---------|
| **Time-only** | `^([01]\d|2[0-3]):([0-5]\d):([0-5]\d)$` | `14:45:00` |
| **Date-time** | `^(0[1-9]|[12]\d|3[01])-(0[1-9]|1[0-2])-(\d{4})-([01]\d|2[0-3]):([0-5]\d):([0-5]\d)$` | `14-12-2026-14:45:00` |

- `validateGsr761Timestamp()` in `index.js` is the canonical validator.
- All generated output, CLI display, web components, badges, and compliance cards MUST use one of these two formats.
- ISO 8601 (`2026-12-14T14:45:00+05:30`) is for internal/programmatic use ONLY; never shown to end users as the "legal" format.

---

## 3. Honest Statutory Disclaimer — Mandatory in All User-Facing Output

Every CLI command, web page, compliance card, badge, dossier, and API response that presents IST compliance information MUST include (or link to) the following disclaimer verbatim:

> **Statutory Authority Notice**  
> `bharat-ist-audit` is an independent, MIT-licensed open-source engineering utility. It is **not** endorsed by, affiliated with, or certified by the Government of India, the Department of Legal Metrology, CSIR-NPL, any RRSL, NIC, or ISRO. It does **not** replace statutory certification, Legal Metrology inspection, or any official compliance determination. All traceability claims reference publicly documented time sources (CSIR-NPL UTC(NPLI), NIC-NTP, NavIC/IRNSS). For legally binding compliance, engage an authorised Legal Metrology officer or RRSL.

- The disclaimer must be visible (not hidden in comments) in all HTML output, web UI, and printed compliance cards.
- CLI commands that emit JSON (`now`, `check`, `system-audit`) should include a `disclaimer` field or reference in the output.

---

## 4. Tests Must Pass Before Any Task Is Marked Complete

- `npm test` MUST exit with code 0 and **zero failures** before any feature, fix, or version bump is considered done.
- New functionality MUST include corresponding unit tests in `test/`.
- The test suite MUST run in CI (GitHub Actions) on Ubuntu, Windows, and macOS without network-dependent flakiness.
- Network-dependent tests (live UDP NTP, HTTPS Date headers) MUST be gated behind an environment variable (`BHARAT_CI_SKIP_NETWORK=1` in CI) so they are skipped in CI but available on manual/local runs.

---

## 5. Version Bump Protocol

- Version follows SemVer. Only patch/minor/major bumps via `npm version` (or manual edit of `package.json`, `CITATION.cff`, `index.js` VERSION, test assertions).
- All version strings across the repo (`package.json`, `CITATION.cff`, `index.js`, test assertions, generated comments in `lib/enforcer.js`, badges in `lib/control-plane.js`, etc.) MUST be updated atomically in the same commit.

---

## 6. Linguistic Plurality — Extensible Across All 22 Eighth Schedule Languages

- All user-facing strings MUST go through `lib/i18n.js` (once implemented).
- Seed locales: English (`en`), Hindi (`hi`), Marathi (`mr`), Tamil (`ta`), Telugu (`te`), Bengali (`bn`), Gujarati (`gu`).
- Remaining 15 languages tracked in `locales/REGISTRY.json` as `"community-needed"`.
- No hardcoded user-facing strings in CLI, web UI, or generated HTML/PDF/SVG.

---

## 7. Zero Tracking, Zero Analytics, Zero Cookies

- No tracking pixels, Google Analytics, Matomo, Sentry, or any telemetry beacons.
- No cookies, localStorage, or IndexedDB usage for analytics.
- No auto-messaging, spam scripts, or unsolicited notifications.

---

## 8. Organic Virality — Embeddable, Shareable, Forkable

- Every component (Web Component `<bharat-ist-clock>`, SVG badge, compliance card) MUST be self-contained, zero-dependency, and work when copy-pasted into any HTML page.
- GitHub Actions, CI templates, and SDK wrappers MUST be usable without modification in downstream repos.

---

## 9. Frugal, Verifiable Trust — Transparent Cryptography

- All cryptographic operations use Node.js built-in `node:crypto` only.
- SHA-256 receipts are deterministic and verifiable offline.
- No external key management services, HSM dependencies, or opaque trust anchors.

---

## 10. India's Digital Public Infrastructure Alignment

- Mobile-first, offline-capable, works on 2G/3G.
- Linguistic plurality (22 languages).
- Zero install for awareness (web portal, embeddable components).
- Honest about authority (statutory disclaimer).
- Community-driven (open translation, good-first-issues, campus adoption kit).

---

*End of Guardrails. Any proposed change violating these rules is automatically out of scope.*