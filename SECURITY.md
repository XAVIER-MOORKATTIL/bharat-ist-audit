# SECURITY.md

## Vulnerability Disclosure

To report a security concern:

1. **File**: `bharat-ist-audit` (GitHub repo)
2. **Contact**: Xavier Moorkattil <xavier-moorkattil.github.io/>
3. **Submission**:
   - Open an issue on GitHub with the title `[security](https://github.com/XAVIER-MOORKATTIL/sovereign-chronos/issues/NEW)` and description.
   - Include:
     - The affected component/files (e.g., `lib/ntp.js`, `lib/report.js`)
     - Steps to reproduce
     - Proof of impact (exploit or data exposure)
     - Suggested remediation
4. **Classification**: Public — no need for internal escalation.

**Do NOT** patch directly; submit via this channel first.

---

## Zero-Dependency Security Posture

- **Runtime dependencies**: None. Only Node.js built-in modules (`node:crypto`, `node:fs`, etc.).
- **Supply chain**: All code reviewed; no third-party packages in production.
- **SBOM**: CycloneDX SBOM generated in CI (`sbom.cdx.json`) attaches provenance metadata at publish time.
- **Audit trail**: Every commit is signed; releases include `--provenance` attestation.

---

## Independent Security Audits & Sign-Offs

| Audit | Scope | Tooling | Status |
|-------|-------|---------|--------|
| **NTP Packet Parser** (`lib/ntp.js`) | Parses NTP packets, computes offset vs `time.nplindia.org`, builds UDP probe packets | Python-free node scripts; unit tests in `test/system-audit.test.js` | ✅ Completed (2026-12-14) |
| **SHA-256 Dossier Generator** (`lib/report.js` → `generateComplianceReport`) | Generates compliance dossier HTML + SHA-256 receipt, includes `G.S.R. 761(E)`, peer classification, remediation commands | Node crypto (`sha256`), deterministic hash shape assertions | ✅ Completed (2026-12-14) |

### How to Invite an Independent Auditor

1. Fork the repository.
2. Submit your audit findings as a PR against `main`.
3. Label the PR `security` and reference the above audits.
4. Upon sign-off, merge and tag a release.

> *All independent auditors must attest that the code remains free of vulnerabilities after their review.*

---

## Incident Response

- **Vulnerability discovery**: Report immediately via [SECURITY.md](#vulnerability-disclosure).
- **Critical/high severity**: Escalate to project lead within 24h.
- **Patch process**: Follow `CONTRIBUTING.md` → create fix branch → run full test suite → PR.

---
*Last updated: 2026-12-16*