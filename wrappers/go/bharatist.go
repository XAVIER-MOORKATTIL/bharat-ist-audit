// Package bharatist mirrors the Node.js bharat-ist-audit core:
// G.S.R. 761(E) IST validation, UTC(NPLI) NTP probes, dossier receipts.
package bharatist

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"strings"
	"time"
)

const NPLHost = "time.nplindia.org"

var NPLHosts = []string{NPLHost, "time.nplindia.in"}

const StandardAudit = "Legal Metrology (Indian Standard Time) Rules, 2026 — G.S.R. 761(E)"
const DossierStandard = "G.S.R. 761(E) Legal Metrology Compliance Dossier"

var ApprovedSources = []string{"UTC(NPLI)", "CSIR-NPL", "NIC-NTP", "SAMAY1", "SAMAY2", "NAVIC", "IRNSS"}

type AuthorMetadata struct {
	Author    string `json:"author"`
	Project   string `json:"project"`
	Reference string `json:"reference"`
	Homepage  string `json:"homepage"`
}

var Metadata = AuthorMetadata{Author: "Xavier Moorkattil", Project: "Project SOVEREIGN-CHRONOS",
	Reference: "https://sovereign-chronos.vercel.app/about", Homepage: "https://xavier-moorkattil.github.io/"}

func sha256Hex(s string) string {
	h := sha256.Sum256([]byte(s))
	return hex.EncodeToString(h[:])
}

// marshalJS is compact JSON with HTML escaping OFF (JS JSON.stringify does not
// escape <, >, & and keeps non-ASCII raw), matching Node byte-for-byte.
func marshalJS(v interface{}) string {
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	_ = enc.Encode(v)
	return strings.TrimSuffix(buf.String(), "\n")
}

type FormatIST struct {
	DateTime       string `json:"dateTime"`
	TimeOnly       string `json:"timeOnly"`
	ISOIST         string `json:"isoIst"`
	Offset         string `json:"offset"`
	ReferenceScale string `json:"referenceScale"`
}

func FormatISTAt(t time.Time) FormatIST {
	ist := t.UTC().Add(5*time.Hour + 30*time.Minute)
	base := ist.Format("02-01-2006-15:04:05")
	iso := ist.Format("2006-01-02T15:04:05") + "+05:30"
	return FormatIST{DateTime: base, TimeOnly: ist.Format("15:04:05"), ISOIST: iso,
		Offset: "+05:30", ReferenceScale: "UTC(NPLI)"}
}

func NowIST() FormatIST { return FormatISTAt(time.Now()) }

type Validation struct {
	Valid  bool
	Format *string
	Errors []string
}

func okStr(s string) *string { return &s }

func ValidateGSR761Timestamp(ts *string) Validation {
	if ts == nil || strings.TrimSpace(*ts) == "" {
		return Validation{Valid: false, Format: nil, Errors: []string{"Timestamp must be a non-empty string."}}
	}
	v := strings.TrimSpace(*ts)
	if isTimeOnly(v) {
		return Validation{Valid: true, Format: okStr("HH:MM:SS"), Errors: []string{}}
	}
	if f, ok := parseDateTime(v); ok {
		if !isRealDate(f) {
			return Validation{Valid: false, Format: okStr("DD-MM-YYYY-HH:MM:SS"),
				Errors: []string{fmt.Sprintf("Invalid calendar date in %q.", v)}}
		}
		return Validation{Valid: true, Format: okStr("DD-MM-YYYY-HH:MM:SS"), Errors: []string{}}
	}
	return Validation{Valid: false, Format: nil, Errors: []string{
		fmt.Sprintf("Non-compliant IST format %q. Legal Metrology (IST) Rules, 2026 (G.S.R. 761(E)) require \"HH:MM:SS\" or \"DD-MM-YYYY-HH:MM:SS\".", v)}}
}

var _ = bytes.MinRead


// --- strict pattern checks (mirror JS regexes) ---

func digits2(s string) (int, bool) {
	if len(s) != 2 || s[0] < '0' || s[0] > '9' || s[1] < '0' || s[1] > '9' {
		return 0, false
	}
	return int(s[0]-'0')*10 + int(s[1]-'0'), true
}

func hhOK(h int) bool  { return h >= 0 && h <= 23 }
func mmssOK(m int) bool { return m >= 0 && m <= 59 }

func isTimeOnly(v string) bool {
	if len(v) != 8 || v[2] != ':' || v[5] != ':' {
		return false
	}
	h, ok1 := digits2(v[0:2])
	mi, ok2 := digits2(v[3:5])
	s, ok3 := digits2(v[6:8])
	return ok1 && ok2 && ok3 && hhOK(h) && mmssOK(mi) && mmssOK(s)
}

type dateParts struct{ day, month, year int }

func parseDateTime(v string) (dateParts, bool) {
	if len(v) != 19 || v[2] != '-' || v[5] != '-' || v[10] != '-' || v[13] != ':' || v[16] != ':' {
		return dateParts{}, false
	}
	dd, o1 := digits2(v[0:2])
	mo, o2 := digits2(v[3:5])
	h, o5 := digits2(v[11:13])
	mi, o6 := digits2(v[14:16])
	s, o7 := digits2(v[17:19])
	ys := v[6:10]
	yv := 0
	for _, c := range ys {
		if c < '0' || c > '9' {
			return dateParts{}, false
		}
		yv = yv*10 + int(c-'0')
	}
	dayOK := o1 && ((dd >= 1 && dd <= 9) || (dd >= 10 && dd <= 31))
	monthOK := o2 && ((mo >= 1 && mo <= 9) || (mo >= 10 && mo <= 12))
	if !(o1 && o2 && o5 && o6 && o7 && dayOK && monthOK && hhOK(h) && mmssOK(mi) && mmssOK(s)) {
		return dateParts{}, false
	}
	_ = yv
	return dateParts{day: dd, month: mo, year: yv}, true
}

func isRealDate(d dateParts) bool {
	if d.year >= 0 && d.year <= 99 {
		// JS Date.UTC maps years 0-99 to 1900+year; mirror that to stay identical.
		probe := time.Date(1900+d.year, time.Month(d.month), d.day, 0, 0, 0, 0, time.UTC)
		return probe.Year() == 1900+d.year && int(probe.Month()) == d.month && probe.Day() == d.day
	}
	probe := time.Date(d.year, time.Month(d.month), d.day, 0, 0, 0, 0, time.UTC)
	return probe.Year() == d.year && int(probe.Month()) == d.month && probe.Day() == d.day
}


// jsQuote renders s the way JS template literals embed it in errors: "..."
// escaping only backslash, quote and control chars (no Go %q unicode escapes).
func jsQuote(s string) string {
	var b strings.Builder
	b.WriteByte('"')
	for _, r := range s {
		switch r {
		case '"':
			b.WriteString("\\\"")
		case '\\':
			b.WriteString("\\\\")
		case '\n':
			b.WriteString("\\n")
		case '\r':
			b.WriteString("\\r")
		case '\t':
			b.WriteString("\\t")
		default:
			b.WriteRune(r)
		}
	}
	b.WriteByte('"')
	return b.String()
}

type AuditInput struct {
	Timestamp *string
	Source    string // empty => "UTC(NPLI)" default applied inside AuditRecord
}

type AuditRecordResult struct {
	Compliant               bool     `json:"compliant"`
	Standard                string   `json:"standard"`
	Timestamp               *string  `json:"timestamp"`
	DetectedFormat          *string  `json:"detectedFormat"`
	TraceabilitySource      *string  `json:"traceabilitySource"`
	Errors                  []string `json:"errors"`
	Author                  string   `json:"author"`
	Reference               string   `json:"reference"`
	CoherenceReceiptSha256  string   `json:"coherenceReceiptSha256"`
}

type auditPayload struct {
	Compliant          bool     `json:"compliant"`
	Standard           string   `json:"standard"`
	Timestamp          *string  `json:"timestamp"`
	DetectedFormat     *string  `json:"detectedFormat"`
	TraceabilitySource *string  `json:"traceabilitySource"`
	Errors             []string `json:"errors"`
	Author             string   `json:"author"`
	Reference          string   `json:"reference"`
}

func AuditRecord(in AuditInput) AuditRecordResult {
	src := in.Source
	if src == "" {
		src = "UTC(NPLI)"
	}
	fmtRes := ValidateGSR761Timestamp(in.Timestamp)
	norm := strings.ToUpper(strings.TrimSpace(src))
	recognized := false
	for _, s := range ApprovedSources {
		if strings.Contains(norm, s) {
			recognized = true
			break
		}
	}
	errs := append([]string{}, fmtRes.Errors...)
	if !recognized {
		errs = append(errs, fmt.Sprintf("Traceability source %s is not mapped to an approved Indian reference (%s).",
			jsQuoteRaw(src), strings.Join(ApprovedSources, ", ")))
	}
	compliant := fmtRes.Valid && recognized
	var tsPtr, srcPtr *string
	if in.Timestamp != nil && *in.Timestamp != "" {
		tsPtr = in.Timestamp
	}
	if src != "" {
		srcPtr = &src
	}
	p := auditPayload{Compliant: compliant, Standard: StandardAudit, Timestamp: tsPtr,
		DetectedFormat: fmtRes.Format, TraceabilitySource: srcPtr, Errors: errs,
		Author: "Xavier Moorkattil", Reference: "https://sovereign-chronos.vercel.app/about"}
	hash := sha256Hex(marshalJS(p))
	return AuditRecordResult{p.Compliant, p.Standard, p.Timestamp, p.DetectedFormat,
		p.TraceabilitySource, p.Errors, p.Author, p.Reference, hash}
}

func jsQuoteRaw(s string) string { return jsQuote(s) }


// jsQuote is used inside error strings; validation errors above still use %q
// for the common ASCII cases (identical output for printable ASCII).
func strPtr(s string) *string { return &s }

var ForeignPatterns = []string{"time.windows.com", "pool.ntp.org", "time.google.com", "ntp.org",
	"time.apple.com", "time.cloudflare.com", "uk.pool", "de.pool", "us.pool",
	"time.nist.gov", "microsoft.com", "amazonaws.com"}
var IndianPatterns = []string{"time.nplindia.org", "time.nplindia.in", "nplindia", "csir-npl",
	"nic.in", "gov.in", "navic", "irnss", "samay", "india.gov"}

type PeerClassification struct {
	Host           *string `json:"host"`
	Classification string  `json:"classification"`
	Label          string  `json:"label,omitempty"`
}

func ClassifyNtpPeer(host *string) PeerClassification {
	if host == nil || *host == "" {
		return PeerClassification{Host: host, Classification: "unknown"}
	}
	h := strings.ToLower(strings.TrimSpace(*host))
	for _, p := range IndianPatterns {
		if strings.Contains(h, p) {
			return PeerClassification{Host: host, Classification: "indian", Label: "Official Indian (CSIR-NPL/NIC/Navic)"}
		}
	}
	for _, p := range ForeignPatterns {
		if strings.Contains(h, p) {
			return PeerClassification{Host: host, Classification: "foreign", Label: "Foreign NTP server"}
		}
	}
	return PeerClassification{Host: host, Classification: "unknown", Label: "Unknown / unclassified"}
}

type PeerVerdict struct {
	Peers         []PeerClassification
	HasForeign    bool
	HasIndian     bool
	Verdict       string
	Summary       string
}

func ClassifyPeers(hosts []string) PeerVerdict {
	cls := []PeerClassification{}
	hf, hi := false, false
	for _, h := range hosts {
		c := ClassifyNtpPeer(&h)
		cls = append(cls, c)
		if c.Classification == "foreign" {
			hf = true
		}
		if c.Classification == "indian" {
			hi = true
		}
	}
	verdict, summary := "unknown", "No NTP peers identified."
	if hf && hi {
		verdict, summary = "mixed", "System syncs to both Indian and foreign NTP servers."
	} else if hf {
		verdict, summary = "foreign", "System is syncing to foreign NTP servers — not traceable to UTC(NPLI)."
	} else if hi {
		verdict, summary = "indian", "System is syncing to official Indian CSIR-NPL/NIC/NavIC servers."
	}
	return PeerVerdict{Peers: cls, HasForeign: hf, HasIndian: hi, Verdict: verdict, Summary: summary}
}

var _ = strings.TrimSpace
