/**
 * Enrollment workflow engine for CADENCE_LOCK (Lite).
 * Enforces 3 consecutive identical passphrase repetitions before profile creation.
 */

import { REQUIRED_ENROLLMENT_ATTEMPTS } from "./state.js";
import {
  calculateAverageProfile,
  calculateNormalizedAverageProfile,
  getIntervals,
  validateKeystrokes
} from "./timing.js";

export function validatePassphrase(text) {
  if (typeof text !== "string" || text.length === 0) {
    return {
      ok: false,
      code: "EMPTY_PASSPHRASE",
      message: "Passphrase cannot be empty. Type your passphrase before submitting."
    };
  }

  if (text.length < 2) {
    return {
      ok: false,
      code: "PASSPHRASE_TOO_SHORT",
      message: "Passphrase must be at least 2 characters so an inter-key interval can be measured."
    };
  }

  return { ok: true };
}

/**
 * Validates and records one enrollment attempt into a next enrollment snapshot.
 * Does not mutate the passed-in enrollment object directly.
 */
export function processEnrollmentAttempt(enrollment, attempt, rhythmMode = "strict") {
  const { text, keystrokes } = attempt;
  const passphraseCheck = validatePassphrase(text);

  if (!passphraseCheck.ok) {
    return {
      status: "invalid",
      code: passphraseCheck.code,
      message: passphraseCheck.message
    };
  }

  const reconstructed = Array.isArray(keystrokes)
    ? keystrokes.map((entry) => entry.char).join("")
    : "";

  if (reconstructed !== text || !validateKeystrokes(keystrokes)) {
    return {
      status: "invalid",
      code: "INVALID_TIMING_DATA",
      message: "Captured keystrokes do not match the text or contain invalid timestamps. Please retype the attempt."
    };
  }

  let intervals;
  try {
    intervals = getIntervals(keystrokes);
  } catch {
    return {
      status: "invalid",
      code: "INVALID_TIMING_DATA",
      message: "Could not calculate valid positive inter-key intervals. Please retype the attempt."
    };
  }

  if (intervals.length !== text.length - 1) {
    return {
      status: "invalid",
      code: "INVALID_TIMING_DATA",
      message: "Interval count mismatch detected. Please retype the attempt."
    };
  }

  // Exact case-sensitive passphrase consistency check across repetitions
  if (enrollment.attempts.length > 0 && text !== enrollment.passphrase) {
    return {
      status: "mismatch",
      code: "PASSPHRASE_MISMATCH",
      message: "Entered passphrase did not match step 1 (case-sensitive). Enrollment sequence has been reset — please start again from 1/3."
    };
  }

  const nextAttempts = [
    ...enrollment.attempts,
    {
      passphrase: text,
      intervals
    }
  ];

  const nextEnrollment = {
    passphrase: text,
    attempts: nextAttempts,
    currentAttempt: nextAttempts.length
  };

  if (nextAttempts.length < REQUIRED_ENROLLMENT_ATTEMPTS) {
    return {
      status: "progress",
      enrollment: nextEnrollment,
      completedCount: nextAttempts.length
    };
  }

  // Compute both raw ms average profile and per-attempt normalized average profile
  const averagedIntervals = calculateAverageProfile(nextAttempts);
  const averagedNormalizedIntervals = calculateNormalizedAverageProfile(nextAttempts);

  const profile = {
    version: 1,
    passphrase: text,
    profile: {
      intervals: averagedIntervals,
      normalizedIntervals: averagedNormalizedIntervals
    },
    metadata: {
      enrollmentAttempts: REQUIRED_ENROLLMENT_ATTEMPTS,
      rhythmMode: rhythmMode === "normalized" ? "normalized" : "strict",
      enrolledAt: new Date().toISOString()
    }
  };

  return {
    status: "complete",
    enrollment: nextEnrollment,
    profile
  };
}
