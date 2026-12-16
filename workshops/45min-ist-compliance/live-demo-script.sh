#!/usr/bin/env bash
# live-demo-script.sh — 45-minute IST compliance workshop, live terminal demo.
#
# Reproducible walkthrough: drift detection -> remediation preview ->
# `npx bharat-ist-audit system-audit --report dossier.html`.
#
# Safety: READ-ONLY by default. This script never changes NTP configuration.
# Remediation commands are printed for discussion only (see docs/remediation/).
# Requires: Node >= 18 (built-in fetch/UDP probe), bash, curl (step 5, optional).
# Usage:  bash live-demo-script.sh [--step N]   (N = run only that step)
set -u

BASE="https://sovereign-chronos.vercel.app"
REPORT="${REPORT:-dossier.html}"
ONLY=""
[ "${1:-}" = "--step" ] && ONLY="${2:-}"

step() { [ -z "$ONLY" ] || [ "$ONLY" = "$1" ]; }
hdr() { printf '\n=== STEP %s: %s ===\n' "$1" "$2"; }

# --- STEP 1: host sanity + current IST stamp -------------------------------
if step 1; then
  hdr 1 "Host sanity + G.S.R. 761(E) IST stamp"
  echo "host: $(hostname)  node: $(node --version 2>/dev/null || echo 'MISSING - install Node >= 18')"
  echo "--- npx bharat-ist-audit now"
  npx -y bharat-ist-audit now || node bin/cli.js now
fi

# --- STEP 2: format validation (pass + impossible-date fail) ---------------
if step 2; then
  hdr 2 "Format validation: DD-MM-YYYY-HH:MM:SS / HH:MM:SS"
  echo "--- compliant record (expect exit 0)"
  npx -y bharat-ist-audit check 16-12-2026-10:54:11 "UTC(NPLI)" || node bin/cli.js check 16-12-2026-10:54:11 "UTC(NPLI)"
  echo "--- impossible calendar date 31-02 (expect exit 1, invalid)"
  npx -y bharat-ist-audit check 31-02-2026-10:00:00 "UTC(NPLI)" || node bin/cli.js check 31-02-2026-10:00:00 "UTC(NPLI)"
  echo "(exit 1 above is the demo working as designed)"
fi

# --- STEP 3: system audit JSON (peer chain + live offset vs NPL) ----------
if step 3; then
  hdr 3 "System audit: peers + live offset vs time.nplindia.org"
  echo "--- npx bharat-ist-audit system-audit   (exit 1 = foreign sync detected)"
  npx -y bharat-ist-audit system-audit || node bin/cli.js system-audit
  echo "(read: verdict, foreignSyncDetected, networkOffset.offsetMs, remediation[])"
fi

# --- STEP 4: remediation preview (printed only, never executed) ------------
if step 4; then
  hdr 4 "Remediation preview (PRINTED ONLY - apply via docs/remediation/)"
  echo "Windows (w32time):"
  echo '  w32tm /config /manualpeerlist:"time.nplindia.org,0x8 time.nplindia.in,0x8" /syncfromflags:manual /reliable:YES /update'
  echo "  net stop w32time & net start w32time ; w32tm /resync /force ; w32tm /query /peers"
  echo "Linux (chrony):"
  echo '  echo "server time.nplindia.org iburst" | sudo tee /etc/chrony/chrony.conf'
  echo '  echo "server time.nplindia.in iburst"  | sudo tee -a /etc/chrony/chrony.conf'
  echo "  sudo systemctl restart chrony   # or: sudo systemctl restart chronyd"
  echo "  chronyc sources -v"
  echo "Full copy-paste guides: docs/remediation/{aws-ec2,google-cloud,azure,ubuntu-linux,windows-server}.md"
fi

# --- STEP 5: compliance dossier (the auditor artefact) --------------------
if step 5; then
  hdr 5 "Compliance dossier -> $REPORT (SHA-256 receipted)"
  echo "--- npx bharat-ist-audit system-audit --report $REPORT"
  npx -y bharat-ist-audit system-audit --report "$REPORT" >/dev/null \
    || node bin/cli.js system-audit --report "$REPORT" >/dev/null
  ls -l "$REPORT" && echo "Open $REPORT in a browser -> Print -> Save as PDF."
fi

# --- STEP 6: independent live validator (optional, needs network) ---------
if step 6; then
  hdr 6 "Live validator cross-check at $BASE/api/audit/gsr-761"
  if command -v curl >/dev/null 2>&1; then
    TS="$(npx -y bharat-ist-audit now 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).current.dateTime)}catch{console.log("16-12-2026-10:54:11")}})' || echo '16-12-2026-10:54:11')"
    echo "--- compliant: source=utc-npli (expect HTTP 200, valid:true)"
    curl -s -X POST "$BASE/api/audit/gsr-761" -H 'content-type: application/json' \
      -d "{\"timestamp\":\"$TS\",\"source\":\"utc-npli\"}"; echo
    echo "--- foreign control: source=pool.ntp.org (expect HTTP 400, rejected)"
    curl -s -X POST "$BASE/api/audit/gsr-761" -H 'content-type: application/json' \
      -d "{\"timestamp\":\"$TS\",\"source\":\"pool.ntp.org\"}"; echo
  else
    echo "curl not found - skipping. Equivalent Node fetch already proven by scripts/fetch-telemetry.js"
  fi
fi

echo
echo "Demo complete. Next: docs/remediation/ for your platform, or book the 5-min pilot audit."
