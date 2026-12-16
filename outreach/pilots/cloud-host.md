# Template — Cloud host / IDC (VP Eng / Platform)

**Subject:** Your NTP defaults vs G.S.R. 761(E) — free 5-min audit for [Company] regions

Hi [Name] — tenants increasingly ask where VM clocks trace to. G.S.R. 761(E)
points IST at UTC(NPLI) (`time.nplindia.org` / `.in`); default images usually
land on foreign pools.

`bharat-ist-audit` gives you (a) peer classification per image/region,
(b) live NPL drift + stratum, (c) a signed dossier you can attach to
compliance packs. Zero runtime deps; CLI + Python/Go/Java SDKs.

Pilot offer: pick one region/host, we audit read-only in 5 minutes and you
keep the report. Anonymized case study only with written permission.

Open to it? — Xavier Moorkattil, bharat-ist-audit
