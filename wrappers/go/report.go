package bharatist

import "time"

type PeerInfo struct {
	Host           string `json:"host"`
	Classification string `json:"classification"`
}

type DossierInput struct {
	Now                 time.Time
	Hostname            *string
	Platform            *string
	Verdict             string
	ForeignSyncDetected bool
	IndianSyncDetected  bool
	Peers               []PeerInfo
	OffsetMs            *int64
	NetworkOffset       *ProbeResult
}

type dossierReceipt struct {
	Standard            string     `json:"standard"`
	TimestampIST        string     `json:"timestampIST"`
	ISOIST              string     `json:"isoIst"`
	Hostname            *string    `json:"hostname"`
	Platform            *string    `json:"platform"`
	Verdict             string     `json:"verdict"`
	ForeignSyncDetected bool       `json:"foreignSyncDetected"`
	IndianSyncDetected  bool       `json:"indianSyncDetected"`
	Peers               []PeerInfo `json:"peers"`
	OffsetMsFromUtcNpli *int64     `json:"offsetMsFromUtcNpli"`
	NetworkMethod       *string    `json:"networkMethod"`
	Author              string     `json:"author"`
	Project             string     `json:"project"`
	Reference           string     `json:"reference"`
}

func buildReceipt(in DossierInput) dossierReceipt {
	now := in.Now
	if now.IsZero() {
		now = time.Now()
	}
	ist := FormatISTAt(now)
	offset := in.OffsetMs
	var method *string
	if in.NetworkOffset != nil {
		if offset == nil {
			offset = in.NetworkOffset.OffsetMs
		}
		if in.NetworkOffset.Method != "" {
			m := in.NetworkOffset.Method
			method = &m
		}
	}
	verdict := in.Verdict
	if verdict == "" {
		verdict = "unknown"
	}
	peers := in.Peers
	if peers == nil {
		peers = []PeerInfo{}
	}
	for i := range peers {
		if peers[i].Classification == "" {
			peers[i].Classification = "unknown"
		}
	}
	return dossierReceipt{Standard: DossierStandard, TimestampIST: ist.DateTime, ISOIST: ist.ISOIST,
		Hostname: in.Hostname, Platform: in.Platform, Verdict: verdict,
		ForeignSyncDetected: in.ForeignSyncDetected, IndianSyncDetected: in.IndianSyncDetected,
		Peers: peers, OffsetMsFromUtcNpli: offset, NetworkMethod: method,
		Author: "Xavier Moorkattil", Project: "Project SOVEREIGN-CHRONOS",
		Reference: "https://sovereign-chronos.vercel.app/about"}
}

func BuildDossierReceipt(in DossierInput) string { return marshalJS(buildReceipt(in)) }
func DossierReceiptSHA256(in DossierInput) string { return sha256Hex(BuildDossierReceipt(in)) }
