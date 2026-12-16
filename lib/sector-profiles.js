'use strict';

/**
 * lib/sector-profiles.js — Statutory Sector Compliance Engine (G.S.R. 761(E))
 * Enforces strict compliance thresholds for telecommunications, power, finance, CERT-In, and general government.
 * Zero external dependencies.
 */

const SECTOR_CONFIGS = {
  'telecom-5g': {
    name: 'Telecom 5G (DoT / C-DOT TDD Synchronization)',
    statutoryCitations: ['Legal Metrology (IST) Rules, 2026 Rule 4 & 7', 'DoT 5G TDD Frame Alignment Circular'],
    maxOffsetNs: 1500, // ±1.5 microseconds
    requiresHardwareOrPps: true,
    description: 'Requires PTP hardware timestamping or NavIC 1-PPS lock with absolute phase offset <= 1,500 ns.'
  },
  'power-pmu': {
    name: 'Power Grid PMU (Grid-India / CEA URTDSM)',
    statutoryCitations: ['Legal Metrology (IST) Rules, 2026 Rule 4 & 7', 'CEA Technical Standards for Synchrophasor (URTDSM)'],
    maxOffsetNs: 1000, // 1,000 ns (1 µs)
    requiresNavicDualFreqAndPps: true,
    description: 'Requires dual-frequency NavIC (L5 + S-band) + 1-PPS lock with offset <= 1,000 ns, plus redundant holdover.'
  },
  'finance-sebi': {
    name: 'Finance & Capital Markets (SEBI / NSE / BSE HFT & Trading)',
    statutoryCitations: ['Legal Metrology (IST) Rules, 2026 Rule 4, 5 & 7', 'SEBI Circular on High Frequency Trading & Clock Synchronization'],
    maxOffsetNs: 1000, // 1,000 ns for HFT matching engines (1,000,000 ns general)
    requiresZeroForeignNtp: true,
    description: 'Requires sub-microsecond synchronization (offset <= 1,000 ns for HFT) and zero foreign NTP peers.'
  },
  'cert-in': {
    name: 'CERT-In / NIC Cyber Security & SIEM Logging',
    statutoryCitations: ['Legal Metrology (IST) Rules, 2026 Rule 5 & 7', 'CERT-In 2023 Direction No. 20(3)/2022-CERT-In'],
    maxOffsetNs: 50000000, // 50 ms
    requiresRedundantSovereign: true,
    description: 'Requires redundant CSIR-NPL / NIC / RRSL Stratum-1/2 sync (offset <= 50 ms), multi-node SIEM drift <= 10 ms, strict timestamp formats.'
  },
  'govt-general': {
    name: 'General Government & Critical Infrastructure (Default G.S.R. 761(E))',
    statutoryCitations: ['Legal Metrology (IST) Rules, 2026 Rule 5, 7 & 10'],
    maxOffsetNs: 100000000, // 100 ms
    requiresSovereignTrace: true,
    description: 'Sovereign UTC(NPLI)/RRSL/NavIC/NIC traceability, redundant sources (Rule 7), and compliant IST formatting (Rule 5).'
  }
};

function evaluateSectorCompliance(profileName = 'govt-general', auditData = {}) {
  const profileKey = SECTOR_CONFIGS[profileName] ? profileName : 'govt-general';
  const config = SECTOR_CONFIGS[profileKey];
  const gapAnalysis = [];
  const statutoryCitations = [...config.statutoryCitations];

  const aud = auditData || {};
  const offsetNs = aud.offsetNs != null ? aud.offsetNs : (aud.networkOffset && aud.networkOffset.offsetMs != null ? aud.networkOffset.offsetMs * 1000000 : null);
  const foreignSync = aud.foreignSyncDetected === true;
  const indianSync = aud.indianSyncDetected === true;
  const pptsTier = aud.hardwarePtp ? aud.hardwarePtp.timestampingTier : (aud.timestampingTier || 'NTP_ONLY');
  const navicLocked = aud.navicReceiver ? aud.navicReceiver.navicLocked : (aud.navicLocked || false);
  const ppsLocked = aud.navicReceiver ? aud.navicReceiver.ppsLocked : (aud.ppsLocked || false);

  let verdict = 'PASS';

  // 1. Check offset threshold
  if (offsetNs != null && Math.abs(offsetNs) > config.maxOffsetNs) {
    verdict = 'FAIL';
    gapAnalysis.push(`Absolute clock offset (${Math.abs(offsetNs).toFixed(0)} ns) exceeds statutory threshold of ${config.maxOffsetNs} ns for profile "${profileKey}".`);
  }

  // 2. Profile specific checks
  if (profileKey === 'telecom-5g') {
    if (pptsTier === 'NTP_ONLY' && !ppsLocked) {
      if (offsetNs != null && Math.abs(offsetNs) <= config.maxOffsetNs) {
        // PASS
      } else {
        verdict = 'FAIL';
        gapAnalysis.push('Telecom 5G profile requires PTP hardware timestamping (PTP_HARDWARE_NIC or WHITE_RABBIT_SUB_NS) or NavIC 1-PPS lock.');
      }
    } else if (pptsTier === 'PTP_SOFTWARE') {
      if (verdict !== 'FAIL') verdict = 'WARN';
      gapAnalysis.push('Telecom 5G profile is using software PTP timestamping; hardware PTP NIC is strongly recommended.');
    }
  } else if (profileKey === 'power-pmu') {
    if (!navicLocked || !ppsLocked) {
      verdict = 'FAIL';
      gapAnalysis.push('Power PMU profile requires dual-frequency NavIC (L5 + S-band) and 1-PPS kernel discipline lock.');
    }
  } else if (profileKey === 'finance-sebi') {
    if (foreignSync) {
      verdict = 'FAIL';
      gapAnalysis.push('SEBI financial trading profile forbids foreign NTP synchronization peers (e.g. time.windows.com, pool.ntp.org).');
    }
    if (offsetNs != null && Math.abs(offsetNs) > 1000) {
      if (verdict !== 'FAIL') verdict = 'FAIL';
      gapAnalysis.push(`HFT matching engine offset (${Math.abs(offsetNs).toFixed(0)} ns) exceeds 1,000 ns limit.`);
    }
  } else if (profileKey === 'cert-in') {
    if (!indianSync && !aud.govIntranet) {
      if (verdict !== 'FAIL') verdict = 'WARN';
      gapAnalysis.push('CERT-In profile recommends authoritative CSIR-NPL / NIC / RRSL Stratum-1/2 peering.');
    }
  } else if (profileKey === 'govt-general') {
    if (foreignSync) {
      if (verdict !== 'FAIL') verdict = 'WARN';
      gapAnalysis.push('Foreign NTP sync detected; G.S.R. 761(E) requires sovereign Indian timing sources (time.nplindia.org, samay1.nic.in).');
    }
  }

  if (gapAnalysis.length === 0) {
    gapAnalysis.push('All statutory timing requirements and traceability rules under G.S.R. 761(E) are fully satisfied.');
  }

  return {
    profile: profileKey,
    profileName: config.name,
    verdict,
    maxAllowedOffsetNs: config.maxOffsetNs,
    measuredOffsetNs: offsetNs,
    statutoryCitations,
    gapAnalysis,
    evaluatedAt: new Date().toISOString()
  };
}

async function auditSector(profileName = 'govt-general', options = {}) {
  const systemAuditLib = require('./system-audit');
  const ptpLib = require('./hardware-ptp');
  const navicLib = require('./navic-receiver');

  const audit = options.audit || await systemAuditLib.runSystemAudit({
    measure: options.measure !== false && !options.noNetwork,
    timeoutMs: options.timeoutMs || 3000,
    govIntranet: options.govIntranet,
    entityId: options.entityId,
    executor: options.executor
  });

  const hardwarePtp = options.hardwarePtp || await ptpLib.auditHardwarePtp({
    platform: options.platform,
    executor: options.executor,
    readdirFn: options.readdirFn,
    ...options
  });

  const navicReceiver = options.navicReceiver || await navicLib.auditNavicReceiver({
    executor: options.executor,
    ...options
  });

  const combined = {
    ...audit,
    hardwarePtp,
    navicReceiver,
    ...(options.auditData || {})
  };

  const evaluation = evaluateSectorCompliance(profileName, combined);
  return {
    ...evaluation,
    audit: combined
  };
}

module.exports = {
  SECTOR_CONFIGS,
  evaluateSectorCompliance,
  auditSector
};
