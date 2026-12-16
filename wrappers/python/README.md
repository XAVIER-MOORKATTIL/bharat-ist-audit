# bharat-ist-audit (Python)

Zero-runtime-dependency Python companion to the Node.js `bharat-ist-audit` CLI.
Validates `HH:MM:SS` / `DD-MM-YYYY-HH:MM:SS` IST timestamps against
Legal Metrology (IST) Rules, 2026 — G.S.R. 761(E), and probes UTC(NPLI)
via `time.nplindia.org` / `time.nplindia.in`.

```python
from bharat_ist_audit import audit_record, format_ist, measure_offset

print(audit_record("14-12-2026-14:45:00", "UTC(NPLI)"))
print(format_ist())
print(measure_offset())  # UDP NTP, HTTPS Date fallback
```

Cross-language guarantee: `coherenceReceiptSha256` and the dossier SHA-256
hash the same ordered JSON payload as the Node.js core, so a receipt minted
in Python verifies identically in Node, Go, and Java.
