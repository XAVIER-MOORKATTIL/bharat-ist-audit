package com.xaviermoorkattil.bharatistaudit;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetSocketAddress;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.time.Duration;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** Native UDP NTP + HTTP(S) Date fallback, mirroring lib/ntp.js. */
public final class NtpProbe {
    private static final long OFFSET_1900_1970 = 2208988800L;

    public record Parsed(Instant transmit, Instant originate, Instant receive, int stratum, int mode) { }

    public record Result(String host, String protocol, int port, boolean success, String error,
                         String serverTime, Integer stratum, Long offsetMs, Long roundTripMs,
                         Integer statusCode, String method, String target, String udpError) { }

    private NtpProbe() { }

    public static byte[] buildNtpPacket() {
        byte[] b = new byte[48];
        b[0] = 0x23; // LI=0, VN=4, Mode=3 client
        return b;
    }

    private static Instant ntpTs(byte[] buf, int off) {
        long sec = ByteBuffer.wrap(buf, off, 4).getInt() & 0xFFFFFFFFL;
        long frac = ByteBuffer.wrap(buf, off + 4, 4).getInt() & 0xFFFFFFFFL;
        if (sec == 0 && frac == 0) return null;
        long ms = (sec - OFFSET_1900_1970) * 1000L + (frac * 1000L) / 4294967296L;
        return Instant.ofEpochMilli(ms);
    }

    public static Parsed parseNtpPacket(byte[] buf) {
        if (buf == null || buf.length < 48) throw new IllegalArgumentException("Invalid NTP packet");
        return new Parsed(ntpTs(buf, 40), ntpTs(buf, 24), ntpTs(buf, 32), buf[1] & 0xFF, buf[0] & 7);
    }

    public static long computeOffsetMs(long t1, long t2, long t3, long t4) {
        return Math.round(((t2 - t1) + (t3 - t4)) / 2.0);
    }

    private static String isoMs(Instant t) {
        if (t == null) return null;
        return t.atZone(java.time.ZoneOffset.UTC)
            .format(DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.ROOT));

    public static Result probeNtpUdp(String host, int timeoutMs) {
        String h = host == null || host.isEmpty() ? BharatIstAudit.NPL_HOST : host;
        long t1 = System.currentTimeMillis();
        try (DatagramSocket s = new DatagramSocket()) {
            s.setSoTimeout(timeoutMs);
            s.connect(new InetSocketAddress(h, 123));
            s.send(new DatagramPacket(buildNtpPacket(), 48));
            byte[] buf = new byte[512];
            DatagramPacket p = new DatagramPacket(buf, buf.length);
            s.receive(p);
            long t4 = System.currentTimeMillis();
            Parsed parsed = parseNtpPacket(p.getData());
            Long offset = null;
            if (parsed.receive() != null && parsed.transmit() != null) {
                offset = computeOffsetMs(t1, parsed.receive().toEpochMilli(),
                    parsed.transmit().toEpochMilli(), t4);
            }
            return new Result(h, "udp-ntp", 123, true, null, isoMs(parsed.transmit()),
                parsed.stratum(), offset, t4 - t1, null, null, null, null);
        } catch (SocketTimeoutException e) {
            return new Result(h, "udp-ntp", 123, false,
                "Timeout after " + timeoutMs + "ms", null, null, null, null, null, null, null, null);
        } catch (Exception e) {
            return new Result(h, "udp-ntp", 123, false, String.valueOf(e.getMessage()),
                null, null, null, null, null, null, null, null);
        }
    }

    public static Result probeHttpDate(String host, int timeoutMs, boolean useHttps) {
        String proto = useHttps ? "https-date" : "http-date";
        String scheme = useHttps ? "https" : "http";
        long t1 = System.currentTimeMillis();
        try {
            HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofMillis(timeoutMs)).build();
            HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(scheme + "://" + host + "/"))
                .timeout(Duration.ofMillis(timeoutMs)).GET().build();
            HttpResponse<Void> res = client.send(req, HttpResponse.BodyHandlers.discarding());
            long t4 = System.currentTimeMillis();
            String header = res.headers().firstValue("Date").orElse(null);
            if (header == null) {
                return new Result(host, proto, 0, false, "No Date header", null, null, null,
                    null, res.statusCode(), null, null, null);
            }
            ZonedDateTime serverDt;
            try {
                serverDt = ZonedDateTime.parse(header, DateTimeFormatter.RFC_1123_DATE_TIME);
            } catch (Exception e) {
                return new Result(host, proto, 0, false, "Unparseable Date header", null, null,
                    null, null, res.statusCode(), null, null, null);
            }
            Instant server = serverDt.toInstant();
            long ms = server.toEpochMilli();
            long offset = Math.round(ms - (t1 + t4) / 2.0);
            return new Result(host, proto, 0, true, null, isoMs(server), null, offset,
                t4 - t1, res.statusCode(), null, null, null);
        } catch (Exception e) {
            return new Result(host, proto, 0, false, String.valueOf(e.getMessage()), null, null,
                null, null, null, null, null, null);
        }
    }

    public static Result measureOffsetAgainstNpl(String host, int timeoutMs) {
        String h = host == null || host.isEmpty() ? BharatIstAudit.NPL_HOST : host;
        Result udp = probeNtpUdp(h, timeoutMs);
        if (udp.success()) return withMethod(udp, "UDP NTP (port 123)", h, null);
        Result hs = probeHttpDate(h, Math.max(timeoutMs, 4000), true);
        if (hs.success()) return withMethod(hs, "HTTPS Date header fallback", h, udp.error());
        Result ht = probeHttpDate(h, 4000, false);
        if (ht.success()) return withMethod(ht, "HTTP Date header fallback", h, udp.error());
        String fb = ht.error() != null ? ht.error() : hs.error();
        return new Result(h, null, 0, false,
            "UDP NTP failed (" + udp.error() + "); HTTP fallback failed (" + fb + ")",
            null, null, null, null, null, "none", h, null);
    }

    private static Result withMethod(Result r, String method, String target, String udpError) {
        return new Result(r.host(), r.protocol(), r.port(), r.success(), r.error(), r.serverTime(),
            r.stratum(), r.offsetMs(), r.roundTripMs(), r.statusCode(), method, target, udpError);
    }
}

    }
