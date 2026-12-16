# G.S.R. 761(E) Government & Institutional Adaptation Profile (v2.1.0)

This document specifies the v2.1.0 Institutional & Government Adaptation Profile for **`bharat-ist-audit`**, designed for Ministries, Public Sector Undertakings (PSUs), National Informatics Centre (NIC) hosted infrastructure, and regulated entities adhering to the Legal Metrology (Indian Standard Time) Rules, 2026 (G.S.R. 761(E)).

---

## 1. Sovereign Intranet Timing & Endpoint Restriction (`--gov-intranet`)

Under G.S.R. 761(E) enforcement guidelines, critical government infrastructure must synchronize exclusively with certified Indian national time scales (`UTC(NPLI)`). To prevent accidental or malicious fallback to foreign public time pools (e.g. `time.windows.com`, `pool.ntp.org`), the CLI and SDK support the `--gov-intranet` flag.

When enabled (`--gov-intranet` or `{ govIntranet: true }`), network offset measurement probes are strictly restricted to approved Indian sovereign endpoints:
1. **CSIR-NPL (New Delhi)**: `time.nplindia.org`, `time.nplindia.in`
2. **National Informatics Centre (NIC)**: `ntp.nic.in`
3. **Regional Reference Standards Laboratories (RRSL 5-Lab Network)**:
   - Bengaluru: `rrsl.bengaluru.gov.in`
   - Bhopal: `rrsl.bhopal.gov.in`
   - Bhubaneswar: `rrsl.bhubaneswar.gov.in`
   - Faridabad: `rrsl.faridabad.gov.in`
   - Ahmedabad: `rrsl.ahmedabad.gov.in`

Any probe directed outside these approved sovereign endpoints while `--gov-intranet` is active returns a deterministic compliance failure (`success: false`, restriction error).

---

## 2. Institutional Inspection Header & eSign/DSC Metadata (`--entity-id`)

When generating compliance reports (`system-audit --report dossier.html --entity-id GOV-NIC-042 --gov-intranet`), the HTML dossier features the official **Institutional Inspection Header**:
- **Entity ID**: Unique government department / PSU identifier (e.g., `GOV-NIC-042`).
- **Sovereign Time Profile**: `UTC(NPLI) — CSIR-NPL, NIC & RRSL 5-Lab Intranet`.
- **CERT-In 2023 Correlation Status**: Verified compliant with CERT-In cybersecurity guidelines for time synchronization.
- **Detached eSign/DSC Verification Metadata**: Cryptographic verification seal (SHA-256 algorithm issued by Project SOVEREIGN-CHRONOS Sovereign Time Authority).
- **Deterministic SHA-256 Receipt**: Cryptographic receipt preserving compliance proof and author attribution.

---

## 3. SIEM JSON Fleet Export (`fleet-audit --format siem-json`)

For automated Security Information and Event Management (SIEM) ingestion (Splunk, Elastic, QRadar, etc.), `fleet-audit` supports `--format siem-json`:
- Emits structured UTC(NPLI)-stamped JSON log records for each target in the fleet.
- Includes per-host leaf hashes and a master SHA-256 Merkle summary hash.
- Author attribution: **Xavier Moorkattil** (ORCID: `0000-0002-6525-1631`).

---

## 4. Usage Examples

```bash
# Run system audit restricted to government sovereign intranet with Entity ID
npx bharat-ist-audit system-audit --gov-intranet --entity-id GOV-MIN-01 --report dossier.html

# Run fleet audit exporting SIEM JSON records with Merkle master hash
npx bharat-ist-audit fleet-audit --targets hosts.json --gov-intranet --format siem-json --report fleet-siem.json
```

---
*Created by **Xavier Moorkattil** (ORCID: `0000-0002-6525-1631`) — Project SOVEREIGN-CHRONOS.*
