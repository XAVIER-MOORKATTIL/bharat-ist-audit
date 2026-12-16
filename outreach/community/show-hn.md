# Show HN draft — bharat-ist-audit

## Title (≤80 chars)
Show HN: bharat-ist-audit – G.S.R. 761(E) IST format + UTC(NPLI) NTP drift checker

## URL
https://github.com/XAVIER-MOORKATTIL/bharat-ist-audit

## Body

India recently formalised IST under the Legal Metrology (IST) Rules, 2026
(G.S.R. 761(E)): timestamps must be `HH:MM:SS` / `DD-MM-YYYY-HH:MM:SS` and
traceable to UTC(NPLI) — CSIR-NPL's national time scale. Most Indian servers
instead sync to `time.windows.com` / `pool.ntp.org`, which is fine for drift
but fails the traceability chain the regulation asks for.

`bharat-ist-audit` is a zero-dependency CLI/SDK (Node, with new Python, Go and
Java wrappers) that:

- validates the exact G.S.R. 761(E) formats, including real-calendar checks
  (`31-02-2026-...` fails),
- classifies your actual NTP peers (w32tm / chronyc / ntpq) as Indian
  (CSIR-NPL/NIC/NavIC) vs foreign,
- measures live offset against `time.nplindia.org` over UDP NTP (port 123)
  with an HTTPS Date-header fallback, and reports the *stratum* from the
  reply so you can verify the chain yourself,
- emits a SHA-256-signed compliance dossier (JSON + printable HTML) with
  remediation commands to switch to NPL.

Live benchmark (5 probes/host, this machine): pool.ntp.org and both NPL hosts
agree the clock is ~180 ms behind; NPL showed lower jitter in that run
(4.6–7.7 ms vs 18.2 ms). Numbers + reproduction:
`docs/benchmarks/README.md`.

Every wrapper hashes the same ordered JSON payload, so a receipt minted in
Python verifies in Go/Java/Node (cross-language test vectors in each repo).

Would love feedback on stratum verification edge cases and on whether the
dossier fields match what auditors actually ask Indian fintechs for.

## First comment (post immediately)
Author context + what I'm looking for: (1) NTP stratum/root-distance edge
cases on weird networks, (2) pilot adopters in Indian fintech/e-Governance,
(3) co-maintainers for the Python/Go/Java wrappers.
