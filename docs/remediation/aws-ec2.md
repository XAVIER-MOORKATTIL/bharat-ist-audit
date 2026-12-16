# Remediation — AWS EC2 (Amazon Linux / Ubuntu on EC2)

Point EC2 instances at CSIR-NPL Stratum 1 servers (`time.nplindia.org`, `time.nplindia.in`) so IST timestamps trace to UTC(NPLI) ahead of the G.S.R. 761(E) deadline (23 Feb 2027). Copy-paste ready; run with sudo where shown.

## Prerequisites

- sudo access on the instance
- Outbound UDP/123 allowed to `time.nplindia.org` and `time.nplindia.in` (security group/NACL egress)
- Decide your time daemon first: Amazon Time Sync (chrony) on Amazon Linux, or `systemd-timesyncd` on Ubuntu images — remove the other if both run

## Option A — Amazon Linux 2023 / AL2 (Amazon Time Sync, chrony)

```bash
sudo dnf install -y chrony        # AL2023; AL2: sudo yum install -y chrony
sudo cp /etc/chrony.conf /etc/chrony.conf.bak
sudo tee /etc/chrony/chrony.conf >/dev/null <<'EOF'
server time.nplindia.org iburst
server time.nplindia.in iburst
driftfile /var/lib/chrony/drift
makestep 1.0 3
rtcsync
logdir /var/log/chrony
EOF
sudo systemctl enable --now chronyd
chronyc sources -v
sudo timedatectl set-ntp true
```

## Option B — Ubuntu on EC2 (systemd-timesyncd)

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

## Option C — Ubuntu on EC2 (chrony)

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
```

## Verify (evidence)

```bash
chronyc sources -v              # expect ^* time.nplindia.org or time.nplindia.in
timedatectl timesync-status     # systemd: Server: nplindia host
npx bharat-ist-audit system-audit --report dossier.html
```

- Open `dossier.html` → confirm verdict is Indian/mixed (no `foreign` flags), offset vs `time.nplindia.org` recorded, SHA-256 receipt present
- File the dossier and this config diff together as your before/after evidence pair

## EC2-specific notes

- Amazon VPC does not intercept NTP by default; do NOT use the VPC router address (`169.254.169.123`) as your source — it only helps inside the VPC and breaks the UTC(NPLI) traceability chain this playbook establishes
- If your AMIs use Amazon Time Sync, keep chrony and simply replace the server lines — see Option A
- Launch templates / ASGs: bake the config into the AMI or user-data so replacements inherit it; audit one instance per launch-template version
- Windows EC2: follow `windows-server.md` (w32time) instead of the Linux steps above

## Rollback

```bash
sudo cp /etc/chrony.conf.bak /etc/chrony.conf   # or the chrony/chrony.conf.bak path
sudo systemctl restart chronyd                  # or: restart chrony / systemd-timesyncd
```
