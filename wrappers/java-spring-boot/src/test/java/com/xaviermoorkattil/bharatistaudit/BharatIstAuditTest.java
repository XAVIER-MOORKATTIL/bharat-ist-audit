package com.xaviermoorkattil.bharatistaudit;

import org.junit.jupiter.api.Test;

import java.nio.ByteBuffer;
import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class BharatIstAuditTest {
    @Test
    void formatIst() {
        var r = BharatIstAudit.formatIST(Instant.parse("2026-12-14T09:15:00Z"));
        assertEquals("14-12-2026-14:45:00", r.dateTime());
        assertEquals("2026-12-14T14:45:00+05:30", r.isoIst());
    }

    @Test
    void validate() {
        assertTrue(BharatIstAudit.validateGsr761Timestamp("14:45:00").valid());
        assertEquals("DD-MM-YYYY-HH:MM:SS",
            BharatIstAudit.validateGsr761Timestamp("14-12-2026-14:45:00").format());
        assertFalse(BharatIstAudit.validateGsr761Timestamp("31-02-2026-10:00:00").valid());
        assertFalse(BharatIstAudit.validateGsr761Timestamp("2026-12-14 14:45:00").valid());
        assertFalse(BharatIstAudit.validateGsr761Timestamp("").valid());
    }

    @Test
    void auditRecordMatchesNode() {
        Object[][] cases = {
            {"14-12-2026-14:45:00", "UTC(NPLI)", true,
                "792105ca26d712c18e3339877b0275f7e70a8f6d71048d1ad06ee280760b87bf"},
            {"14:45:00", "UTC(NPLI)", true,
                "41774d29693eb98592e69fee7a7f66e26f2c7de2baa18305014ce23b425ac32f"},
            {"31-02-2026-10:00:00", "UTC(NPLI)", false,
                "9950fbdbe442e87749080f2604d65be36d871661f6dbc5cebf5fb02f529e72fd"},
            {"14-12-2026-14:45:00", "time.windows.com", false,
                "57c0df4185129da21fab2a92d05a27e780a3060cedbfb27e71fe663f33d6ba81"},
        };
        for (Object[] c : cases) {
            var r = BharatIstAudit.auditRecord((String) c[0], (String) c[1]);
            assertEquals(c[2], r.compliant(), c[0] + " " + c[1]);
            assertEquals(c[3], r.coherenceReceiptSha256(), c[0] + " " + c[1]);
        }
        var empty = BharatIstAudit.auditRecord("", "UTC(NPLI)");
        assertFalse(empty.compliant());
        assertEquals("ba15d2c4f37e38df4def949a0fc11997b663fc78230fd8bddf16ebd20fd7ebb2",
            empty.coherenceReceiptSha256());
    }

    @Test
    void classifyAndNtp() {
        assertEquals("indian", BharatIstAudit.classifyNtpPeer("time.nplindia.in").classification());
        assertEquals("mixed", BharatIstAudit.classifyPeers(
            List.of("time.windows.com", "time.nplindia.org")).verdict());
        assertEquals(100L, NtpProbe.computeOffsetMs(0, 100, 100, 0));
        byte[] buf = new byte[48];
        buf[0] = 0x24;
        buf[1] = 2;
        ByteBuffer.wrap(buf, 40, 4).putInt((int) (2208988800L + 1767225600L));
        var p = NtpProbe.parseNtpPacket(buf);
        assertEquals(2, p.stratum());
        assertEquals(Instant.parse("2026-01-01T00:00:00Z"), p.transmit());
        assertThrows(IllegalArgumentException.class, () -> NtpProbe.parseNtpPacket(new byte[10]));
    }

    @Test
    void dossierMatchesNode() {
        var now = Instant.parse("2026-12-14T09:15:00Z");
        var methodResult = new NtpProbe.Result("time.nplindia.org", "udp-ntp", 123, true, null,
            null, null, 412L, null, null, "UDP NTP (port 123)", "time.nplindia.org", null);
        String hash = Dossier.dossierSha256(now, "test-host", "win32", "foreign", true, false,
            List.of(new Dossier.PeerInfo("time.windows.com", "foreign")), 412L, methodResult);
        assertEquals("1d0d9adc5323812b32bc6e5a6d11fd41f6d3e31b7adbcc05e59bd2647a9f8865", hash);
    }
}
