# Pitch — YourStory (30-Day Countdown Media Kit)

- **Outlet:** YourStory
- **Desk / angle:** Founder stories, India-first tech, social enterprise & open-source builders
- **Subject line options:**

  - He built a free tool to tell Indian startups what time it really is — before the law asks
  - From Mumbai to MeitY OpenForge: one developer's race against India's atomic-time deadline

- **Timing:** 30-day countdown window (after 24 Jan 2027); founder-led story pegged to the 23 Feb 2027 enforcement date
- **Figures verified:** `outreach/media/telemetry-snapshot.json` harvested 16-12-2026-10:56 IST via `node scripts/fetch-telemetry.js`

---

Hi [Name],

Xavier Moorkattil is a Mumbai-based full-stack and systems engineer who maintains 120+ open-source repositories. This winter he has been doing something unfashionable and quietly radical: making Indian computers prove what time it is.

Under the Legal Metrology (Indian Standard Time) Rules, 2026 (G.S.R. 761(E)), IST timestamps in regulated systems must trace back to CSIR-NPL's UTC(NPLI) — India's atomic time scale in New Delhi — by 23 February 2027. Banks, telecom operators, power utilities and thousands of startups stamp records every second. Almost none can show an auditor where that time actually came from, because default servers quietly sync to foreign pools (`time.windows.com`, `pool.ntp.org`) shipped by global vendors.

So Moorkattil built `bharat-ist-audit`: a zero-dependency, MIT-licensed tool hosted on MeitY OpenForge (`openforge.gov.in` — India's own government open-source forge) that any founder, CTO or compliance officer can run in five minutes:

```bash
npx bharat-ist-audit system-audit --report dossier.html
```

It answers three questions nobody was asking until now: Where does this machine get its time? Is that source Indian (CSIR-NPL / NIC / NavIC) or foreign? And how far has it drifted from `time.nplindia.org` right now? Then it signs the answer with a SHA-256 receipt you can hand to an auditor.

## The human angle for your readers

- **A citizen-built bridge to a national standard:** no ministry tender, no SaaS invoice — an individual maintainer shipping Node, Python, Go and Java versions of the same civic utility so any Indian team can self-audit before February
- **Founder-relevant, immediately:** payment reconciliation, exchange-adjacent systems, telecom billing and grid telemetry all inherit whatever clock the server happened to ship with; remediation guides for AWS, GCP, Azure, Ubuntu and Windows are copy-paste ready in `docs/remediation/`
- **Sovereign infrastructure, demonstrated not declared:** the tool's raw output is a peer chain — either `time.nplindia.org` in New Delhi or a foreign pool. Your readers can run it themselves and see their own chain before quoting the story

## Verified figures you can quote

- **The countdown:** live telemetry shows 69 days to enforcement (deadline 23 Feb 2027 IST); independently recomputed 68.55 days remaining at harvest on 16 Dec 2026
- **The drift:** from one developer machine (5 probes per host), `pool.ntp.org`, `time.nplindia.org` and `time.nplindia.in` all agreed the local clock was ~180 ms behind — 192.4 ms vs 182.6 ms vs 180.0 ms mean |offset|. The clocks agree; the *provenance* differs
- **The stability gap:** jitter 18.2 ms from the global pool vs 7.7 ms and 4.6 ms from CSIR-NPL hosts in the same run (`docs/benchmarks/ntp-comparison.json`)
- **Live proof:** the public validator accepts an Indian traceability source and rejects a foreign pool in real time — a two-curl demonstration your video team can record verbatim

## Story assets on offer

- An on-record founder interview (motivation, the OpenForge-first distribution choice, what pilot audits with fintechs and e-Governance teams have surfaced)
- A reproducible data pack: telemetry snapshot, benchmark JSON, fetcher script and workshop deck for graphics/sidebars
- A guided live audit on a willing startup's staging host (read-only, five minutes, dossier included) — with the founder's permission, never staged

This is open-source civic engineering with no commercial ask: MIT-licensed, zero runtime dependencies, and explicit that it is a non-binding reference utility — not a certification, and not endorsed by CSIR-NPL or NIC. "One Nation, One Time" becomes real when ordinary Indian servers can prove it.

— Xavier Moorkattil, Project SOVEREIGN-CHRONOS (Mumbai) · bharat-ist-audit on MeitY OpenForge

## Links

- About the platform & author: https://sovereign-chronos.vercel.app/about
- Live countdown API: https://sovereign-chronos.vercel.app/api/bharat/ist-compliance
- Workshop: `workshops/45min-ist-compliance/AGENDA-AND-SLIDES.md`

## Sending notes

- Open with the founder, not the regulation; YourStory readers follow builders.
- Offer the live-audit demonstration early — it is the story in one screen-share.
- Keep every number linked to `docs/benchmarks/` or the snapshot; no offline anecdotes as data.
