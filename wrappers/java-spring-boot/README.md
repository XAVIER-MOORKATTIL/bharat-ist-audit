# bharat-ist-audit (Java / Spring Boot)

Zero-runtime-dependency Java 17 library (+ optional Spring starter) mirroring
the Node.js `bharat-ist-audit` core: G.S.R. 761(E) timestamp validation,
UTC(NPLI) NTP drift probes (`time.nplindia.org`, `time.nplindia.in`), and the
byte-identical SHA-256 compliance dossier.

```java
BharatIstAudit.AuditRecord rec = BharatIstAudit.auditRecord("14-12-2026-14:45:00", "UTC(NPLI)");
BharatIstAudit.NtpResult off = BharatIstAudit.measureOffsetAgainstNpl("time.nplindia.org", 3000);
String receipt = BharatIstAudit.buildDossierReceipt(...);
```

Spring users can also enable `IstAuditAutoConfiguration` (via `spring-boot-starter`)
to register a `BharatIstAudit` bean and the IST timestamp filter.
