import { AxisFeatures } from "./features";

interface PathState {
  score: number;
  adjustment: number;
  path: number[];
}

const SCORE_EPSILON = 1e-12;

const lexicographicallySmaller = (left: number[], right: number[]): boolean => {
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) {
      return left[index] < right[index];
    }
  }
  return false;
};

const isBetterPath = (candidate: PathState, best?: PathState): boolean => {
  if (!best) {
    return true;
  }
  if (Math.abs(candidate.score - best.score) > SCORE_EPSILON) {
    return candidate.score > best.score;
  }
  if (candidate.adjustment !== best.adjustment) {
    return candidate.adjustment < best.adjustment;
  }
  return lexicographicallySmaller(candidate.path, best.path);
};

export const optimizeBoundaries = (
  features: AxisFeatures,
  expectedBoundaries: number[],
  period: number,
): number[] => {
  if (expectedBoundaries.length <= 2) {
    return [...expectedBoundaries];
  }

  let maximumTransition = 0;
  let maximumDispersion = 0;
  for (let coordinate = 1; coordinate < features.length; coordinate += 1) {
    maximumTransition = Math.max(
      maximumTransition,
      features.transitions[coordinate],
    );
    maximumDispersion = Math.max(
      maximumDispersion,
      features.localDispersion?.[coordinate] ?? 0,
    );
  }
  const radius = Math.max(1, Math.floor(period / 2));
  const edgeStart = expectedBoundaries[0];
  const edgeEnd = expectedBoundaries[expectedBoundaries.length - 1];

  const boundaryScore = (coordinate: number, expected: number): number => {
    const transition = maximumTransition > 0
      ? (
        features.transitions[coordinate] +
        0.2 * (features.transitions[coordinate - 1] ?? 0) +
        0.2 * (features.transitions[coordinate + 1] ?? 0)
      ) / maximumTransition
      : 0;
    const dispersion = maximumDispersion > 0 && features.localDispersion
      ? features.localDispersion[coordinate] / maximumDispersion
      : 0;
    return transition -
      0.12 * Math.abs(coordinate - expected) / radius -
      0.12 * dispersion;
  };

  const widthPenalty = (width: number, expectedWidth: number): number => {
    const expectedDeparture = Math.abs(expectedWidth - period);
    const excessDeparture = Math.max(
      0,
      Math.abs(width - period) - expectedDeparture,
    );
    return 0.1 * excessDeparture / Math.max(1, period);
  };

  let states: PathState[] = [{ score: 0, adjustment: 0, path: [edgeStart] }];

  for (let index = 1; index < expectedBoundaries.length - 1; index += 1) {
    const expected = expectedBoundaries[index];
    const previousExpected = expectedBoundaries[index - 1];
    const nextExpected = expectedBoundaries[index + 1];
    const neighborhoodStart = Math.floor((previousExpected + expected) / 2) + 1;
    const neighborhoodEnd = Math.ceil((expected + nextExpected) / 2) - 1;
    const candidateStart = Math.max(edgeStart + 1, expected - radius, neighborhoodStart);
    const candidateEnd = Math.min(edgeEnd - 1, expected + radius, neighborhoodEnd);
    const nextStates: PathState[] = [];

    for (let coordinate = candidateStart; coordinate <= candidateEnd; coordinate += 1) {
      let best: PathState | undefined;
      for (const state of states) {
        const previous = state.path[state.path.length - 1];
        if (coordinate <= previous) {
          continue;
        }
        const candidate: PathState = {
          score: state.score + boundaryScore(coordinate, expected) - widthPenalty(
            coordinate - previous,
            expected - previousExpected,
          ),
          adjustment: state.adjustment + Math.abs(coordinate - expected),
          path: [...state.path, coordinate],
        };
        if (isBetterPath(candidate, best)) {
          best = candidate;
        }
      }
      if (best) {
        nextStates.push(best);
      }
    }
    states = nextStates;
  }

  let best: PathState | undefined;
  const lastExpected = expectedBoundaries[expectedBoundaries.length - 2];
  const expectedLastWidth = edgeEnd - lastExpected;
  for (const state of states) {
    const last = state.path[state.path.length - 1];
    const candidate: PathState = {
      score: state.score - widthPenalty(edgeEnd - last, expectedLastWidth),
      adjustment: state.adjustment,
      path: [...state.path, edgeEnd],
    };
    if (isBetterPath(candidate, best)) {
      best = candidate;
    }
  }

  return best?.path ?? [...expectedBoundaries];
};
