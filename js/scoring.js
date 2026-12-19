/**
 * Deterministic similarity scoring and authentication decision engine.
 * Keeps similarity calculation completely independent of the tolerance slider.
 */

import { isValidInterval, isValidIntervalArray, normalizeIntervals } from "./timing.js";

/**
 * Scores a single expected vs. actual interval pair:
 * Score = max(0, (1 - |A - E| / E) * 100)
 *
 * Example: expected = 200, actual = 300 -> 50
 */
export function calculateIntervalScore(expected, actual) {
  if (!isValidInterval(expected) || !isValidInterval(actual)) {
    throw new Error("Invalid interval");
  }

  return Math.max(0, (1 - Math.abs(actual - expected) / expected) * 100);
}

/**
 * Calculates overall rhythm similarity as the arithmetic mean of
 * individual interval scores (0 to 100). No intermediate rounding.
 */
export function calculateSimilarity(expected, actual) {
  if (
    !Array.isArray(expected) ||
    !Array.isArray(actual) ||
    expected.length === 0 ||
    expected.length !== actual.length
  ) {
    throw new Error("Invalid timing profiles");
  }

  let total = 0;

  for (let i = 0; i < expected.length; i++) {
    total += calculateIntervalScore(expected[i], actual[i]);
  }

  const similarity = total / expected.length;

  if (!Number.isFinite(similarity)) {
    throw new Error("Non-finite similarity result");
  }

  return similarity;
}

/**
 * Maps an individual interval score to a semantic match category
 * for accessible text badges and CSS color coding.
 */
export function classifyIntervalMatch(score) {
  if (score >= 80) {
    return "match";
  }
  if (score >= 55) {
    return "drift";
  }
  return "mismatch";
}

/**
 * Authentication condition: TEXT_MATCH && RHYTHM_MATCH.
 * High rhythm similarity can never bypass an incorrect passphrase.
 */
export function authenticate({ passphraseCorrect, similarity, tolerance }) {
  if (!passphraseCorrect) {
    return {
      unlocked: false,
      reason: "INCORRECT_PASSPHRASE"
    };
  }

  if (
    typeof similarity !== "number" ||
    !Number.isFinite(similarity) ||
    typeof tolerance !== "number" ||
    !Number.isFinite(tolerance)
  ) {
    return {
      unlocked: false,
      reason: "INVALID_TIMING_DATA"
    };
  }

  const unlocked = similarity >= tolerance;

  return {
    unlocked,
    reason: unlocked ? "ACCESS_GRANTED" : "RHYTHM_MISMATCH"
  };
}

/**
 * Evaluates a completed verification attempt against the enrolled intervals
 * in either "strict" (raw ms) or "normalized" (relative ratio) mode.
 */
export function evaluateAttempt({
  passphrase,
  expectedIntervals,
  expectedNormalizedIntervals = null,
  actualIntervals,
  passphraseCorrect,
  tolerance,
  rhythmMode = "strict"
}) {
  if (!passphraseCorrect) {
    const decision = authenticate({
      passphraseCorrect: false,
      similarity: null,
      tolerance
    });

    return {
      ...decision,
      passphraseCorrect: false,
      similarity: null,
      tolerance,
      rhythmMode,
      comparisons: []
    };
  }

  if (
    !isValidIntervalArray(expectedIntervals) ||
    !isValidIntervalArray(actualIntervals) ||
    expectedIntervals.length !== actualIntervals.length
  ) {
    return {
      unlocked: false,
      reason: "INVALID_TIMING_DATA",
      passphraseCorrect: true,
      similarity: null,
      tolerance,
      rhythmMode,
      comparisons: []
    };
  }

  const hasPrecomputedNormalized =
    isValidIntervalArray(expectedNormalizedIntervals) &&
    expectedNormalizedIntervals.length === expectedIntervals.length;

  const expectedForScore =
    rhythmMode === "normalized"
      ? (hasPrecomputedNormalized
          ? expectedNormalizedIntervals
          : normalizeIntervals(expectedIntervals))
      : expectedIntervals;

  const actualForScore =
    rhythmMode === "normalized"
      ? normalizeIntervals(actualIntervals)
      : actualIntervals;

  const similarity = calculateSimilarity(expectedForScore, actualForScore);
  const decision = authenticate({
    passphraseCorrect: true,
    similarity,
    tolerance
  });

  const comparisons = expectedIntervals.map((expectedMs, index) => {
    const actualMs = actualIntervals[index];
    const expectedCompared = expectedForScore[index];
    const actualCompared = actualForScore[index];
    const score = calculateIntervalScore(expectedCompared, actualCompared);
    const fromChar = typeof passphrase === "string" ? passphrase[index] : "";
    const toChar = typeof passphrase === "string" ? passphrase[index + 1] : "";

    return {
      index,
      fromChar,
      toChar,
      expectedMs,
      actualMs,
      deltaMs: actualMs - expectedMs,
      expectedCompared,
      actualCompared,
      score,
      matchLevel: classifyIntervalMatch(score)
    };
  });

  return {
    ...decision,
    passphraseCorrect: true,
    similarity,
    tolerance,
    rhythmMode,
    comparisons
  };
}
