# Live NTP Drift Benchmark

Reproducible live comparison of `pool.ntp.org` vs India's official
CSIR-NPL servers (`time.nplindia.org`, `time.nplindia.in`), measured from a
single host with the same UDP NTP probe the CLI ships.

## Latest run (committed snapshot)

- **When:** 2026-12-16 10:34 IST (`2026-12-16T05:04:56Z`), `DESKTOP-GA8V11R` (win32), Node v24.1.0
- **Method:** 5 UDP probes/host (port 123), 250 ms apart; HTTPS Date fallback if UDP fails
- **Raw data:** [`ntp-comparison.json`](./ntp-comparison.json)

| Host | Mean offset | Median | Jitter (σ) | Mean RTT | Probes OK |
|---|---|---|---|---|---|
| pool.ntp.org | +192.4 ms | +180 ms | 18.2 ms | 39.8 ms | 5/5 |
| time.nplindia.org | +182.6 ms | +181 ms | 7.7 ms | 43.0 ms | 5/5 |
| time.nplindia.in | +180.0 ms | +180 ms | 4.6 ms | 37.2 ms | 5/5 |

**Reading the numbers:** all three agree the local clock is ~180 ms behind —
the pool and NPL agree with each other; the difference is *traceability*, not
accuracy. Offsets converge on the same value from three independent servers,
while the NPL hosts show lower jitter in this run. This is one host, one
moment: re-run before quoting.

## Reproduce

```bash
node scripts/benchmark-ntp.js            # defaults: 5 samples/host, 3s timeout
node scripts/benchmark-ntp.js --samples 10 --timeout 3000
```

Output overwrites `ntp-comparison.json` (keep `generatedAtUtc` to distinguish runs).

## Caveats

- Offset θ = ((t2−t1)+(t3−t4))/2, server-minus-local. **Positive ≈ local clock behind.**
- "Jitter" = stddev of offset samples (not RFC 5905 root dispersion).
- Stratum is reported per-sample from the NTP reply (all three showed stratum 2 here).
- Network path dominates RTT; don't compare RTTs across different networks.
