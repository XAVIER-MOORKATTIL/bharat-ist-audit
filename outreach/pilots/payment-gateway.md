# Template — Payment gateway / processor (CTO / VP Eng / Compliance)

**Subject:** G.S.R. 761(E) timestamp traceability — 5-min pilot audit for [Company]

Hi [Name] — payment timestamps land in disputes, reconciliations, and RBI/
PCI-adjacent audits. G.S.R. 761(E) expects IST (`DD-MM-YYYY-HH:MM:SS`)
traceable to UTC(NPLI); most infra defaults to foreign NTP pools.

`bharat-ist-audit` verifies format + peer chain (w32tm/chronyc/ntpq), probes
NPL over UDP NTP with the stratum in the reply, and signs a SHA-256 dossier
your auditors can re-verify in any of Node/Python/Go/Java.

Pilot = one host, read-only, 5 minutes, report yours to keep. If useful,
we publish only an anonymized case study with your written OK.

Worth a short call? — Xavier Moorkattil
