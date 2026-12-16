"""Compliance dossier receipt — same key order as lib/report.js receiptBase."""
from __future__ import annotations
from dataclasses import dataclass, field
from .core import _dumps, _sha256, format_ist

DOSSIER_STANDARD = "G.S.R. 761(E) Legal Metrology Compliance Dossier"

@dataclass(frozen=True)
class PeerInfo:
    host: str
    classification: str = "unknown"

@dataclass(frozen=True)
class Dossier:
    standard: str
    timestamp_ist: str
    iso_ist: str
    hostname: str | None
    platform: str | None
    verdict: str
    foreign_sync_detected: bool
    indian_sync_detected: bool
    peers: list
    offset_ms_from_utc_npli: int | None
    network_method: str | None
    author: str = "Xavier Moorkattil"
    project: str = "Project SOVEREIGN-CHRONOS"
    reference: str = "https://sovereign-chronos.vercel.app/about"

def build_dossier_receipt(*, now=None, hostname=None, platform=None, verdict="unknown",
                          foreign_sync_detected=False, indian_sync_detected=False,
                          peers=None, offset_ms=None, network_offset=None) -> str:
    ist = format_ist(now)
    receipt = _dossier_dict(ist, hostname, platform, verdict, foreign_sync_detected,
                            indian_sync_detected, peers, offset_ms, network_offset)
    return _dumps(receipt)

def _dossier_dict(ist, hostname, platform, verdict, foreign, indian, peers, offset_ms, network_offset):
    off = offset_ms
    if off is None and isinstance(network_offset, dict):
        off = network_offset.get("offsetMs")
        method = network_offset.get("method")
    elif isinstance(network_offset, dict):
        method = network_offset.get("method")
    else:
        method = None
    peer_list = []
    for p in peers or []:
        if isinstance(p, PeerInfo):
            peer_list.append({"host": p.host, "classification": p.classification})
        elif isinstance(p, dict):
            peer_list.append({"host": p.get("host") or p.get("peer") or "",
                              "classification": p.get("classification") or "unknown"})
        else:
            peer_list.append({"host": str(p), "classification": "unknown"})
    return {"standard": DOSSIER_STANDARD, "timestampIST": ist.date_time, "isoIst": ist.iso_ist,
            "hostname": hostname or None, "platform": platform or None, "verdict": verdict or "unknown",
            "foreignSyncDetected": bool(foreign), "indianSyncDetected": bool(indian),
            "peers": peer_list, "offsetMsFromUtcNpli": off, "networkMethod": method or None,
            "author": "Xavier Moorkattil", "project": "Project SOVEREIGN-CHRONOS",
            "reference": "https://sovereign-chronos.vercel.app/about"}

def dossier_receipt(**kw) -> Dossier:
    ist = format_ist(kw.get("now"))
    d = _dossier_dict(ist, kw.get("hostname"), kw.get("platform"), kw.get("verdict", "unknown"),
                      kw.get("foreign_sync_detected", False), kw.get("indian_sync_detected", False),
                      kw.get("peers"), kw.get("offset_ms"), kw.get("network_offset"))
    return Dossier(d["standard"], d["timestampIST"], d["isoIst"], d["hostname"], d["platform"],
                   d["verdict"], d["foreignSyncDetected"], d["indianSyncDetected"], d["peers"],
                   d["offsetMsFromUtcNpli"], d["networkMethod"], d["author"], d["project"], d["reference"])

def dossier_sha256(**kw) -> str:
    return _sha256(build_dossier_receipt(**kw))
