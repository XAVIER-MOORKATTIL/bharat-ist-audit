# LinkedIn launch draft

## Post

🇮🇳 India's official time is UTC(NPLI) — maintained by CSIR-NPL. The Legal
Metrology (IST) Rules, 2026 (G.S.R. 761(E)) now require IST timestamps to be
traceable to it.

But most Indian servers still sync to foreign NTP pools by default.

So I built **bharat-ist-audit**: a zero-dependency tool that (1) validates the
G.S.R. 761(E) timestamp format, (2) shows whether your systems actually sync
to Indian NPL/NIC/NavIC servers, and (3) measures live drift against
`time.nplindia.org` — then generates a signed compliance dossier.

Live benchmark from my machine: pool.ntp.org and both NPL hosts agree the
clock is ~180 ms behind (NPL jitter lower in that run). Accuracy was never
the issue — traceability is.

Now available in Node.js, Python, Go, and Java/Spring Boot.

Looking to pilot this with Indian fintechs, payment gateways, and
e-Governance teams — a 5-minute audit, no changes to your stack.

🔗 github.com/XAVIER-MOORKATTIL/bharat-ist-audit

#OpenSource #FintechIndia #DigitalIndia #CSIRNPL #TimeSync #GSSR761

## Posting notes
- Pin benchmarks link (docs/benchmarks/README.md) in first comment.
- Tag: CSIR-NPL / NIC ecosystem only if prior interaction exists; no cold tags.
- Repost window: Tue–Thu morning IST.
