/**
 * Safe localStorage persistence layer for CADENCE_LOCK (Lite).
 * Validates schema and version on load and surfaces availability errors clearly.
 */

import { MAX_HISTORY_ITEMS } from "./state.js";
import { isValidIntervalArray } from "./timing.js";

export const PROFILE_STORAGE_KEY = "cadence-lock-profile-v1";
export const HISTORY_STORAGE_KEY = "cadence-lock-history-v1";
const PROBE_KEY = "__cadence_lock_storage_probe__";

export function isStorageAvailable() {
  try {
    localStorage.setItem(PROBE_KEY, "1");
    localStorage.removeItem(PROBE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function validateProfileSchema(candidate) {
  if (!candidate || typeof candidate !== "object") {
    return false;
  }

  if (candidate.version !== 1) {
    return false;
  }

  if (typeof candidate.passphrase !== "string" || candidate.passphrase.length < 2) {
    return false;
  }

  const intervals = candidate.profile?.intervals;
  if (!isValidIntervalArray(intervals)) {
    return false;
  }

  if (intervals.length !== candidate.passphrase.length - 1) {
    return false;
  }

  // Optional normalized profile created by averaging independently normalized attempts
  if (candidate.profile.normalizedIntervals !== undefined) {
    const normIntervals = candidate.profile.normalizedIntervals;
    if (!isValidIntervalArray(normIntervals) || normIntervals.length !== intervals.length) {
      return false;
    }
  }

  if (
    !candidate.metadata ||
    typeof candidate.metadata !== "object" ||
    candidate.metadata.enrollmentAttempts !== 3 ||
    typeof candidate.metadata.enrolledAt !== "string"
  ) {
    return false;
  }

  const mode = candidate.metadata.rhythmMode;
  if (mode !== "strict" && mode !== "normalized") {
    return false;
  }

  return true;
}

export function saveProfile(profile) {
  if (!validateProfileSchema(profile)) {
    return {
      ok: false,
      error: "Cannot save profile: invalid profile schema."
    };
  }

  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to write profile to localStorage."
    };
  }
}

export function loadProfile() {
  let raw;
  try {
    raw = localStorage.getItem(PROFILE_STORAGE_KEY);
  } catch (error) {
    return {
      ok: false,
      profile: null,
      corrupted: false,
      error: error instanceof Error ? error.message : "Unable to read localStorage."
    };
  }

  if (!raw) {
    return {
      ok: true,
      profile: null,
      corrupted: false,
      error: null
    };
  }

  try {
    const parsed = JSON.parse(raw);
    if (!validateProfileSchema(parsed)) {
      return {
        ok: true,
        profile: null,
        corrupted: true,
        error: "Stored profile failed schema validation and was ignored."
      };
    }

    return {
      ok: true,
      profile: parsed,
      corrupted: false,
      error: null
    };
  } catch {
    return {
      ok: true,
      profile: null,
      corrupted: true,
      error: "Stored profile contained malformed JSON and was ignored."
    };
  }
}

export function clearProfile() {
  try {
    localStorage.removeItem(PROFILE_STORAGE_KEY);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to delete saved profile."
    };
  }
}

function isValidHistoryEntry(entry) {
  return (
    entry &&
    typeof entry === "object" &&
    typeof entry.timestamp === "string" &&
    (entry.similarity === null || (typeof entry.similarity === "number" && Number.isFinite(entry.similarity))) &&
    typeof entry.tolerance === "number" &&
    Number.isFinite(entry.tolerance) &&
    typeof entry.unlocked === "boolean" &&
    typeof entry.reason === "string" &&
    (entry.rhythmMode === "strict" || entry.rhythmMode === "normalized")
  );
}

export function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidHistoryEntry).slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

export function saveHistory(history) {
  try {
    const sanitized = Array.isArray(history)
      ? history.filter(isValidHistoryEntry).slice(0, MAX_HISTORY_ITEMS)
      : [];
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(sanitized));
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to save attempt history."
    };
  }
}

export function clearHistory() {
  try {
    localStorage.removeItem(HISTORY_STORAGE_KEY);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to clear attempt history."
    };
  }
}
