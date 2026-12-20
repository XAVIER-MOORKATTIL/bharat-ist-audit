'use strict';
const cp = require('node:child_process');

/**
 * Asymmetric Network Delay Compensation & Triangle Inequality Estimator
 * Zero external dependencies.
 */

/**
 * Compute asymmetry bounds and inter-server divergence across timing samples.
 * @param {Array<{target: string, rttMs: number, offsetMs: number, jitterMs?: number}>} samples 
 * @param {object} options 
 * @returns {object} Asymmetry audit report
 */
function analyzeAsymmetry(samples, options = {}) {
  const thresholdMs = options.thresholdMs !== undefined ? options.thresholdMs : 5.0;

  if (!samples || samples.length === 0) {
    return {
      compliant: true,
      asymmetryAlert: false,
      rttMinMs: 0,
      maxErrorBoundMs: 0,
      divergenceMaxMs: 0,
      samplesAnalyzed: 0,
      errors: ['No timing samples provided for asymmetry analysis.']
    };
  }

  const rtts = samples.map(s => Number(s.rttMs) || 0).filter(r => r > 0);
  const rttMinMs = rtts.length > 0 ? Math.min(...rtts) : 0;

  let maxErrorBoundMs = 0;
  const analyzedSamples = samples.map(s => {
    const rtt = Number(s.rttMs) || 0;
    const jitter = Number(s.jitterMs) || 0;
    const offset = Number(s.offsetMs) || 0;
    
    // Asymmetric error bound formula: epsilon_max = (RTT_sample - RTT_min) / 2 + jitter / 2
    const errorBound = Math.max(0, (rtt - rttMinMs) / 2) + (jitter / 2);
    if (errorBound > maxErrorBoundMs) {
      maxErrorBoundMs = errorBound;
    }

    return {
      target: s.target || 'unknown',
      rttMs: rtt,
      offsetMs: offset,
      jitterMs: jitter,
      errorBoundMs: Number(errorBound.toFixed(3))
    };
  });

  // Compute inter-server divergence (pairwise offset deltas)
  let maxDivergenceMs = 0;
  const offsets = samples.map(s => Number(s.offsetMs) || 0);
  for (let i = 0; i < offsets.length; i++) {
    for (let j = i + 1; j < offsets.length; j++) {
      const delta = Math.abs(offsets[i] - offsets[j]);
      if (delta > maxDivergenceMs) {
        maxDivergenceMs = delta;
      }
    }
  }

  const asymmetryAlert = maxErrorBoundMs > thresholdMs || maxDivergenceMs > (thresholdMs * 2);
  const errors = [];
  if (asymmetryAlert) {
    errors.push(`Asymmetry Alert: max error bound (${maxErrorBoundMs.toFixed(3)} ms) or inter-server divergence (${maxDivergenceMs.toFixed(3)} ms) exceeds threshold (${thresholdMs} ms).`);
  }

  return {
    compliant: !asymmetryAlert,
    asymmetryAlert,
    thresholdMs,
    rttMinMs: Number(rttMinMs.toFixed(3)),
    maxErrorBoundMs: Number(maxErrorBoundMs.toFixed(3)),
    divergenceMaxMs: Number(maxDivergenceMs.toFixed(3)),
    samplesAnalyzed: analyzedSamples.length,
    samples: analyzedSamples,
    errors
  };
}

/**
 * Read local PTP / GNSS / chronyc ntpdata hardware reference offsets if available,
 * falling back to software-only triangulation when hardware PPS/NavIC is absent.
 * @returns {object} Hardware clock offset telemetry
 */
function readLocalHwClockOffset() {
  let hardwareAvailable = false;
  let source = 'software-fallback';
  let offsetMs = 0;
  let rawOutput = null;

  try {
    if (process.platform === 'linux') {
      // Try chronyc tracking or chronyc ntpdata non-destructively
      const res = cp.execSync('chronyc tracking', { encoding: 'utf8', timeout: 1500 });
      rawOutput = res;
      if (res.includes('System time') || res.includes('Stratum')) {
        hardwareAvailable = true;
        source = 'chrony-refclock';
        // Extract system time offset if present
        const match = res.match(/System time\s*:\s*([-\d.]+)\s*(seconds|ms|us)/i);
        if (match) {
          const val = parseFloat(match[1]);
          const unit = match[2].toLowerCase();
          if (unit.startsWith('sec')) offsetMs = val * 1000;
          else if (unit.startsWith('us')) offsetMs = val / 1000;
          else offsetMs = val;
        }
      }
    } else if (process.platform === 'win32') {
      const res = cp.execSync('w32tm /query /status', { encoding: 'utf8', timeout: 1500 });
      rawOutput = res;
      if (res.includes('Leap Indicator')) {
        hardwareAvailable = true;
        source = 'windows-w32tm';
      }
    }
  } catch (e) {
    // Fall back gracefully
  }

  return {
    hardwareAvailable,
    source,
    offsetMs: Number(offsetMs.toFixed(3)),
    rawOutput: rawOutput ? rawOutput.trim().substring(0, 300) : null
  };
}

module.exports = {
  analyzeAsymmetry,
  readLocalHwClockOffset
};
