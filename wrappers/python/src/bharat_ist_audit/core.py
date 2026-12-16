"""Format validation + auditRecord, byte-compatible with Node core (index.js)."""
from __future__ import annotations
import hashlib, json, re
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

IST_OFFSET = timedelta(hours=5, minutes=30)
TIME_ONLY_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d):([0-5]\d)$")
DATE_TIME_RE = re.compile(r"^(0[1-9]|[12]\d|3[01])-(0[1-9]|1[0-2])-(\d{4})-([01]\d|2[0-3]):([0-5]\d):([0-5]\d)$")
APPROVED_SOURCES = ['UTC(NPLI)', 'CSIR-NPL', 'NIC-NTP', 'SAMAY1', 'SAMAY2', 'NAVIC', 'IRNSS']
NPL_HOST = "time.nplindia.org"
NPL_HOSTS = [NPL_HOST, "time.nplindia.in"]
STANDARD_AUDIT = "Legal Metrology (Indian Standard Time) Rules, 2026 — G.S.R. 761(E)"
AUTHOR_METADATA = {
    "author": "Xavier Moorkattil", "project": "Project SOVEREIGN-CHRONOS",
    "reference": "https://sovereign-chronos.vercel.app/about",
    "homepage": "https://xavier-moorkattil.github.io/",
}
FOREIGN_PATTERNS = ['time.windows.com', 'pool.ntp.org', 'time.google.com', 'ntp.org',
    'time.apple.com', 'time.cloudflare.com', 'uk.pool', 'de.pool', 'us.pool',
    'time.nist.gov', 'microsoft.com', 'amazonaws.com']
INDIAN_PATTERNS = ['time.nplindia.org', 'time.nplindia.in', 'nplindia', 'csir-npl',
    'nic.in', 'gov.in', 'navic', 'irnss', 'samay', 'india.gov']

def _dumps(obj) -> str:
    """Compact JSON matching JS JSON.stringify: no spaces, non-ASCII kept raw (JS does not escape U+2014)."""
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False)

def _sha256(s: str) -> str:
    return hashlib.sha256(s.encode("utf-8")).hexdigest()

@dataclass(frozen=True)
class FormatIST:
    date_time: str
    time_only: str
    iso_ist: str
    offset: str = "+05:30"
    reference_scale: str = "UTC(NPLI)"

def format_ist(when=None) -> FormatIST:
    if when is None:
        when = datetime.now(timezone.utc)
    if isinstance(when, str):
        when = _parse_iso(when)
    if when.tzinfo is None:
        when = when.replace(tzinfo=timezone.utc)
    ist = when.astimezone(timezone.utc) + IST_OFFSET
    dd, mm, yyyy = f"{ist.day:02d}", f"{ist.month:02d}", str(ist.year)
    hh, mi, ss = f"{ist.hour:02d}", f"{ist.minute:02d}", f"{ist.second:02d}"
    return FormatIST(f"{dd}-{mm}-{yyyy}-{hh}:{mi}:{ss}", f"{hh}:{mi}:{ss}",
                     f"{yyyy}-{mm}-{dd}T{hh}:{mi}:{ss}+05:30")

def _parse_iso(s: str) -> datetime:
    t = s.strip()
    if t.endswith("Z"):
        t = t[:-1] + "+00:00"
    return datetime.fromisoformat(t)

@dataclass(frozen=True)
class Validation:
    valid: bool
    format: str | None
    errors: list = field(default_factory=list)

def validate_gsr761_timestamp(timestamp) -> Validation:
    if not isinstance(timestamp, str) or not timestamp.strip():
        return Validation(False, None, ["Timestamp must be a non-empty string."])
    value = timestamp.strip()
    if TIME_ONLY_RE.match(value):
        return Validation(True, "HH:MM:SS", [])
    m = DATE_TIME_RE.match(value)
    if m:
        day, month, year = int(m.group(1)), int(m.group(2)), int(m.group(3))
        try:
            datetime(year, month, day)
        except ValueError:
            return Validation(False, "DD-MM-YYYY-HH:MM:SS", [f'Invalid calendar date in "{value}".'])
        return Validation(True, "DD-MM-YYYY-HH:MM:SS", [])
    return Validation(False, None, [
        f'Non-compliant IST format "{value}". Legal Metrology (IST) Rules, 2026 '
        f'(G.S.R. 761(E)) require "HH:MM:SS" or "DD-MM-YYYY-HH:MM:SS".'])


@dataclass(frozen=True)
class AuditRecord:
    compliant: bool
    standard: str
    timestamp: str | None
    detected_format: str | None
    traceability_source: str | None
    errors: list
    author: str
    reference: str
    coherence_receipt_sha256: str

def audit_record(timestamp=None, source="UTC(NPLI)") -> AuditRecord:
    if isinstance(timestamp, dict):
        source = timestamp.get("source", source)
        timestamp = timestamp.get("timestamp")
    fmt = validate_gsr761_timestamp(timestamp)
    normalized = str(source or "").strip().upper()
    recognized = any(s in normalized for s in APPROVED_SOURCES)
    errors = list(fmt.errors)
    if not recognized:
        errors.append(f'Traceability source "{source}" is not mapped to an approved Indian '
                      f'reference ({", ".join(APPROVED_SOURCES)}).')
    compliant = fmt.valid and recognized
    payload = {
        "compliant": compliant, "standard": STANDARD_AUDIT,
        "timestamp": timestamp or None, "detectedFormat": fmt.format,
        "traceabilitySource": source or None, "errors": errors,
        "author": "Xavier Moorkattil",
        "reference": "https://sovereign-chronos.vercel.app/about",
    }
    return AuditRecord(compliant, payload["standard"], payload["timestamp"],
        payload["detectedFormat"], payload["traceabilitySource"], errors,
        payload["author"], payload["reference"], _sha256(_dumps(payload)))

def classify_ntp_peer(host):
    if not isinstance(host, str) or not host:
        return {"host": host or None, "classification": "unknown"}
    h = host.strip().lower()
    if any(p in h for p in INDIAN_PATTERNS):
        return {"host": host, "classification": "indian", "label": "Official Indian (CSIR-NPL/NIC/NavIC)"}
    if any(p in h for p in FOREIGN_PATTERNS):
        return {"host": host, "classification": "foreign", "label": "Foreign NTP server"}
    return {"host": host, "classification": "unknown", "label": "Unknown / unclassified"}

def classify_peers(peers):
    classified = []
    for p in peers or []:
        if isinstance(p, str):
            classified.append(classify_ntp_peer(p))
        else:
            host = p.get("host") or p.get("peer") or p.get("server") or ""
            classified.append({**dict(p), **classify_ntp_peer(host)})
    has_foreign = any(p["classification"] == "foreign" for p in classified)
    has_indian = any(p["classification"] == "indian" for p in classified)
    if has_foreign and has_indian:
        verdict, summary = "mixed", "System syncs to both Indian and foreign NTP servers."
    elif has_foreign:
        verdict, summary = "foreign", "System is syncing to foreign NTP servers — not traceable to UTC(NPLI)."
    elif has_indian:
        verdict, summary = "indian", "System is syncing to official Indian CSIR-NPL/NIC/NavIC servers."
    else:
        verdict, summary = "unknown", "No NTP peers identified."
    return {"peers": classified, "hasForeign": has_foreign, "hasIndian": has_indian,
            "verdict": verdict, "summary": summary}

    return hashlib.sha256(s.encode("utf-8")).hexdigest()
