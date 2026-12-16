# r/developersIndia draft — practical guide with live numbers

## Title
Your server clock probably syncs to Microsoft/US pools — India has an official time server, and checking takes 5 seconds

## Body

Quick practical one. Under the Legal Metrology (IST) Rules, 2026
(G.S.R. 761(E)), IST timestamps should be traceable to UTC(NPLI) — CSIR-NPL's
time scale — and formatted `DD-MM-YYYY-HH:MM:SS`. I audited a few machines and
most default to `time.windows.com` or `pool.ntp.org`.

### The 5-second check

```bash
npx bharat-ist-audit system-audit        # peers + live offset vs NPL
```

### What I actually measured (5 probes/host, from my machine in India)

| Host | Mean offset | Jitter | RTT |
|---|---|---|---|
| pool.ntp.org | +192.4 ms | 18.2 ms | 39.8 ms |
| time.nplindia.org | +182.6 ms | 7.7 ms | 43.0 ms |
| time.nplindia.in | +180.0 ms | 4.6 ms | 37.2 ms |

All three agree my clock is ~180 ms behind — so this isn't about accuracy,
it's about the traceability chain (and, in this run, NPL jitter was lower).
Full raw JSON + how to reproduce: `docs/benchmarks/` in the repo.

### Switching (Linux example)

```bash
echo "server time.nplindia.org iburst" | sudo tee -a /etc/chrony/chrony.conf
sudo systemctl restart chronyd
chronyc sources -v
```

Windows: `w32tm /config /manualpeerlist:"time.nplindia.org,0x8 time.nplindia.in,0x8" ...`
(the tool prints the exact commands for your OS).

Repo (Node + new Python/Go/Java wrappers, zero runtime deps):
https://github.com/XAVIER-MOORKATTIL/bharat-ist-audit

Curious — had anyone here actually audited where their prod servers sync?
