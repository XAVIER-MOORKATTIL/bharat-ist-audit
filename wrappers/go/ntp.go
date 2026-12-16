package bharatist

import (
	"context"
	"crypto/tls"
	"encoding/binary"
	"fmt"
	"io"
	"math"
	"net"
	"net/http"
	"time"
)

const ntpEpochOffset = 2208988800

func BuildNTPPacket() []byte {
	b := make([]byte, 48)
	b[0] = 0x23 // LI=0, VN=4, Mode=3 client
	return b
}

func ntpTimeToTime(buf []byte, off int) *time.Time {
	sec := binary.BigEndian.Uint32(buf[off : off+4])
	frac := binary.BigEndian.Uint32(buf[off+4 : off+8])
	if sec == 0 && frac == 0 {
		return nil
	}
	ms := int64(sec-ntpEpochOffset)*1000 + int64(math.Floor(float64(frac)/4294967296*1000))
	t := time.UnixMilli(ms).UTC()
	return &t
}

type ParsedPacket struct {
	Transmit  *time.Time
	Originate *time.Time
	Receive   *time.Time
	Stratum   int
	Mode      int
}

func ParseNTPPacket(buf []byte) (ParsedPacket, error) {
	if len(buf) < 48 {
		return ParsedPacket{}, fmt.Errorf("Invalid NTP packet")
	}
	return ParsedPacket{Transmit: ntpTimeToTime(buf, 40), Originate: ntpTimeToTime(buf, 24),
		Receive: ntpTimeToTime(buf, 32), Stratum: int(buf[1]), Mode: int(buf[0] & 7)}, nil
}

func ComputeOffsetMs(t1, t2, t3, t4 int64) int64 {
	return int64(math.Round(float64((t2-t1)+(t3-t4)) / 2))
}

type ProbeResult struct {
	Host        string  `json:"host"`
	Protocol    string  `json:"protocol,omitempty"`
	Port        int     `json:"port,omitempty"`
	Success     bool    `json:"success"`
	Error       string  `json:"error,omitempty"`
	ServerTime  *string `json:"serverTime,omitempty"`
	Stratum     *int    `json:"stratum,omitempty"`
	OffsetMs    *int64  `json:"offsetMs,omitempty"`
	RoundTripMs *int64  `json:"roundTripMs,omitempty"`
	StatusCode  *int    `json:"statusCode,omitempty"`
	Method      string  `json:"method,omitempty"`
	Target      string  `json:"target,omitempty"`
	UdpError    string  `json:"udpError,omitempty"`
}

func isoMs(t *time.Time) *string {
	if t == nil {
		return nil
	}
	s := t.UTC().Format("2006-01-02T15:04:05.000Z")
	return &s
}

func ProbeNTPUDP(host string, timeout time.Duration) ProbeResult {
	if host == "" {
		host = NPLHost
	}
	r := ProbeResult{Host: host, Protocol: "udp-ntp", Port: 123}
	conn, err := net.DialTimeout("udp4", net.JoinHostPort(host, "123"), timeout)
	if err != nil {
		r.Error = err.Error()
		return r
	}
	defer conn.Close()
	_ = conn.SetDeadline(time.Now().Add(timeout))
	t1 := time.Now().UnixMilli()
	if _, err := conn.Write(BuildNTPPacket()); err != nil {
		r.Error = err.Error()
		return r
	}
	buf := make([]byte, 512)
	n, err := conn.Read(buf)
	if err != nil {
		if ne, ok := err.(net.Error); ok && ne.Timeout() {
			r.Error = fmt.Sprintf("Timeout after %dms", timeout.Milliseconds())
		} else {
			r.Error = err.Error()
		}
		return r
	}
	t4 := time.Now().UnixMilli()
	p, err := ParseNTPPacket(buf[:n])
	if err != nil {
		r.Error = err.Error()
		return r
	}
	r.Success = true
	r.ServerTime = isoMs(p.Transmit)
	sv := p.Stratum
	r.Stratum = &sv
	if p.Receive != nil && p.Transmit != nil {
		off := ComputeOffsetMs(t1, p.Receive.UnixMilli(), p.Transmit.UnixMilli(), t4)
		r.OffsetMs = &off
	}
	rt := t4 - t1
	r.RoundTripMs = &rt
	return r
}


func ProbeHTTPDate(host string, timeout time.Duration, useHTTPS bool) ProbeResult {
	proto := "https-date"
	scheme := "https"
	if !useHTTPS {
		proto, scheme = "http-date", "http"
	}
	r := ProbeResult{Host: host, Protocol: proto}
	tr := &http.Transport{TLSClientConfig: &tls.Config{MinVersion: tls.VersionTLS12}}
	client := &http.Client{Transport: tr, Timeout: timeout}
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, scheme+"://"+host+"/", nil)
	t1 := time.Now().UnixMilli()
	resp, err := client.Do(req)
	if err != nil {
		r.Error = err.Error()
		return r
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, resp.Body)
	t4 := time.Now().UnixMilli()
	sc := resp.StatusCode
	r.StatusCode = &sc
	h := resp.Header.Get("Date")
	if h == "" {
		r.Error = "No Date header"
		return r
	}
	serverT, err := http.ParseTime(h)
	if err != nil {
		r.Error = "Unparseable Date header"
		return r
	}
	ms := serverT.UnixMilli()
	off := int64(math.Round(float64(ms) - float64(t1+t4)/2))
	rt := t4 - t1
	r.Success = true
	r.ServerTime = isoMs(&serverT)
	r.OffsetMs = &off
	r.RoundTripMs = &rt
	return r
}

func MeasureOffsetAgainstNPL(host string, timeout time.Duration) ProbeResult {
	if host == "" {
		host = NPLHost
	}
	udp := ProbeNTPUDP(host, timeout)
	if udp.Success {
		udp.Method = "UDP NTP (port 123)"
		udp.Target = host
		return udp
	}
	hsTimeout := timeout
	if hsTimeout < 4000*time.Millisecond {
		hsTimeout = 4000 * time.Millisecond
	}
	hs := ProbeHTTPDate(host, hsTimeout, true)
	if hs.Success {
		hs.Method = "HTTPS Date header fallback"
		hs.Target = host
		hs.UdpError = udp.Error
		return hs
	}
	ht := ProbeHTTPDate(host, 4000*time.Millisecond, false)
	if ht.Success {
		ht.Method = "HTTP Date header fallback"
		ht.Target = host
		ht.UdpError = udp.Error
		return ht
	}
	fb := ht.Error
	if fb == "" {
		fb = hs.Error
	}
	return ProbeResult{Host: host, Target: host, Success: false, Method: "none",
		Error: fmt.Sprintf("UDP NTP failed (%s); HTTP fallback failed (%s)", udp.Error, fb)}
}
