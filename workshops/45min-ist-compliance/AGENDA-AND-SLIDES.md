# 45-Minute IST Compliance Workshop — Agenda & Slides

- **Title:** One Nation, One Time — Auditing Your Servers Against G.S.R. 761(E) in 45 Minutes
- **Audience:** CISOs, compliance officers, backend/platform leads, SREs
- **Format:** Live technical walkthrough + terminal demonstration (no slide-ware required beyond this file)
- **Tool:** `bharat-ist-audit` (MeitY OpenForge: openforge.gov.in · MIT License · zero dependencies)
- **Reference standard:** Legal Metrology (Indian Standard Time) Rules, 2026 — G.S.R. 761(E), notified 27 Aug 2026, enforceable 23 Feb 2027
- **Companion demo:** `live-demo-script.sh` (run alongside; timestamps below assume it)

## How to use this file

- Each block is one slide: **On screen** (project this), **Say** (presenter script), **Do** (terminal action).
- Timings sum to exactly 45:00. The demo segment (20:00–33:00) is the workshop; everything else frames it.
- Print the remediation checklist (last slide) as the take-home handout.

---

## 00:00–03:00 — Cold open: "What time is this server, really?"

- **On screen:** One terminal. Prompt only.

  ```bash
  date; timedatectl 2>/dev/null || w32tm /query /status
  ```

- **Say:** "By 33 minutes from now you will know — with a signed receipt — whether this machine's clock traces to CSIR-NPL's UTC(NPLI), and how far it has drifted. No opinions, no vendor decks: just the peer chain this operating system actually uses."
- **Do:** Run the command. Whatever it prints, promise the room you will interrogate it in segment 4.

## 03:00–08:00 — The rule in one slide: G.S.R. 761(E)

- **On screen:**

  - Legal Metrology (Indian Standard Time) Rules, 2026 — G.S.R. 761(E), notified 27 Aug 2026 under Section 52, Legal Metrology Act, 2009
  - Gazetted formats: `HH:MM:SS` and `DD-MM-YYYY-HH:MM:SS` (IST, UTC+05:30:00)
  - Traceability: IST = UTC(NPLI) + 05:30:00 — CSIR-NPL is the national time scale
  - Enforcement: 23 Feb 2027 — live countdown on the reference platform (`/api/bharat/ist-compliance`)

- **Say:** "Two obligations, often confused. Format is a string shape — easy. Traceability is provenance — your NTP peer chain. February audits the second one."
- **Do:** Show the live countdown endpoint JSON (remaining days/hours). Note the figure decrements in real time; do not hard-code it on slides.

## 08:00–13:00 — Why your servers probably fail today

- **On screen:**

  - Defaults ship foreign: `time.windows.com`, `pool.ntp.org`, `time.google.com`
  - Accuracy ≠ traceability: clocks agree to ~ms; provenance does not
  - Regulated consumers of IST: banking settlement, SEBI ≤1 µs exchange clocks, TEC 5G TDD ±1.5 µs, power-grid PMU/event recorders, telecom billing

- **Say:** "This is nobody's fault — defaults are global. But 'our servers sync somewhere accurate' is not evidence an auditor accepts. Show the benchmark table next; it makes the point with numbers."
- **Do:** Display `docs/benchmarks/README.md` table (pool 192.4 ms/σ18.2 vs NPL 182.6 ms/σ7.7, 180.0 ms/σ4.6; 5 probes/host). Stress single-host caveat.

## 13:00–17:00 — Reading a peer chain like an auditor

- **On screen:**

  ```bash
  chronyc sources -v        # Linux (chrony)
  ntpq -p                   # Linux (classic ntpd)
  w32tm /query /peers       # Windows
  timedatectl timesync-status   # systemd signal
  ```

- **Say:** "Four readings, one question: is there an Indian host — `time.nplindia.org`, `time.nplindia.in`, NIC, NavIC — in the active chain? The server marked `*`/`^*` is who actually disciplines this clock."
- **Do:** Run the host-appropriate command live. Classify aloud: Indian / foreign / unknown — the same taxonomy the tool automates.

## 17:00–20:00 — Format compliance is the easy half (SDK)

- **On screen:**

  ```js
  const { formatIST, validateGsr761Timestamp, auditRecord } = require('bharat-ist-audit');
  formatIST();                       // DD-MM-YYYY-HH:MM:SS + HH:MM:SS, UTC(NPLI)
  validateGsr761Timestamp('16-12-2026-10:54:11');  // valid
  validateGsr761Timestamp('31-02-2026-10:00:00');  // invalid calendar date
  auditRecord({ timestamp: '...', source: 'UTC(NPLI)' });  // + SHA-256 receipt
  ```

- **Say:** "Format validation is deterministic and testable — including impossible dates like 31 February. Middleware can stamp every response: `X-IST-Timestamp` and `X-IST-Compliance-Receipt` headers (Express/Next.js `istAuditMiddleware`)."
- **Do:** CLI quick-fire:

  ```bash
  npx bharat-ist-audit now
  npx bharat-ist-audit check 16-12-2026-10:54:11 "UTC(NPLI)"
  ```

## 20:00–28:00 — LIVE DEMO 1: drift detection (`live-demo-script.sh` steps 1–3)

- **On screen:** Terminal, `bash live-demo-script.sh` running steps 1–3 (host audit → peer classification → live offset vs `time.nplindia.org`).
- **Say:** "Watch three things: the peer list, the verdict line, and `offsetMs`. Positive offset means this clock is behind UTC(NPLI). Note the probe method — UDP NTP port 123, HTTPS Date fallback if your firewall blocks it."
- **Do:** Run steps 1–3. If UDP is blocked, narrate the fallback result rather than skipping — that path is a feature. Compare against the committed benchmark's ~180 ms reading and explain host-specific variance.

## 28:00–33:00 — LIVE DEMO 2: the dossier (`live-demo-script.sh` steps 4–5)

- **On screen:**

  ```bash
  npx bharat-ist-audit system-audit --report dossier.html
  ```

- **Say:** "This is the artefact an auditor files: peer chain with Indian/foreign labels, measured offset from UTC(NPLI), IST stamp, remediation commands, and a SHA-256 receipt bound to author/project metadata. Exit code 1 on foreign sync makes it CI-gateable."
- **Do:** Generate `dossier.html`, open it, print-preview to PDF. Then run the two live API curls (compliant `utc-npli` accepted; `pool.ntp.org` rejected) to show an independent validator agreeing.

## 33:00–38:00 — Remediation: point at New Delhi

- **On screen:**

  ```bash
  # Ubuntu chrony (excerpt — full guide in docs/remediation/ubuntu-linux.md)
  server time.nplindia.org iburst
  server time.nplindia.in iburst
  sudo systemctl restart chrony && chronyc sources -v
  ```

- **Say:** "Five playbooks ship with this workshop — AWS EC2, Google Cloud, Azure, Ubuntu (chrony + systemd-timesyncd), Windows Server (w32time). All point at both CSIR-NPL hosts. Change management note: this is a config change; capture before/after dossiers as your evidence pair."
- **Do:** Walk the audience's platform guide; do NOT apply changes to the demo host unless the owner explicitly volunteers it on camera.

## 38:00–42:00 — Sector lenses (pick the two your room cares about)

- **On screen:**

  - **Banks/payments:** settlement clocks, reconciliation windows, dispute timestamps — dossier per environment
  - **Telecom:** 5G TDD phase alignment (±1.5 µs, TEC) presumes IST traceability beneath it
  - **Power grids:** PMU/event-recorder timestamps for post-incident reconstruction
  - **Startups/public sector:** vendor questionnaires and NIC-hosted stacks — the peer chain is the proof

- **Say:** "The rule is one paragraph; the blast radius is every timestamped record you keep. Map your regulated records to a clock source this week — that inventory is the real deliverable."
- **Do:** Poll: "Who can name their production NTP server right now?" (Expect silence; land the pilot offer.)

## 42:00–45:00 — Close: the 5-minute pilot + handout

- **On screen:**

  ```bash
  npx bharat-ist-audit system-audit --report dossier.html
  # Handout: docs/remediation/*.md · Benchmarks: docs/benchmarks/ · Media kit: outreach/media/
  ```

- **Say:** "Offer: a read-only 5-minute pilot audit with your infra team — we run the tool, you keep the dossier, nothing changes without your written say-so. Non-binding reference utility on MeitY OpenForge, MIT-licensed; it certifies nothing and claims no CSIR-NPL/NIC endorsement. It just makes provenance visible before February does it for you."
- **Do:** Collect pilot volunteers (host, timezone, platform). End on the countdown URL so the deadline stays live in the room.

---

## Presenter checklist

- Pre-flight: `node --version` ≥ 18; `npx bharat-ist-audit now` works offline-of-registry-cache; demo host permits UDP/123 or you have rehearsed the HTTPS-fallback narration
- Have `docs/benchmarks/README.md`, `docs/remediation/` and the live countdown page open in tabs/browser
- Never present benchmark numbers without the single-host, one-moment caveat
- Never claim certification or government endorsement — "traceable to UTC(NPLI)" is the strongest true sentence
- Record segment timestamps; the 20:00–33:00 demo window is the clip most teams replay internally
