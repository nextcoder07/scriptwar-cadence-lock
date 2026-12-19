/**
 * High-resolution timing engine for CADENCE_LOCK (Lite).
 * Uses performance.now() exclusively to avoid Date.now() clock drift.
 */

export function captureTimestamp() {
  return performance.now();
}

export function isValidInterval(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function isValidIntervalArray(intervals) {
  return (
    Array.isArray(intervals) &&
    intervals.length > 0 &&
    intervals.every(isValidInterval)
  );
}

/**
 * Validates that keystrokes form a strictly increasing sequence of
 * single-character timing records.
 */
export function validateKeystrokes(keystrokes) {
  if (!Array.isArray(keystrokes) || keystrokes.length < 2) {
    return false;
  }

  for (let i = 0; i < keystrokes.length; i++) {
    const entry = keystrokes[i];
    if (
      !entry ||
      typeof entry.char !== "string" ||
      entry.char.length !== 1 ||
      typeof entry.time !== "number" ||
      !Number.isFinite(entry.time)
    ) {
      return false;
    }

    if (i > 0 && entry.time <= keystrokes[i - 1].time) {
      return false;
    }
  }

  return true;
}

/**
 * Calculates inter-keystroke flight intervals from consecutive timestamps.
 * For n keystrokes, returns n - 1 strictly positive finite millisecond deltas.
 */
export function getIntervals(keystrokes) {
  if (!Array.isArray(keystrokes)) {
    throw new Error("Keystrokes must be an array");
  }

  const intervals = [];

  for (let i = 1; i < keystrokes.length; i++) {
    const prev = keystrokes[i - 1];
    const curr = keystrokes[i];

    if (
      !prev ||
      !curr ||
      typeof prev.time !== "number" ||
      typeof curr.time !== "number" ||
      !Number.isFinite(prev.time) ||
      !Number.isFinite(curr.time)
    ) {
      throw new Error("Invalid keystroke timing data");
    }

    const delta = curr.time - prev.time;

    if (!Number.isFinite(delta) || delta <= 0) {
      throw new Error("Invalid keystroke timing data");
    }

    intervals.push(delta);
  }

  return intervals;
}

function averageAttemptProfiles(attempts, { normalize = false } = {}) {
  if (!Array.isArray(attempts) || attempts.length !== 3) {
    throw new Error("Exactly three attempts are required");
  }

  const basePassphrase = attempts[0]?.passphrase;
  if (typeof basePassphrase !== "string" || basePassphrase.length < 2) {
    throw new Error("Invalid enrollment passphrase");
  }

  if (attempts.some((attempt) => attempt?.passphrase !== basePassphrase)) {
    throw new Error("Enrollment passphrases do not match");
  }

  const length = basePassphrase.length - 1;
  const profiles = attempts.map((attempt) => {
    if (!isValidIntervalArray(attempt?.intervals) || attempt.intervals.length !== length) {
      throw new Error("Inconsistent timing profiles");
    }
    return normalize ? normalizeIntervals(attempt.intervals) : attempt.intervals;
  });

  return profiles[0].map((_, index) => {
    const mean = profiles.reduce((total, profile) => total + profile[index], 0) / 3;
    if (!isValidInterval(mean)) {
      throw new Error(normalize ? "Invalid averaged normalized interval" : "Invalid averaged interval");
    }
    return mean;
  });
}

/**
 * Averages raw millisecond inter-key intervals across 3 valid enrollment attempts.
 */
export function calculateAverageProfile(attempts) {
  return averageAttemptProfiles(attempts, { normalize: false });
}

/**
 * Normalizes each of the 3 enrollment attempts independently, then averages
 * the normalized ratio profiles position by position.
 */
export function calculateNormalizedAverageProfile(attempts) {
  return averageAttemptProfiles(attempts, { normalize: true });
}

/**
 * Normalizes an interval array by dividing each interval by the array's mean.
 * Example: [100, 200, 300] -> [0.5, 1.0, 1.5]
 */
export function normalizeIntervals(intervals) {
  if (!isValidIntervalArray(intervals)) {
    throw new Error("Invalid intervals for normalization");
  }

  const sum = intervals.reduce((acc, value) => acc + value, 0);
  const mean = sum / intervals.length;

  if (!isValidInterval(mean)) {
    throw new Error("Invalid mean interval during normalization");
  }

  return intervals.map((value) => value / mean);
}

/**
 * Computes average milliseconds for quick display telemetry.
 */
export function getMeanInterval(intervals) {
  if (!isValidIntervalArray(intervals)) {
    return 0;
  }
  return intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
}
