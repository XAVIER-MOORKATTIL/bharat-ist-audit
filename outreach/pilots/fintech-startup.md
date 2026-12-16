# Template — Fintech startup (CTO / VP Engineering)

**Subject:** 5-min check: where does [Company]'s IST actually come from?

Hi [Name] — quick one. Under G.S.R. 761(E) (Legal Metrology IST Rules,
2026), timestamps in regulated fintech flows should trace to UTC(NPLI)
(CSIR-NPL), not default foreign NTP pools.

I maintain `bharat-ist-audit` (zero-dependency; Node/Python/Go/Java) which
checks your peers + live drift vs `time.nplindia.org` and emits a signed
dossier. In my benchmark all servers agreed within ~180 ms — the gap is
traceability, which auditors increasingly ask about.

Open to a read-only 5-min audit on a call this week? No stack changes;
you keep the report either way.

— Xavier Moorkattil, bharat-ist-audit
github.com/XAVIER-MOORKATTIL/bharat-ist-audit
