# Remediation — Microsoft Azure (VMs)

Point Azure Linux VMs at CSIR-NPL Stratum 1 servers (`time.nplindia.org`, `time.nplindia.in`) so IST timestamps trace to UTC(NPLI) ahead of the G.S.R. 761(E) deadline (23 Feb 2027). Copy-paste ready.

## Prerequisites

- sudo access on the VM
- Outbound UDP/123 allowed to the NPL hosts (default NSG egress allows it; check custom rules)
- Know that Azure's default platform time source is the host (`169.254.169.254` / `time.windows.com` class) — the steps below deliberately replace that default with CSIR-NPL sources for traceability

## Ubuntu / Debian (systemd-timesyncd)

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

## Ubuntu / RHEL (chrony)

```bash
sudo apt-get install -y chrony        # Ubuntu/Debian; RHEL: sudo dnf install -y chrony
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

## Verify (evidence)

```bash
chronyc sources -v              # expect ^* time.nplindia.org or time.nplindia.in
timedatectl timesync-status     # Server: nplindia host
npx bharat-ist-audit system-audit --report dossier.html
```

- Confirm the dossier verdict is Indian (no foreign flags), offset vs `time.nplindia.org` is recorded, and the SHA-256 receipt is present — save it with the config diff

## Azure-specific notes

- Do NOT point at the Azure host time source (`169.254.169.254`) if you need the UTC(NPLI) chain — it is the default this playbook replaces
- VMSS / managed images: bake the config into the image or an Ansible/custom-script extension so new instances inherit it; audit one instance per image version
- Azure Database / managed services expose their own clock behaviour — for those, capture the provider's documented time source in your evidence file and apply these steps to your own VMs/workloads
- Windows Server on Azure: follow `windows-server.md` (w32time)

## Rollback

```bash
sudo rm /etc/systemd/timesyncd.conf.d/npl.conf
sudo systemctl restart systemd-timesyncd
# chrony rollback:
sudo cp /etc/chrony/chrony.conf.bak /etc/chrony/chrony.conf
sudo systemctl restart chrony
```
