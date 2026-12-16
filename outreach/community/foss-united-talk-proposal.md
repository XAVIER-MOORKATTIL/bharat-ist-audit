# FOSS United talk proposal draft

**Title:** Whose clock is it anyway? G.S.R. 761(E), UTC(NPLI), and auditing
India's NTP traceability with a zero-dependency CLI

**Format:** 20-min talk + 10-min demo/Q&A (or 40-min workshop variant)

**Abstract:**
India's Legal Metrology (IST) Rules, 2026 make UTC(NPLI) — CSIR-NPL's
national time scale — the legal reference for IST, with a mandated
`DD-MM-YYYY-HH:MM:SS` format. Yet most Indian infrastructure syncs to foreign
NTP pools by default. This talk walks through auditing real machines: NTP
stratum verification from the wire (UDP probes, offset θ, root distance),
peer classification across w32tm/chronyc/ntpq, a live pool-vs-NPL benchmark,
and emitting a SHA-256-signed compliance dossier. We close with the
multi-language story: identical ordered-JSON receipts across Node, Python,
Go and Java wrappers, verified by shared cross-language test vectors.

**Takeaways:**
1. How to check where your servers actually get time (5 commands).
2. NTP maths that fits on one slide: θ = ((t2−t1)+(t3−t4))/2.
3. Why traceability ≠ accuracy — and why auditors care.
4. Building byte-identical hashing across four languages.

**Demo:** live `system-audit` + benchmark against pool.ntp.org vs
time.nplindia.org; one receipt verified in Python.

**Speaker:** Xavier Moorkattil — maintainer, bharat-ist-audit
(Project SOVEREIGN-CHRONOS). Repo:
https://github.com/XAVIER-MOORKATTIL/bharat-ist-audit

**Audience:** infra/platform engineers, fintech compliance-curious devs,
open-source maintainers. Prerequisites: none beyond having seen `chronyc`.
