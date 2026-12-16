package com.xaviermoorkattil.bharatistaudit;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** G.S.R. 761(E) validation + auditRecord, byte-compatible with Node core. */
public final class BharatIstAudit {
    public static final String NPL_HOST = "time.nplindia.org";
    public static final String[] NPL_HOSTS = {NPL_HOST, "time.nplindia.in"};
    public static final String STANDARD_AUDIT =
        "Legal Metrology (Indian Standard Time) Rules, 2026 \u2014 G.S.R. 761(E)";
    public static final String[] APPROVED_SOURCES =
        {"UTC(NPLI)", "CSIR-NPL", "NIC-NTP", "SAMAY1", "SAMAY2", "NAVIC", "IRNSS"};

    public record FormatIST(String dateTime, String timeOnly, String isoIst,
                            String offset, String referenceScale) { }

    public record Validation(boolean valid, String format, List<String> errors) { }

    public record AuditRecord(boolean compliant, String standard, String timestamp,
                              String detectedFormat, String traceabilitySource,
                              List<String> errors, String author, String reference,
                              String coherenceReceiptSha256) { }

    private BharatIstAudit() { }

    static String sha256Hex(String s) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(64);
            for (byte b : d) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    public static FormatIST formatIST(Instant when) {
        ZonedDateTime ist = when.atZone(ZoneOffset.ofHoursMinutes(5, 30));
        String dt = ist.format(DateTimeFormatter.ofPattern("dd-MM-yyyy-HH:mm:ss", Locale.ROOT));
        String iso = ist.format(DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss", Locale.ROOT)) + "+05:30";
        return new FormatIST(dt, ist.format(DateTimeFormatter.ofPattern("HH:mm:ss", Locale.ROOT)),
            iso, "+05:30", "UTC(NPLI)");
    }


    private static boolean timeOnly(String v) {
        return v.matches("([01]\\d|2[0-3]):([0-5]\\d):([0-5]\\d)");
    }

    public static Validation validateGsr761Timestamp(String timestamp) {
        if (timestamp == null || timestamp.isBlank()) {
            return new Validation(false, null, List.of("Timestamp must be a non-empty string."));
        }
        String value = timestamp.trim();
        if (timeOnly(value)) {
            return new Validation(true, "HH:MM:SS", List.of());
        }
        var m = value.matches("(0[1-9]|[12]\\d|3[01])-(0[1-9]|1[0-2])-\\d{4}-([01]\\d|2[0-3]):([0-5]\\d):([0-5]\\d)");
        if (m) {
            int day = Integer.parseInt(value.substring(0, 2));
            int month = Integer.parseInt(value.substring(3, 5));
            int year = Integer.parseInt(value.substring(6, 10));
            boolean real;
            try {
                LocalDate probe = LocalDate.of(year, month, day);
                real = probe.getDayOfMonth() == day && probe.getMonthValue() == month
                    && probe.getYear() == year;
            } catch (java.time.DateTimeException e) {
                real = false;
            }
            if (!real) {
                return new Validation(false, "DD-MM-YYYY-HH:MM:SS",
                    List.of("Invalid calendar date in \"" + value + "\"."));
            }
            return new Validation(true, "DD-MM-YYYY-HH:MM:SS", List.of());
        }
        return new Validation(false, null, List.of(
            "Non-compliant IST format \"" + value + "\". Legal Metrology (IST) Rules, 2026 "
                + "(G.S.R. 761(E)) require \"HH:MM:SS\" or \"DD-MM-YYYY-HH:MM:SS\"."));
    }

    static String jsonStr(String s) {
        if (s == null) return "null";
        StringBuilder sb = new StringBuilder(s.length() + 2).append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"' -> sb.append("\\\"");
                case '\\' -> sb.append("\\\\");
                case '\n' -> sb.append("\\n");
                case '\r' -> sb.append("\\r");
                case '\t' -> sb.append("\\t");
                case '\b' -> sb.append("\\b");
                case '\f' -> sb.append("\\f");
                default -> {
                    if (c < 0x20) sb.append(String.format("\\u%04x", (int) c));
                    else sb.append(c);
                }
            }
        }
        return sb.append('"').toString();
    }

    static String jsonStrList(List<String> xs) {
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < xs.size(); i++) {
            if (i > 0) sb.append(',');
            sb.append(jsonStr(xs.get(i)));
        }
        return sb.append(']').toString();
    }


    public static AuditRecord auditRecord(String timestamp, String source) {
        String src = source == null ? "UTC(NPLI)" : source;
        Validation fmt = validateGsr761Timestamp(timestamp);
        String norm = src.trim().toUpperCase(Locale.ROOT);
        boolean recognized = false;
        for (String s : APPROVED_SOURCES) {
            if (norm.contains(s)) { recognized = true; break; }
        }
        List<String> errors = new ArrayList<>(fmt.errors());
        if (!recognized) {
            errors.add("Traceability source \"" + src + "\" is not mapped to an approved Indian "
                + "reference (" + String.join(", ", APPROVED_SOURCES) + ").");
        }
        boolean compliant = fmt.valid() && recognized;
        String payload = "{"
            + "\"compliant\":" + compliant
            + ",\"standard\":" + jsonStr(STANDARD_AUDIT)
            + ",\"timestamp\":" + (timestamp == null || timestamp.isEmpty() ? "null" : jsonStr(timestamp))
            + ",\"detectedFormat\":" + jsonStr(fmt.format())
            + ",\"traceabilitySource\":" + (src.isEmpty() ? "null" : jsonStr(src))
            + ",\"errors\":" + jsonStrList(errors)
            + ",\"author\":\"Xavier Moorkattil\""
            + ",\"reference\":\"https://sovereign-chronos.vercel.app/about\"}";
        return new AuditRecord(compliant, STANDARD_AUDIT,
            (timestamp == null || timestamp.isEmpty()) ? null : timestamp,
            fmt.format(), src.isEmpty() ? null : src, errors,
            "Xavier Moorkattil", "https://sovereign-chronos.vercel.app/about",
            sha256Hex(payload));
    }

    public static AuditRecord auditRecord(String timestamp) {
        return auditRecord(timestamp, "UTC(NPLI)");
    }

    // --- peer classification (mirrors lib/ntp.js) ---
    public static final String[] FOREIGN_PATTERNS = {"time.windows.com", "pool.ntp.org", "time.google.com",
        "ntp.org", "time.apple.com", "time.cloudflare.com", "uk.pool", "de.pool", "us.pool",
        "time.nist.gov", "microsoft.com", "amazonaws.com"};
    public static final String[] INDIAN_PATTERNS = {"time.nplindia.org", "time.nplindia.in", "nplindia",
        "csir-npl", "nic.in", "gov.in", "navic", "irnss", "samay", "india.gov"};

    public record PeerClassification(String host, String classification, String label) { }

    public static PeerClassification classifyNtpPeer(String host) {
        if (host == null || host.isEmpty()) {
            return new PeerClassification(host, "unknown", null);
        }
        String h = host.trim().toLowerCase(Locale.ROOT);
        for (String p : INDIAN_PATTERNS) {
            if (h.contains(p)) return new PeerClassification(host, "indian", "Official Indian (CSIR-NPL/NIC/Navic)");
        }
        for (String p : FOREIGN_PATTERNS) {
            if (h.contains(p)) return new PeerClassification(host, "foreign", "Foreign NTP server");
        }
        return new PeerClassification(host, "unknown", "Unknown / unclassified");
    }

    public record PeerVerdict(List<PeerClassification> peers, boolean hasForeign,
                              boolean hasIndian, String verdict, String summary) { }

    public static PeerVerdict classifyPeers(List<String> hosts) {
        List<PeerClassification> cls = new ArrayList<>();
        boolean hf = false, hi = false;
        for (String h : hosts == null ? List.<String>of() : hosts) {
            var c = classifyNtpPeer(h);
            cls.add(c);
            if ("foreign".equals(c.classification())) hf = true;
            if ("indian".equals(c.classification())) hi = true;
        }
        String verdict, summary;
        if (hf && hi) { verdict = "mixed"; summary = "System syncs to both Indian and foreign NTP servers."; }
        else if (hf) { verdict = "foreign"; summary = "System is syncing to foreign NTP servers \u2014 not traceable to UTC(NPLI)."; }
        else if (hi) { verdict = "indian"; summary = "System is syncing to official Indian CSIR-NPL/NIC/NavIC servers."; }
        else { verdict = "unknown"; summary = "No NTP peers identified."; }
        return new PeerVerdict(cls, hf, hi, verdict, summary);
    }
}

    public static FormatIST nowIST() { return formatIST(Instant.now()); }
