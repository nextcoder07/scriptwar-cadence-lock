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

/**
 * Averages corresponding inter-key intervals across exactly 3 valid enrollment attempts.
 * Computes both raw millisecond averages and per-attempt normalized averages
 * so Normalized Rhythm Mode remains mathematically consistent across varying speeds.
 */
export function calculateAverageProfile(attempts) {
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

  const profiles = attempts.map((attempt) => attempt?.intervals);
  const length = basePassphrase.length - 1;

  if (
    length === 0 ||
    profiles.some((profile) => !isValidIntervalArray(profile) || profile.length !== length)
  ) {
    throw new Error("Inconsistent timing profiles");
  }

  return profiles[0].map((_, index) => {
    const sum = profiles.reduce((total, profile) => total + profile[index], 0);
    const mean = sum / 3;

    if (!isValidInterval(mean)) {
      throw new Error("Invalid averaged interval");
    }

    return mean;
  });
}

/**
 * Normalizes each of the 3 enrollment attempts independently, then averages
 * the normalized ratio profiles position by position.
 */
export function calculateNormalizedAverageProfile(attempts) {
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
  const normalizedProfiles = attempts.map((attempt) => {
    if (!isValidIntervalArray(attempt?.intervals) || attempt.intervals.length !== length) {
      throw new Error("Inconsistent timing profiles");
    }
    return normalizeIntervals(attempt.intervals);
  });

  return normalizedProfiles[0].map((_, index) => {
    const sum = normalizedProfiles.reduce((total, profile) => total + profile[index], 0);
    const mean = sum / 3;

    if (!isValidInterval(mean)) {
      throw new Error("Invalid averaged normalized interval");
    }

    return mean;
  });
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
