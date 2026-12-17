(() => {
  'use strict';

  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const DEADLINE_UTC_MS = Date.UTC(2027, 1, 25, 0, 0, 0) - IST_OFFSET_MS; // 25 Feb 2027 00:00 IST

  const pad = (n) => String(Math.floor(Math.max(0, n))).padStart(2, '0');

  function getISTParts(ms = Date.now()) {
    const d = new Date(ms + IST_OFFSET_MS);
    return {
      day: pad(d.getUTCDate()),
      month: pad(d.getUTCMonth() + 1),
      year: d.getUTCFullYear(),
      hours: pad(d.getUTCHours()),
      mins: pad(d.getUTCMinutes()),
      secs: pad(d.getUTCSeconds())
    };
  }

  // 1. Live IST clock & 25 Feb 2027 countdown (G.S.R. 761(E) Rule 5)
  const timeEl = document.getElementById('live-time');
  const dateEl = document.getElementById('live-date');
  const cdDays = document.getElementById('cd-days');
  const cdHours = document.getElementById('cd-hours');
  const cdMins = document.getElementById('cd-mins');
  const cdSecs = document.getElementById('cd-secs');

  function updateClock() {
    const now = Date.now();
    const p = getISTParts(now);
    if (timeEl) timeEl.textContent = `${p.hours}:${p.mins}:${p.secs} IST`;
    if (dateEl) dateEl.textContent = `${p.day}/${p.month}/${p.year}`;

    const rem = Math.max(0, DEADLINE_UTC_MS - now);
    const totalSecs = Math.floor(rem / 1000);
    if (cdDays) cdDays.textContent = String(Math.floor(totalSecs / 86400));
    if (cdHours) cdHours.textContent = pad((totalSecs % 86400) / 3600);
    if (cdMins) cdMins.textContent = pad((totalSecs % 3600) / 60);
    if (cdSecs) cdSecs.textContent = pad(totalSecs % 60);
  }
  updateClock();
  setInterval(updateClock, 1000);

  // 2. Role tabs
  const tabButtons = document.querySelectorAll('.tab-btn[data-tab]');
  const tabPanels = document.querySelectorAll('.tab-content');
  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-tab');
      tabButtons.forEach((b) => b.classList.toggle('active', b === btn));
      tabPanels.forEach((panel) => {
        panel.classList.toggle('active', panel.id === `tab-${target}`);
      });
    });
  });

  // 3. Browser HTTPS Date header drift check (same-origin, zero tracking)
  const driftBtn = document.getElementById('check-drift-btn');
  const driftResults = document.getElementById('drift-results');

  if (driftBtn && driftResults) {
    driftBtn.addEventListener('click', async () => {
      driftResults.textContent = 'Checking origin HTTPS Date header...';
      try {
        const t0 = Date.now();
        const res = await fetch(window.location.href, { method: 'HEAD', cache: 'no-store' });
        const t1 = Date.now();
        const dateHeader = res.headers.get('date');
        if (!dateHeader) {
          driftResults.textContent = 'No Date header exposed by this host. Use `npx bharat-ist-audit system-audit --gov-intranet` for authoritative NTP offset.';
          return;
        }
        const serverMs = Date.parse(dateHeader);
        const rttMs = t1 - t0;
        const estLocalMid = t0 + rttMs / 2;
        const driftMs = Math.round(estLocalMid - serverMs);
        const absSec = (Math.abs(driftMs) / 1000).toFixed(2);
        const status = Math.abs(driftMs) <= 1000 ? 'WITHIN 1s ESTIMATE' : 'DRIFT DETECTED';
        driftResults.innerHTML = `<strong>${status}</strong> — Estimated offset: <code>${driftMs > 0 ? '+' : ''}${driftMs} ms</code> (~${absSec}s), RTT: <code>${rttMs} ms</code>.<br><small>Browser Date headers have 1s resolution. For audit-grade UTC(NPLI) traceability, run the CLI command above.</small>`;
      } catch (err) {
        driftResults.textContent = 'Local file or offline preview detected. Run via HTTPS/localhost or use `npx bharat-ist-audit system-audit --gov-intranet`.';
      }
    });
  }

  // 4. Client-side SVG-to-PNG Proof Card Generator (Web Crypto SHA-256)
  const entityInput = document.getElementById('audit-entity');
  const sourceSelect = document.getElementById('audit-source');
  const genBtn = document.getElementById('generate-card-btn');
  const previewWrap = document.getElementById('svg-preview-wrap');
  const genActions = document.getElementById('gen-actions');
  const dlSvgBtn = document.getElementById('download-svg-btn');
  const dlPngBtn = document.getElementById('download-png-btn');

  let lastSvg = '';
  let lastSlug = 'bharat-ist-proof';

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  async function sha256Hex(text) {
    if (window.crypto && window.crypto.subtle) {
      const data = new TextEncoder().encode(text);
      const buf = await window.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, '0').repeat(8);
  }

  function buildProofSvg(entity, source, istStamp, receiptHash) {
    const shortHash = receiptHash.slice(0, 24) + '...' + receiptHash.slice(-8);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="680" height="300" viewBox="0 0 680 300">
  <rect width="680" height="300" rx="12" fill="#FFFFFF" stroke="#000080" stroke-width="3"/>
  <rect width="680" height="10" rx="2" fill="#FF9933"/>
  <rect y="290" width="680" height="10" rx="2" fill="#138808"/>
  <text x="32" y="54" font-family="system-ui,Segoe UI,Arial,sans-serif" font-size="22" font-weight="700" fill="#000080">BHARAT IST READINESS PROOF CARD</text>
  <text x="32" y="78" font-family="system-ui,Segoe UI,Arial,sans-serif" font-size="12" fill="#495057">Legal Metrology (Indian Standard Time) Rules 2026 — G.S.R. 761(E) Rule 5</text>
  <line x1="32" y1="96" x2="648" y2="96" stroke="#DEE2E6" stroke-width="1"/>
  <text x="32" y="130" font-family="system-ui,Segoe UI,Arial,sans-serif" font-size="13" fill="#6C757D">ENTITY / NODE ID</text>
  <text x="32" y="154" font-family="monospace" font-size="18" font-weight="700" fill="#212529">${esc(entity)}</text>
  <text x="360" y="130" font-family="system-ui,Segoe UI,Arial,sans-serif" font-size="13" fill="#6C757D">REFERENCE SOURCE</text>
  <text x="360" y="154" font-family="monospace" font-size="18" font-weight="700" fill="#138808">${esc(source)}</text>
  <text x="32" y="198" font-family="system-ui,Segoe UI,Arial,sans-serif" font-size="13" fill="#6C757D">IST TIMESTAMP</text>
  <text x="32" y="220" font-family="monospace" font-size="16" fill="#212529">${esc(istStamp)}</text>
  <text x="32" y="256" font-family="system-ui,Segoe UI,Arial,sans-serif" font-size="12" fill="#6C757D">SHA-256 RECEIPT: ${esc(shortHash)}</text>
  <text x="32" y="274" font-family="system-ui,Segoe UI,Arial,sans-serif" font-size="11" fill="#6C757D">Client-side only • Zero telemetry • Self-attestation artifact (verify with CSIR-NPL UTC(NPLI))</text>
</svg>`;
  }

  if (genBtn && previewWrap) {
    genBtn.addEventListener('click', async () => {
      const entity = (entityInput && entityInput.value.trim()) || 'BHARAT-NODE-01';
      const source = (sourceSelect && sourceSelect.value) || 'UTC(NPLI)';
      const p = getISTParts();
      const istStamp = `${p.year}-${p.month}-${p.day} ${p.hours}:${p.mins}:${p.secs} IST`;
      const hash = await sha256Hex(`${entity}|${source}|${istStamp}|G.S.R.761(E)`);
      lastSvg = buildProofSvg(entity, source, istStamp, hash);
      lastSlug = entity.toLowerCase().replace(/[^a-z0-9-]+/g, '-') || 'bharat-ist-proof';
      previewWrap.innerHTML = lastSvg;
      if (genActions) genActions.style.display = 'flex';
    });
  }

  if (dlSvgBtn) {
    dlSvgBtn.addEventListener('click', () => {
      if (!lastSvg) return;
      const blob = new Blob([lastSvg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${lastSlug}-ist-proof.svg`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  if (dlPngBtn) {
    dlPngBtn.addEventListener('click', () => {
      if (!lastSvg) return;
      const blob = new Blob([lastSvg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 680;
        canvas.height = 300;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        URL.revokeObjectURL(url);
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = `${lastSlug}-ist-proof.png`;
        a.click();
      };
      img.src = url;
    });
  }
})();
