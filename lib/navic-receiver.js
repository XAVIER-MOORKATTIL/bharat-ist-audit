'use strict';

/**
 * lib/navic-receiver.js — Sovereign NavIC (IRNSS) Hardware & 1-PPS Auditor
 * Zero external dependencies. Fully injectable for unit testing.
 */

function parseNmeaSentence(sentence) {
  if (!sentence || typeof sentence !== 'string') return null;
  const line = sentence.trim();
  if (!line.startsWith('$')) return null;

  const parts = line.split('*')[0].split(',');
  const tag = parts[0];

  const parsed = { tag, raw: line, satCount: 0, fixQuality: 0, hdop: null, navicPrns: [], dualFrequency: false };

  if (tag === '$GIGGA' || tag === '$GNGGA') {
    parsed.fixQuality = Number(parts[6] || 0);
    parsed.satCount = Number(parts[7] || 0);
    parsed.hdop = parts[8] ? Number(parts[8]) : null;
    if (tag === '$GIGGA' || /irnss|navic/i.test(line)) {
      parsed.dualFrequency = true;
    }
  } else if (tag === '$GNRMC' || tag === '$GIRMC') {
    parsed.status = parts[2];
  } else if (tag === '$GIGSA' || tag === '$GNGSA') {
    parsed.hdop = parts[15] ? Number(parts[15]) : null;
    for (let i = 3; i < 15; i++) {
      if (parts[i]) {
        const prn = Number(parts[i]);
        // IRNSS/NavIC PRNs are typically 1-14 or 180-195
        if ((prn >= 1 && prn <= 14) || (prn >= 180 && prn <= 195) || tag.includes('GI')) {
          parsed.navicPrns.push(prn);
        }
      }
    }
  } else if (tag === '$GPGSV' || tag === '$GIGSV') {
    parsed.satCount = Number(parts[3] || 0);
    for (let i = 4; i < parts.length - 1; i += 4) {
      const prn = Number(parts[i]);
      if (!isNaN(prn) && ((prn >= 1 && prn <= 14) || (prn >= 180 && prn <= 195) || tag.includes('GI'))) {
        parsed.navicPrns.push(prn);
      }
    }
  }
  return parsed;
}

function parseChronyNavicSources(output) {
  if (!output || typeof output !== 'string') return { sources: [], ppsLocked: false, navicLocked: false };
  const sources = [];
  let ppsLocked = false;
  let navicLocked = false;

  for (const line of output.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const isSelected = trimmed.startsWith('^*') || trimmed.startsWith('^#') || trimmed.startsWith('^?');
    const isOnline = trimmed.startsWith('^') || isSelected;

    if (/pps|nmea|navic|irnss|shm/i.test(trimmed)) {
      sources.push({ raw: trimmed, selected: isSelected, online: isOnline, refclock: trimmed.split(/\s+/)[1] || '' });
      if (/pps/i.test(trimmed) && isSelected) ppsLocked = true;
      if (/navic|irnss|nmea/i.test(trimmed) && isSelected) navicLocked = true;
    }
  }
  return { sources, ppsLocked, navicLocked };
}

async function auditNavicReceiver(options = {}) {
  const executor = options.executor || (async () => ({ stdout: '', stderr: '', code: 1 }));
  const readTextFn = options.readTextFn || (() => '');

  const diagnostics = {
    navicLocked: false,
    ppsLocked: false,
    satellitesLocked: 0,
    dualFrequencyL5S: false,
    hdop: null,
    fixQuality: 0,
    navicPrns: [],
    sources: [],
    details: []
  };

  // 1. Check chrony sources or gpspipe / ntpq output if provided or executed
  let chronyOut = options.chronycSources || '';
  if (!chronyOut) {
    try {
      const res = await executor('chronyc', ['sources']);
      chronyOut = res.stdout;
      diagnostics.details.push({ command: 'chronyc sources', stdout: res.stdout });
    } catch (e) {
      diagnostics.details.push({ command: 'chronyc sources', error: e.message });
    }
  }

  const chronyParsed = parseChronyNavicSources(chronyOut);
  diagnostics.sources.push(...chronyParsed.sources);
  diagnostics.ppsLocked = chronyParsed.ppsLocked || options.ppsLocked === true;
  diagnostics.navicLocked = chronyParsed.navicLocked || options.navicLocked === true;

  // 2. Parse NMEA / NavIC sentences from feed or options
  const nmeaFeed = options.nmeaFeed || [];
  for (const sentence of nmeaFeed) {
    const parsed = parseNmeaSentence(sentence);
    if (parsed) {
      if (parsed.satCount > diagnostics.satellitesLocked) diagnostics.satellitesLocked = parsed.satCount;
      if (parsed.fixQuality > diagnostics.fixQuality) diagnostics.fixQuality = parsed.fixQuality;
      if (parsed.hdop != null) diagnostics.hdop = parsed.hdop;
      if (parsed.dualFrequency) diagnostics.dualFrequencyL5S = true;
      if (parsed.navicPrns && parsed.navicPrns.length > 0) {
        diagnostics.navicPrns.push(...parsed.navicPrns);
        diagnostics.navicLocked = true;
      }
    }
  }

  diagnostics.navicPrns = [...new Set(diagnostics.navicPrns)];
  if (diagnostics.navicPrns.length > 0) {
    diagnostics.navicLocked = true;
    diagnostics.dualFrequencyL5S = true;
  }

  if (options.satellitesLocked != null) diagnostics.satellitesLocked = options.satellitesLocked;
  if (options.fixQuality != null) diagnostics.fixQuality = options.fixQuality;
  if (options.dualFrequencyL5S != null) diagnostics.dualFrequencyL5S = options.dualFrequencyL5S;

  return diagnostics;
}

module.exports = {
  parseNmeaSentence,
  parseChronyNavicSources,
  auditNavicReceiver
};
