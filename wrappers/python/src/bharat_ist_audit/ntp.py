"""Native UDP NTP (port 123) probes + HTTPS Date fallback. Mirrors lib/ntp.js."""
from __future__ import annotations
import math, socket, ssl, struct, time
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from urllib.request import Request, urlopen

from .core import NPL_HOST

OFFSET_1900_1970 = 2208988800
EPOCH = datetime(1970, 1, 1, tzinfo=timezone.utc)

def build_ntp_packet() -> bytes:
    return bytes([0x23]) + bytes(47)  # LI=0, VN=4, Mode=3 client

def _ntp_ts_to_dt(buf: bytes, off: int):
    sec, frac = struct.unpack_from(">II", buf, off)
    if sec == 0 and frac == 0:
        return None
    ms = (sec - OFFSET_1900_1970) * 1000 + math.floor(frac / 4294967296 * 1000)
    return EPOCH + __import__("datetime").timedelta(milliseconds=ms)

def parse_ntp_packet(buf: bytes) -> dict:
    if not buf or len(buf) < 48:
        raise ValueError("Invalid NTP packet")
    return {"transmit": _ntp_ts_to_dt(buf, 40), "originate": _ntp_ts_to_dt(buf, 24),
            "receive": _ntp_ts_to_dt(buf, 32), "stratum": buf[1], "mode": buf[0] & 7}

def _js_round(x: float) -> int:
    return math.floor(x + 0.5)

def compute_offset_ms(t1, t2, t3, t4) -> int:
    return _js_round(((t2 - t1) + (t3 - t4)) / 2)

def _iso_ms(dt) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"

def probe_ntp_udp(host=NPL_HOST, timeout_ms=3000) -> dict:
    t1 = int(time.time() * 1000)
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.settimeout(timeout_ms / 1000)
            s.sendto(build_ntp_packet(), (host, 123))
            msg, _ = s.recvfrom(512)
    except socket.timeout:
        return {"host": host, "protocol": "udp-ntp", "port": 123, "success": False,
                "error": f"Timeout after {timeout_ms}ms"}
    except OSError as e:
        return {"host": host, "protocol": "udp-ntp", "port": 123, "success": False, "error": str(e)}
    t4 = int(time.time() * 1000)
    try:
        p = parse_ntp_packet(msg)
    except ValueError as e:
        return {"host": host, "protocol": "udp-ntp", "port": 123, "success": False, "error": str(e)}
    offset = None
    if p["receive"] and p["transmit"]:
        epoch_ms = lambda d: int(d.timestamp() * 1000)
        offset = compute_offset_ms(t1, epoch_ms(p["receive"]), epoch_ms(p["transmit"]), t4)
    return {"host": host, "protocol": "udp-ntp", "port": 123, "success": True,
            "serverTime": _iso_ms(p["transmit"]) if p["transmit"] else None,
            "stratum": p["stratum"], "offsetMs": offset, "roundTripMs": t4 - t1}


def probe_http_date(host=NPL_HOST, timeout_ms=4000, use_https=True) -> dict:
    protocol = "https-date" if use_https else "http-date"
    scheme = "https" if use_https else "http"
    t1 = int(time.time() * 1000)
    try:
        ctx = ssl.create_default_context() if use_https else None
        req = Request(f"{scheme}://{host}/", method="GET")
        with urlopen(req, timeout=timeout_ms / 1000, context=ctx) as res:
            t4 = int(time.time() * 1000)
            header = res.headers.get("Date")
            status = res.status
    except Exception as e:  # noqa: BLE001 - probe must never raise, like Node core
        return {"host": host, "protocol": protocol, "success": False, "error": str(e) or repr(e)}
    if not header:
        return {"host": host, "protocol": protocol, "success": False,
                "error": "No Date header", "statusCode": status}
    try:
        server_dt = parsedate_to_datetime(header)
    except (TypeError, ValueError):
        return {"host": host, "protocol": protocol, "success": False, "error": "Unparseable Date header"}
    if server_dt.tzinfo is None:
        server_dt = server_dt.replace(tzinfo=timezone.utc)
    ms = int(server_dt.timestamp() * 1000)
    return {"host": host, "protocol": protocol, "success": True, "serverTime": _iso_ms(server_dt),
            "offsetMs": _js_round(ms - (t1 + t4) / 2), "roundTripMs": t4 - t1, "statusCode": status}

def measure_offset(host=NPL_HOST, timeout_ms=3000) -> dict:
    udp = probe_ntp_udp(host, timeout_ms)
    if udp["success"]:
        return {**udp, "method": "UDP NTP (port 123)", "target": host}
    hs = probe_http_date(host, max(timeout_ms, 4000), True)
    if hs["success"]:
        return {**hs, "method": "HTTPS Date header fallback", "target": host, "udpError": udp.get("error")}
    ht = probe_http_date(host, 4000, False)
    if ht["success"]:
        return {**ht, "method": "HTTP Date header fallback", "target": host, "udpError": udp.get("error")}
    return {"host": host, "target": host, "success": False, "offsetMs": None, "method": "none",
            "error": f'UDP NTP failed ({udp.get("error")}); HTTP fallback failed ({ht.get("error") or hs.get("error")})'}

    return math.floor(x + 0.5)
