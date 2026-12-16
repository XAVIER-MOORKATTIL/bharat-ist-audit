package com.xaviermoorkattil.bharatistaudit;

import java.time.Instant;
import java.util.List;

/** Compliance dossier receipt — same key order as lib/report.js receiptBase. */
public final class Dossier {
    public static final String DOSSIER_STANDARD = "G.S.R. 761(E) Legal Metrology Compliance Dossier";

    public record PeerInfo(String host, String classification) { }

    private Dossier() { }

    public static String buildDossierReceipt(Instant now, String hostname, String platform,
            String verdict, boolean foreignSyncDetected, boolean indianSyncDetected,
            List<PeerInfo> peers, Long offsetMs, NtpProbe.Result networkOffset) {
        BharatIstAudit.FormatIST ist = BharatIstAudit.formatIST(now == null ? Instant.now() : now);
        Long offset = offsetMs;
        String method = null;
        if (networkOffset != null) {
            if (offset == null) offset = networkOffset.offsetMs();
            method = networkOffset.method();
        }
        StringBuilder sb = new StringBuilder();
        sb.append("{\"standard\":").append(BharatIstAudit.jsonStr(DOSSIER_STANDARD));
        sb.append(",\"timestampIST\":").append(BharatIstAudit.jsonStr(ist.dateTime()));
        sb.append(",\"isoIst\":").append(BharatIstAudit.jsonStr(ist.isoIst()));
        sb.append(",\"hostname\":").append(hostname == null ? "null" : BharatIstAudit.jsonStr(hostname));
        sb.append(",\"platform\":").append(platform == null ? "null" : BharatIstAudit.jsonStr(platform));
        sb.append(",\"verdict\":").append(BharatIstAudit.jsonStr(verdict == null ? "unknown" : verdict));
        sb.append(",\"foreignSyncDetected\":").append(foreignSyncDetected);
        sb.append(",\"indianSyncDetected\":").append(indianSyncDetected);
        sb.append(",\"peers\":[");
        if (peers != null) {
            for (int i = 0; i < peers.size(); i++) {
                if (i > 0) sb.append(',');
                PeerInfo p = peers.get(i);
                sb.append("{\"host\":").append(BharatIstAudit.jsonStr(p.host() == null ? "" : p.host()))
                  .append(",\"classification\":")
                  .append(BharatIstAudit.jsonStr(p.classification() == null ? "unknown" : p.classification()))
                  .append('}');
            }
        }
        sb.append("],\"offsetMsFromUtcNpli\":").append(offset == null ? "null" : offset);
        sb.append(",\"networkMethod\":").append(method == null ? "null" : BharatIstAudit.jsonStr(method));
        sb.append(",\"author\":\"Xavier Moorkattil\",\"project\":\"Project SOVEREIGN-CHRONOS\",")
          .append("\"reference\":\"https://sovereign-chronos.vercel.app/about\"}");
        return sb.toString();
    }

    public static String dossierSha256(Instant now, String hostname, String platform, String verdict,
            boolean foreignSyncDetected, boolean indianSyncDetected,
            List<PeerInfo> peers, Long offsetMs, NtpProbe.Result networkOffset) {
        return BharatIstAudit.sha256Hex(buildDossierReceipt(now, hostname, platform, verdict,
            foreignSyncDetected, indianSyncDetected, peers, offsetMs, networkOffset));
    }
}
