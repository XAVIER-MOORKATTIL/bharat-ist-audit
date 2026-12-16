package bharatist

import (
	"encoding/binary"
	"testing"
	"time"
)

func sp(s string) *string { return &s }
func ip(v int64) *int64   { return &v }

func TestFormatIST(t *testing.T) {
	r := FormatISTAt(time.Date(2026, 12, 14, 9, 15, 0, 0, time.UTC))
	if r.DateTime != "14-12-2026-14:45:00" || r.ISOIST != "2026-12-14T14:45:00+05:30" {
		t.Fatalf("got %+v", r)
	}
}

func TestValidate(t *testing.T) {
	if !ValidateGSR761Timestamp(sp("14:45:00")).Valid {
		t.Fatal("time-only should pass")
	}
	v := ValidateGSR761Timestamp(sp("14-12-2026-14:45:00"))
	if !v.Valid || v.Format == nil || *v.Format != "DD-MM-YYYY-HH:MM:SS" {
		t.Fatalf("got %+v", v)
	}
	if ValidateGSR761Timestamp(sp("31-02-2026-10:00:00")).Valid {
		t.Fatal("31-02 must fail")
	}
	if ValidateGSR761Timestamp(sp("2026-12-14 14:45:00")).Valid {
		t.Fatal("ISO must fail")
	}
}

func TestAuditRecordMatchesNode(t *testing.T) {
	cases := []struct {
		ts, src string
		ok      bool
		hash    string
	}{
		{"14-12-2026-14:45:00", "UTC(NPLI)", true, "792105ca26d712c18e3339877b0275f7e70a8f6d71048d1ad06ee280760b87bf"},
		{"14:45:00", "UTC(NPLI)", true, "41774d29693eb98592e69fee7a7f66e26f2c7de2baa18305014ce23b425ac32f"},
		{"31-02-2026-10:00:00", "UTC(NPLI)", false, "9950fbdbe442e87749080f2604d65be36d871661f6dbc5cebf5fb02f529e72fd"},
		{"14-12-2026-14:45:00", "time.windows.com", false, "57c0df4185129da21fab2a92d05a27e780a3060cedbfb27e71fe663f33d6ba81"},
	}
	for _, c := range cases {
		r := AuditRecord(AuditInput{Timestamp: sp(c.ts), Source: c.src})
		if r.Compliant != c.ok || r.CoherenceReceiptSha256 != c.hash {
			t.Fatalf("%s %s => %+v want hash %s", c.ts, c.src, r, c.hash)
		}
	}
	r := AuditRecord(AuditInput{Timestamp: sp("")})
	if r.Compliant || r.CoherenceReceiptSha256 != "ba15d2c4f37e38df4def949a0fc11997b663fc78230fd8bddf16ebd20fd7ebb2" {
		t.Fatalf("empty => %+v", r)
	}
}

func TestClassifyAndNTP(t *testing.T) {
	if ClassifyNtpPeer(sp("time.nplindia.in")).Classification != "indian" {
		t.Fatal("nplindia.in")
	}
	if ClassifyPeers([]string{"time.windows.com", "time.nplindia.org"}).Verdict != "mixed" {
		t.Fatal("mixed")
	}
	if ComputeOffsetMs(0, 100, 100, 0) != 100 {
		t.Fatal("offset math")
	}
	buf := make([]byte, 48)
	buf[0] = 0x24
	buf[1] = 2
	binary.BigEndian.PutUint32(buf[40:44], 2208988800+1767225600)
	p, err := ParseNTPPacket(buf)
	if err != nil || p.Stratum != 2 || !p.Transmit.Equal(time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)) {
		t.Fatalf("packet %+v err %v", p, err)
	}
	if _, err := ParseNTPPacket(make([]byte, 10)); err == nil {
		t.Fatal("short packet must error")
	}
}

func TestDossierMatchesNode(t *testing.T) {
	method := "UDP NTP (port 123)"
	off := int64(412)
	got := DossierReceiptSHA256(DossierInput{
		Now: time.Date(2026, 12, 14, 9, 15, 0, 0, time.UTC), Hostname: sp("test-host"), Platform: sp("win32"),
		Verdict: "foreign", ForeignSyncDetected: true,
		Peers:         []PeerInfo{{Host: "time.windows.com", Classification: "foreign"}},
		OffsetMs:      &off,
		NetworkOffset: &ProbeResult{OffsetMs: &off, Method: method},
	})
	_ = method
	want := "1d0d9adc5323812b32bc6e5a6d11fd41f6d3e31b7adbcc05e59bd2647a9f8865"
	if got != want {
		t.Fatalf("dossier %s want %s", got, want)
	}
}
