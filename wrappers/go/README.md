# bharat-ist-audit-go

Zero-dependency Go companion to the Node.js `bharat-ist-audit` CLI.

```go
import ist "github.com/XAVIER-MOORKATTIL/bharat-ist-audit-go"

rec := ist.AuditRecord(ist.AuditInput{Timestamp: "14-12-2026-14:45:00", Source: "UTC(NPLI)"})
off, _ := ist.MeasureOffsetAgainstNPL(ist.NPLHost, 3*time.Second)
receipt := ist.BuildDossierReceipt(ist.DossierInput{...})
```

Receipt/dossier JSON is byte-identical to the Node core (same ordered keys,
compact separators, raw UTF-8), so hashes verify across all wrappers.
