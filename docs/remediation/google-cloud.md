# Remediation — Google Cloud (Compute Engine)

Point Compute Engine VMs at CSIR-NPL Stratum 1 servers (`time.nplindia.org`, `time.nplindia.in`) so IST timestamps trace to UTC(NPLI) ahead of the G.S.R. 761(E) deadline (23 Feb 2027). Copy-paste ready.

## Prerequisites

- sudo access on the VM
- Outbound UDP/123 allowed to the NPL hosts (default VPC egress allows it; check custom firewall rules)
- Know your image's daemon: `google-clock-sync` may be installed on some images — the steps below replace its server list with chrony/timesyncd sources; do not run two discipliners

## Debian / Ubuntu (systemd-timesyncd)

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
```

## Debian / Ubuntu / RHEL (chrony)

```bash
sudo apt-get install -y chrony        # Debian/Ubuntu; RHEL: sudo dnf install -y chrony
sudo cp /etc/chrony/chrony.conf /etc/chrony/chrony.conf.bak
sudo tee /etc/chrony/chrony.conf >/dev/null <<'EOF'
server time.nplindia.org iburst
server time.nplindia.in iburst
driftfile /var/lib/chrony/drift
makestep 1.0 3
rtcsync
logdir /var/log/chrony
EOF
sudo systemctl restart chrony        # RHEL: sudo systemctl restart chronyd
chronyc sources -v
```

## If `google-clock-sync` is present

```bash
systemctl status google-clock-sync    # check whether it is active
sudo systemctl disable --now google-clock-sync
```

- Only disable it after the chrony/timesyncd verification below shows an NPL peer selected (`^*`)
- Two active discipliners fight; one clean chain is the audit goal

## Verify (evidence)

```bash
chronyc sources -v              # expect ^* time.nplindia.org or time.nplindia.in
timedatectl timesync-status     # systemd: Server: nplindia host
npx bharat-ist-audit system-audit --report dossier.html
```

- Confirm the dossier verdict shows Indian sync and no foreign flags, with the offset vs `time.nplindia.org` and SHA-256 receipt recorded

## GCE-specific notes

- Google Cloud's metadata-server time source (`time.google.com` via `google-clock-sync`) is excellent engineering but foreign provenance — replace it per above for G.S.R. 761(E) traceability
- Instance templates / MIGs: put the config in the startup script or image so replacements inherit it:

  ```bash
  # startup-script snippet (runs as root at boot)
  mkdir -p /etc/systemd/timesyncd.conf.d
  printf '[Time]\nNTP=time.nplindia.org time.nplindia.in\nFallbackNTP=time.nplindia.org time.nplindia.in\n' > /etc/systemd/timesyncd.conf.d/npl.conf
  systemctl restart systemd-timesyncd
  ```

- Windows Server on GCE: follow `windows-server.md` (w32time)

## Rollback

```bash
sudo cp /etc/chrony/chrony.conf.bak /etc/chrony/chrony.conf
sudo systemctl restart chrony        # and re-enable google-clock-sync if you disabled it
```
