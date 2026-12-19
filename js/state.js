/**
 * Central application state container for CADENCE_LOCK (Lite).
 * Maintains a single authoritative source of truth across all modules.
 */

export const DEFAULT_TOLERANCE = 75;
export const MIN_TOLERANCE = 25;
export const MAX_TOLERANCE = 100;
export const MAX_HISTORY_ITEMS = 5;
export const REQUIRED_ENROLLMENT_ATTEMPTS = 3;

export function createInitialAttempt() {
  return {
    text: "",
    keystrokes: [],
    intervals: []
  };
}

export function createInitialEnrollment() {
  return {
    passphrase: "",
    attempts: [],
    currentAttempt: 0
  };
}

export const state = {
  mode: "enrollment", // "enrollment" | "verification"
  status: "idle", // idle | typing | attempt-complete | enrolling | enrolled | verifying | unlocked | denied | error

  profile: null,
  storageAvailable: true,
  storageError: null,

  enrollment: createInitialEnrollment(),
  currentAttempt: createInitialAttempt(),

  lastVerification: null, // Stores completed attempt for live tolerance re-evaluation
  feedback: {
    tone: "neutral",
    code: "ENROLLMENT REQUIRED",
    message: "Enter your chosen passphrase and press Enter or click Record Attempt to start step 1 of 3."
  },
  hygieneMessage: "",
  hygieneTone: "error",

  tolerance: DEFAULT_TOLERANCE,
  rhythmMode: "strict", // "strict" | "normalized"
  maskText: false,
  history: []
};

export function resetCurrentAttempt() {
  state.currentAttempt = createInitialAttempt();
}

export function resetEnrollmentSequence() {
  state.enrollment = createInitialEnrollment();
  resetCurrentAttempt();
}

export function setFeedback(code, message, tone = "neutral") {
  state.feedback = { code, message, tone };
}

export function setHygieneFeedback(message, tone = "error") {
  state.hygieneMessage = message;
  state.hygieneTone = tone;
}

export function setStatus(nextStatus) {
  state.status = nextStatus;
}

export function setTolerance(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return state.tolerance;
  }
  state.tolerance = Math.min(MAX_TOLERANCE, Math.max(MIN_TOLERANCE, Math.round(num)));
  return state.tolerance;
}

export function addHistoryEntry(entry) {
  state.history = [entry, ...state.history].slice(0, MAX_HISTORY_ITEMS);
  return state.history;
}

export function clearHistoryEntries() {
  state.history = [];
}
