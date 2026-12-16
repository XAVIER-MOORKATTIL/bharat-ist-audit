# Remediation — Ubuntu Linux (chrony and systemd-timesyncd)

Point Ubuntu hosts at CSIR-NPL Stratum 1 servers (`time.nplindia.org`, `time.nplindia.in`) so IST timestamps trace to UTC(NPLI) ahead of the G.S.R. 761(E) deadline (23 Feb 2027). Pick ONE daemon — chrony (recommended for servers) or systemd-timesyncd (default simple client).

## Prerequisites

- sudo access
- Outbound UDP/123 reachable to the NPL hosts
- Know which daemon is active before changing anything:

  ```bash
  timedatectl | grep -i -E 'ntp|synchron'
  systemctl status chrony systemd-timesyncd --no-pager | head -40
  ```

## Option A — chrony (recommended)

```bash
sudo apt-get update && sudo apt-get install -y chrony
sudo cp /etc/chrony/chrony.conf /etc/chrony/chrony.conf.bak
sudo tee /etc/chrony/chrony.conf >/dev/null <<'EOF'
server time.nplindia.org iburst
server time.nplindia.in iburst
driftfile /var/lib/chrony/drift
makestep 1.0 3
rtcsync
logdir /var/log/chrony
EOF
sudo systemctl restart chrony
chronyc sources -v
chronyc tracking
```

- `iburst` sends a quick burst at startup so the first sync is fast
- `makestep 1.0 3` allows a step correction >1s during the first 3 minutes after boot (log corrections in change records)
- Expect `^*` (selected) on one NPL host and `^+` (candidate) on the other

## Option B — systemd-timesyncd

```bash
sudo timedatectl set-ntp true
sudo mkdir -p /etc/systemd/timesyncd.conf.d
sudo tee /etc/systemd/timesyncd.conf.d/npl.conf >/dev/null <<'EOF'
[Time]
NTP=time.nplindia.org time.nplindia.in
FallbackNTP=time.nplindia.org time.nplindia.in
EOF
sudo systemctl restart systemd-timesyncd
timedatectl timesync-status
timedatectl
```

- If timesyncd was previously configured in `/etc/systemd/timesyncd.conf`, the drop-in above overrides `NTP=` for audit clarity — keep one source of truth

## Verify (evidence)

```bash
chronyc sources -v                 # chrony path
timedatectl timesync-status        # timesyncd path; expect Server: *.nplindia.*
npx bharat-ist-audit system-audit --report dossier.html
```

- Confirm: verdict Indian, no foreign peers (`time.windows.com`, `pool.ntp.org`, `time.google.com`), offset vs `time.nplindia.org` recorded, SHA-256 receipt present
- Keep the before/after pair: pre-change dossier + this config diff + post-change dossier

## Notes

- Do not run chrony and timesyncd discipliners simultaneously — disable the unused one (`sudo systemctl disable --now systemd-timesyncd` when standardising on chrony)
- Containers inherit the host clock disciplines; audit hosts, not containers
- Hypervisor guests: disable host time-sync injection (VMware Tools / Hyper-V) so the in-guest daemon owns the clock

## Rollback

```bash
sudo cp /etc/chrony/chrony.conf.bak /etc/chrony/chrony.conf   # chrony path
sudo systemctl restart chrony
# timesyncd path:
sudo rm /etc/systemd/timesyncd.conf.d/npl.conf
sudo systemctl restart systemd-timesyncd
```
