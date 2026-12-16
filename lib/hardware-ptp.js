'use strict';

/**
 * lib/hardware-ptp.js — IEEE 1588v2 PTP, Hardware Timestamping & White Rabbit Auditor
 * Zero external dependencies. Fully injectable for unit testing.
 */

function parseEtcEthtool(output) {
  if (!output || typeof output !== 'string') return { capabilities: [], txTypes: [], rxFilters: [] };
  const lines = output.split(/\r?\n/);
  const capabilities = [];
  const txTypes = [];
  const rxFilters = [];
  let capturing = false;

  for (const line of lines) {
    if (line.includes('Capabilities:')) {
      capturing = true;
      continue;
    }
    if (capturing) {
      if (line.trim() === '' || (!line.startsWith('\t') && !line.startsWith(' '))) {
        capturing = false;
      } else {
        const trimmed = line.trim();
        capabilities.push(trimmed);
        if (trimmed.includes('HARDWARE')) txTypes.push(trimmed);
        if (trimmed.includes('FILTER')) rxFilters.push(trimmed);
      }
    }
    if (line.includes('SOF_TIMESTAMPING_') || line.includes('HWTSTAMP_')) {
      capabilities.push(line.trim());
    }
  }
  return { capabilities, txTypes, rxFilters };
}

function parsePmcDataSet(output) {
  if (!output || typeof output !== 'string') return {};
  const data = {};
  for (const line of output.split(/\r?\n/)) {
    const parts = line.split(':');
    if (parts.length >= 2) {
      const key = parts[0].trim();
      const val = parts.slice(1).join(':').trim();
      data[key] = val;
    }
  }
  return data;
}

async function auditHardwarePtp(options = {}) {
  const platform = options.platform || process.platform;
  const executor = options.executor || (async () => ({ stdout: '', stderr: '', code: 1 }));
  const readdirFn = options.readdirFn || (() => []);

  const diagnostics = {
    platform,
    timestampingTier: 'NTP_ONLY',
    grandmasterIdentity: null,
    clockClass: null,
    clockAccuracy: null,
    stepsRemoved: null,
    meanPathDelayNs: null,
    masterOffsetNs: null,
    phcDevice: null,
    ethtoolCaps: [],
    whiteRabbitLocked: false,
    sovereignTraced: false,
    details: []
  };

  if (platform === 'win32') {
    try {
      const res = await executor('w32tm', ['/query', '/status']);
      diagnostics.details.push({ source: 'w32tm', stdout: res.stdout });
      if (/ptp|hardware|gps/i.test(res.stdout || '')) diagnostics.timestampingTier = 'PTP_HARDWARE_NIC';
    } catch (e) {
      diagnostics.details.push({ source: 'w32tm', error: e.message });
    }
    if (options.windowsPtpStatus) Object.assign(diagnostics, options.windowsPtpStatus);
    return diagnostics;
  }

  let ptpDevs = [];
  try { ptpDevs = readdirFn('/sys/class/ptp').filter(e => /^ptp\d+$/.test(e)); }
  catch { ptpDevs = options.ptpDevices || []; }
  if (ptpDevs.length > 0) diagnostics.phcDevice = `/dev/${ptpDevs[0]}`;
  else if (options.phcDevice) diagnostics.phcDevice = options.phcDevice;

  const iface = options.iface || 'eth0';
  try {
    const etRes = await executor('ethtool', ['-T', iface]);
    const etParsed = parseEtcEthtool(etRes.stdout);
    diagnostics.ethtoolCaps = etParsed.capabilities;
    diagnostics.details.push({ command: `ethtool -T ${iface}`, stdout: etRes.stdout });
  } catch (e) {
    diagnostics.details.push({ command: `ethtool -T ${iface}`, error: e.message });
  }

  let currentDataSet = {};
  let parentDataSet = {};
  try {
    const curRes = await executor('pmc', ['-u', '-b', '0', 'GET CURRENT_DATA_SET']);
    currentDataSet = parsePmcDataSet(curRes.stdout);
  } catch {
    if (options.mockCurrentDataSet) currentDataSet = options.mockCurrentDataSet;
  }

  try {
    const parRes = await executor('pmc', ['-u', '-b', '0', 'GET PARENT_DATA_SET']);
    parentDataSet = parsePmcDataSet(parRes.stdout);
  } catch {
    if (options.mockParentDataSet) parentDataSet = options.mockParentDataSet;
  }

  diagnostics.masterOffsetNs = currentDataSet['stepsRemoved'] != null || currentDataSet['offsetFromMaster'] != null
    ? Number(currentDataSet['offsetFromMaster'] || currentDataSet['offset_from_master'] || 0)
    : (options.masterOffsetNs != null ? options.masterOffsetNs : null);

  diagnostics.meanPathDelayNs = currentDataSet['meanPathDelay'] != null ? Number(currentDataSet['meanPathDelay']) : (options.meanPathDelayNs != null ? options.meanPathDelayNs : null);
  diagnostics.stepsRemoved = currentDataSet['stepsRemoved'] != null ? Number(currentDataSet['stepsRemoved']) : (options.stepsRemoved != null ? options.stepsRemoved : null);
  diagnostics.grandmasterIdentity = parentDataSet['grandmasterIdentity'] || parentDataSet['grandmaster_identity'] || options.grandmasterIdentity || null;
  diagnostics.clockClass = parentDataSet['grandmasterClockQuality'] || parentDataSet['clockClass'] || options.clockClass || null;

  const hasHardwareEthtool = diagnostics.ethtoolCaps.some(c => /HARDWARE/i.test(c)) || options.hasHardwareEthtool;
  const hasPhc = !!diagnostics.phcDevice || options.hasPhc;
  const isWhiteRabbit = options.isWhiteRabbit || (diagnostics.grandmasterIdentity && /wr|whiterabbit|csir|npl|navic/i.test(diagnostics.grandmasterIdentity)) || (diagnostics.meanPathDelayNs != null && Math.abs(diagnostics.meanPathDelayNs) < 5 && diagnostics.masterOffsetNs != null && Math.abs(diagnostics.masterOffsetNs) < 1);

  if (isWhiteRabbit && hasHardwareEthtool) {
    diagnostics.timestampingTier = 'WHITE_RABBIT_SUB_NS';
    diagnostics.whiteRabbitLocked = true;
  } else if (hasHardwareEthtool && hasPhc) {
    diagnostics.timestampingTier = 'PTP_HARDWARE_NIC';
  } else if (hasPhc || diagnostics.ethtoolCaps.length > 0) {
    diagnostics.timestampingTier = 'PTP_SOFTWARE';
  } else {
    diagnostics.timestampingTier = 'NTP_ONLY';
  }

  const gmStr = String(diagnostics.grandmasterIdentity || '').toLowerCase();
  diagnostics.sovereignTraced = /npl|navic|irnss|rrsl|nic|samay|whiterabbit|wr/i.test(gmStr) || options.sovereignTraced === true;

  return diagnostics;
}

module.exports = {
  parseEtcEthtool,
  parsePmcDataSet,
  auditHardwarePtp
};
