import { AxisFeatures } from "./features";

export interface PeriodEstimate {
  period: number;
  phase: number;
}

interface Candidate extends PeriodEstimate {
  evidence: number;
  supportedBoundaries: number;
}

const isBetterCandidate = (candidate: Candidate, best: Candidate): boolean => {
  if (candidate.evidence !== best.evidence) {
    return candidate.evidence > best.evidence;
  }
  if (candidate.supportedBoundaries !== best.supportedBoundaries) {
    return candidate.supportedBoundaries > best.supportedBoundaries;
  }
  if (candidate.period !== best.period) {
    return candidate.period < best.period;
  }
  return candidate.phase < best.phase;
};

export const estimatePeriod = (
  features: AxisFeatures,
  expectedPeriod?: number,
): PeriodEstimate => {
  const { length, transitions } = features;
  if (length <= 1) {
    return { period: 1, phase: 0 };
  }

  let baseline = 0;
  for (let coordinate = 1; coordinate < length; coordinate += 1) {
    baseline += transitions[coordinate];
  }
  baseline /= length - 1;

  if (!(baseline > 0)) {
    return { period: 1, phase: 0 };
  }

  const maximumPeriod = Math.max(1, Math.floor(length / 2));
  const minimumSupport = length >= 4 ? 2 : 1;
  const hasExpectedPeriod =
    Number.isFinite(expectedPeriod) && (expectedPeriod as number) > 0;
  let best: Candidate = {
    period: 1,
    phase: 0,
    evidence: 0,
    supportedBoundaries: 0,
  };

  for (let period = 1; period <= maximumPeriod; period += 1) {
    for (let phase = 0; phase < period; phase += 1) {
      let expectedBoundaries = 0;
      let supportedBoundaries = 0;
      let excess = 0;

      for (let coordinate = 1; coordinate < length; coordinate += 1) {
        if (coordinate % period !== phase) {
          continue;
        }
        expectedBoundaries += 1;
        const relativeStrength = transitions[coordinate] - baseline;
        excess += relativeStrength;
        if (relativeStrength > 0) {
          supportedBoundaries += 1;
        }
      }

      if (
        expectedBoundaries === 0 ||
        supportedBoundaries < minimumSupport ||
        excess <= 0
      ) {
        continue;
      }

      const normalizedEvidence = excess / baseline;
      // A hint can move close evidence by at most five percent. Multiplying
      // positive evidence means a hint can never create or force support.
      const hintBias = hasExpectedPeriod
        ? 1 + 0.05 / (
          1 + Math.abs(period - (expectedPeriod as number)) /
            (expectedPeriod as number)
        )
        : 1;
      const candidate: Candidate = {
        period,
        phase,
        evidence: normalizedEvidence * hintBias,
        supportedBoundaries,
      };

      if (isBetterCandidate(candidate, best)) {
        best = candidate;
      }
    }
  }

  return best.evidence > 0
    ? { period: best.period, phase: best.phase }
    : { period: 1, phase: 0 };
};
