# Remediation — Windows Server (w32time)

Point Windows Server at CSIR-NPL Stratum 1 servers (`time.nplindia.org`, `time.nplindia.in`) so IST timestamps trace to UTC(NPLI) ahead of the G.S.R. 761(E) deadline (23 Feb 2027). Run PowerShell / CMD as Administrator. Copy-paste ready.

## Prerequisites

- Administrator rights
- Outbound UDP/123 allowed to the NPL hosts (Windows Firewall egress + upstream edge)
- Domain role matters — see "Domain-joined servers" below before applying

## Standalone server (the kit's canonical commands)

```bat
w32tm /config /manualpeerlist:"time.nplindia.org,0x8 time.nplindia.in,0x8" /syncfromflags:manual /reliable:YES /update
net stop w32time & net start w32time
w32tm /resync /force
w32tm /query /status
w32tm /query /peers
```

- `0x8` = NTP mode flag for the peer list; `/syncfromflags:manual` stops `time.windows.com` defaults from being re-added
- `/reliable:YES` marks this machine as a reliable time source for dependents (only appropriate for designated time servers)

## PowerShell equivalent

```powershell
w32tm /config /manualpeerlist:"time.nplindia.org,0x8 time.nplindia.in,0x8" /syncfromflags:manual /reliable:YES /update
Restart-Service w32time
w32tm /resync /force
w32tm /query /status
w32tm /query /peers
```

## Verify (evidence)

```powershell
w32tm /query /status    # Source should be time.nplindia.org / .in
w32tm /query /peers     # Peer list must show the NPL hosts, not time.windows.com
npx bharat-ist-audit system-audit --report dossier.html
```

- Confirm the dossier verdict is Indian with no foreign flags, offset vs `time.nplindia.org` recorded, SHA-256 receipt present; file before/after dossiers with the change ticket

## Domain-joined servers

- Do NOT override the domain hierarchy on member servers: members sync from the PDC emulator by policy (`syncfromflags:domhier`) — fix the PDC emulator instead, then members inherit the chain
- On the PDC emulator apply the standalone commands above; on members run only:

  ```bat
  w32tm /resync /force
  w32tm /query /peers
  ```

- Verify the PDC's own dossier after the change; member dossiers are downstream evidence

## Notes

- If `w32tm /query /status` fails with `0x80070426` (service not started), run `net start w32time` first — the audit tool surfaces this exact case as a service note
- Group Policy time settings (Computer Configuration → Administrative Templates → System → Windows Time Service) override manual `w32tm /config` on next policy refresh — update the GPO peer list to the NPL hosts so the setting survives
- Hyper-V guests: disable "Time synchronization" integration service so in-guest w32time owns the clock

## Rollback (standalone)

```bat
w32tm /config /syncfromflags:manual /update
w32tm /unregister
w32tm /register
net stop w32time & net start w32time
```
