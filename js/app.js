/**
 * Main application bootstrap & event coordinator for CADENCE_LOCK (Lite).
 * Connects central state, controlled input engine, enrollment, storage,
 * deterministic scoring, and safe DOM rendering.
 */

import {
  state,
  addHistoryEntry,
  clearHistoryEntries,
  resetCurrentAttempt,
  resetEnrollmentSequence,
  setFeedback,
  setHygieneFeedback,
  setStatus,
  setTolerance
} from "./state.js";
import { attachInputController } from "./input.js";
import { processEnrollmentAttempt, validatePassphrase } from "./enrollment.js";
import { evaluateAttempt } from "./scoring.js";
import { getIntervals, validateKeystrokes } from "./timing.js";
import {
  clearHistory as clearStoredHistory,
  clearProfile as clearStoredProfile,
  isStorageAvailable,
  loadHistory,
  loadProfile,
  saveHistory,
  saveProfile
} from "./storage.js";
import {
  createDomRefs,
  flashInputBlocked,
  renderAll,
  renderCadenceVisualization,
  renderEnrollmentProgress,
  renderFeedbackBanner,
  renderHeader,
  renderHistory,
  renderHygieneFeedback,
  renderInputTelemetry,
  renderResultCard,
  renderSettings,
  renderTabsAndMode
} from "./ui.js";

const dom = createDomRefs();
let pendingConfirmAction = null;
let lastFocusedElement = null;
let hygieneTimerId = null;

function clearHygieneSoon() {
  if (hygieneTimerId) {
    window.clearTimeout(hygieneTimerId);
  }
  hygieneTimerId = window.setTimeout(() => {
    setHygieneFeedback("", "error");
    renderHygieneFeedback(dom, state);
  }, 3200);
}

function handleHygieneAlert(message, tone = "error") {
  setHygieneFeedback(message, tone);
  renderHygieneFeedback(dom, state);
  if (tone === "error") {
    flashInputBlocked(dom);
  }
  clearHygieneSoon();
}

function openConfirmModal({ title, description, acceptLabel, onConfirm }) {
  lastFocusedElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  dom.confirmTitle.textContent = title;
  dom.confirmDescription.textContent = description;
  dom.confirmAccept.textContent = acceptLabel;
  pendingConfirmAction = onConfirm;
  dom.appContent.inert = true;
  dom.confirmModal.hidden = false;
  dom.confirmCancel.focus();
}

function closeConfirmModal({ restoreFocus = true } = {}) {
  const elementToRestore = lastFocusedElement;
  dom.confirmModal.hidden = true;
  dom.appContent.inert = false;
  pendingConfirmAction = null;
  lastFocusedElement = null;

  if (restoreFocus && elementToRestore && document.contains(elementToRestore)) {
    elementToRestore.focus();
  }
}

function getModalFocusableElements() {
  return [dom.confirmAccept, dom.confirmCancel].filter((el) => el && !el.disabled);
}

function trapModalTabKey(event) {
  if (dom.confirmModal.hidden || event.key !== "Tab") {
    return;
  }

  const focusable = getModalFocusableElements();
  if (focusable.length === 0) {
    event.preventDefault();
    return;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;

  if (event.shiftKey) {
    if (active === first || !dom.confirmModal.contains(active)) {
      event.preventDefault();
      last.focus();
    }
  } else if (active === last || !dom.confirmModal.contains(active)) {
    event.preventDefault();
    first.focus();
  }
}

function switchMode(nextMode, focusInput = false) {
  if (nextMode !== "enrollment" && nextMode !== "verification") {
    return;
  }

  state.mode = nextMode;
  resetCurrentAttempt();
  setHygieneFeedback("", "error");

  if (nextMode === "enrollment") {
    const step = state.enrollment.currentAttempt + 1;
    setStatus(state.enrollment.currentAttempt > 0 ? "enrolling" : "idle");
    setFeedback(
      state.enrollment.currentAttempt > 0 ? "ENROLLMENT IN PROGRESS" : "ENROLLMENT REQUIRED",
      `Type your passphrase and submit to record repetition ${step} of 3.`,
      state.enrollment.currentAttempt > 0 ? "info" : "neutral"
    );
  } else if (state.profile) {
    setStatus("idle");
    setFeedback(
      "VERIFICATION READY",
      "Type your enrolled passphrase once using your natural rhythm, then press Enter or click Verify Rhythm.",
      "info"
    );
  } else {
    setStatus("error");
    setFeedback(
      "PROFILE UNAVAILABLE",
      "No enrolled profile exists yet. Switch to Enrollment to record 3 repetitions first.",
      "warning"
    );
  }

  renderAll(dom, state);
  if (focusInput) {
    dom.input.focus();
  }
}

function handleAttemptChange() {
  if (state.currentAttempt.keystrokes.length > 0) {
    if (state.status !== "typing") {
      setStatus("typing");
      renderHeader(dom, state);
    }
  } else if (state.status === "typing") {
    setStatus(state.mode === "enrollment" && state.enrollment.currentAttempt > 0 ? "enrolling" : "idle");
    renderHeader(dom, state);
  }

  renderInputTelemetry(dom, state);
  renderCadenceVisualization(dom, state);
}

function handleClearInput() {
  resetCurrentAttempt();
  dom.input.value = "";
  setHygieneFeedback("INPUT CLEARED — current text and timestamps reset.", "info");
  clearHygieneSoon();

  if (state.mode === "enrollment") {
    setStatus(state.enrollment.currentAttempt > 0 ? "enrolling" : "idle");
  } else {
    setStatus("idle");
  }

  renderHeader(dom, state);
  renderInputTelemetry(dom, state);
  renderHygieneFeedback(dom, state);
  renderCadenceVisualization(dom, state);
  dom.input.focus();
}

function handleResetSequence() {
  resetEnrollmentSequence();
  dom.input.value = "";
  setStatus("idle");
  setFeedback(
    "ENROLLMENT RESET",
    "Enrollment sequence cleared. Start fresh from repetition 1 of 3. (Any previously saved profile remains untouched.)",
    "warning"
  );
  renderAll(dom, state);
  dom.input.focus();
}

function handleEnrollmentSubmit() {
  const result = processEnrollmentAttempt(
    state.enrollment,
    state.currentAttempt,
    state.rhythmMode
  );

  if (result.status === "invalid") {
    setStatus("error");
    setFeedback(result.code, result.message, "error");
    renderHeader(dom, state);
    renderFeedbackBanner(dom, state);
    dom.input.focus();
    return;
  }

  if (result.status === "mismatch") {
    resetEnrollmentSequence();
    dom.input.value = "";
    setStatus("error");
    setFeedback(result.code, result.message, "error");
    renderAll(dom, state);
    dom.input.focus();
    return;
  }

  if (result.status === "progress") {
    state.enrollment = result.enrollment;
    resetCurrentAttempt();
    dom.input.value = "";
    setStatus("enrolling");
    setFeedback(
      "ATTEMPT COMPLETED",
      `Step ${result.completedCount} of 3 captured! Type the exact same passphrase again for step ${result.completedCount + 1}.`,
      "info"
    );
    renderAll(dom, state);
    dom.input.focus();
    return;
  }

  if (result.status === "complete") {
    state.enrollment = result.enrollment;
    state.profile = result.profile;
    state.lastVerification = null;

    const saveResult = saveProfile(result.profile);
    if (!saveResult.ok) {
      state.storageAvailable = isStorageAvailable();
      state.storageError = saveResult.error;
    } else {
      state.storageAvailable = true;
      state.storageError = null;
    }

    resetCurrentAttempt();
    dom.input.value = "";
    state.mode = "verification";
    setStatus("enrolled");

    const persistenceNote = saveResult.ok
      ? "Profile saved to localStorage and ready for verification."
      : "Profile is active for this session, but could not be saved to localStorage.";

    setFeedback(
      "ENROLLMENT SUCCESSFUL",
      `3/3 repetitions averaged (${result.profile.profile.intervals.length} intervals). ${persistenceNote}`,
      saveResult.ok ? "success" : "warning"
    );

    renderAll(dom, state);
    dom.input.focus();
  }
}

function handleVerificationSubmit() {
  if (!state.profile) {
    setStatus("error");
    setFeedback(
      "PROFILE UNAVAILABLE",
      "No enrolled profile found. Switch to Enrollment to record 3 repetitions first.",
      "error"
    );
    renderHeader(dom, state);
    renderFeedbackBanner(dom, state);
    return;
  }

  const { text, keystrokes } = state.currentAttempt;
  const passphraseCheck = validatePassphrase(text);
  if (!passphraseCheck.ok) {
    setStatus("denied");
    setFeedback(passphraseCheck.code, passphraseCheck.message, "error");
    renderHeader(dom, state);
    renderFeedbackBanner(dom, state);
    dom.input.focus();
    return;
  }

  const reconstructed = keystrokes.map((entry) => entry.char).join("");
  if (reconstructed !== text || !validateKeystrokes(keystrokes)) {
    resetCurrentAttempt();
    dom.input.value = "";
    setStatus("error");
    setFeedback(
      "INVALID TIMING DATA",
      "Captured keystrokes did not align cleanly with the input text. Please retype the attempt.",
      "error"
    );
    renderAll(dom, state);
    dom.input.focus();
    return;
  }

  setStatus("verifying");

  let actualIntervals;
  try {
    actualIntervals = getIntervals(keystrokes);
  } catch {
    resetCurrentAttempt();
    dom.input.value = "";
    setStatus("error");
    setFeedback(
      "INVALID TIMING DATA",
      "Unable to compute positive inter-key intervals. Please type your passphrase again.",
      "error"
    );
    renderAll(dom, state);
    dom.input.focus();
    return;
  }

  const passphraseCorrect = text === state.profile.passphrase;
  const expectedIntervals = state.profile.profile.intervals;
  const expectedNormalizedIntervals = state.profile.profile.normalizedIntervals || null;

  const evaluation = evaluateAttempt({
    passphrase: state.profile.passphrase,
    expectedIntervals,
    expectedNormalizedIntervals,
    actualIntervals,
    passphraseCorrect,
    tolerance: state.tolerance,
    rhythmMode: state.rhythmMode
  });

  state.lastVerification = {
    passphraseCorrect,
    actualIntervals,
    evaluation
  };

  addHistoryEntry({
    timestamp: new Date().toISOString(),
    similarity: evaluation.similarity,
    tolerance: state.tolerance,
    unlocked: evaluation.unlocked,
    reason: evaluation.reason,
    rhythmMode: state.rhythmMode
  });
  const historySaveResult = saveHistory(state.history);
  if (!historySaveResult.ok) {
    state.storageError = `Attempt history could not be saved: ${historySaveResult.error}`;
  } else if (state.storageAvailable && state.storageError?.startsWith("Attempt history")) {
    state.storageError = null;
  }

  resetCurrentAttempt();
  dom.input.value = "";

  applyVerificationOutcome(evaluation);
  renderAll(dom, state);
  dom.input.focus();
}

function applyVerificationOutcome(evaluation) {
  if (evaluation.unlocked) {
    setStatus("unlocked");
    setFeedback(
      "ACCESS GRANTED",
      `Passphrase matched and rhythm similarity (${evaluation.similarity.toFixed(1)}%) met the ${state.tolerance}% threshold.`,
      "success"
    );
    return;
  }

  setStatus("denied");

  if (evaluation.reason === "INCORRECT_PASSPHRASE") {
    setFeedback(
      "INVALID PASSPHRASE",
      "Access denied — the entered passphrase did not match the enrolled profile (case-sensitive). Rhythm similarity cannot bypass a wrong passphrase.",
      "error"
    );
    return;
  }

  if (evaluation.reason === "RHYTHM_MISMATCH") {
    setFeedback(
      "ACCESS DENIED",
      `Passphrase matched, but rhythm similarity (${evaluation.similarity.toFixed(1)}%) was below the required ${state.tolerance}% threshold.`,
      "error"
    );
    return;
  }

  setFeedback(
    "INVALID TIMING DATA",
    "Access denied — timing intervals could not be validated against the enrolled profile.",
    "error"
  );
}

function handleFormSubmit(event) {
  if (event) {
    event.preventDefault();
  }

  if (state.mode === "enrollment") {
    handleEnrollmentSubmit();
  } else {
    handleVerificationSubmit();
  }
}

/**
 * Re-evaluates the last completed verification attempt when tolerance or
 * rhythm mode changes, without altering the enrolled profile or logging a
 * duplicate history entry.
 */
function reevaluateLastVerification() {
  if (!state.lastVerification || !state.profile) {
    return;
  }

  const evaluation = evaluateAttempt({
    passphrase: state.profile.passphrase,
    expectedIntervals: state.profile.profile.intervals,
    expectedNormalizedIntervals: state.profile.profile.normalizedIntervals || null,
    actualIntervals: state.lastVerification.actualIntervals,
    passphraseCorrect: state.lastVerification.passphraseCorrect,
    tolerance: state.tolerance,
    rhythmMode: state.rhythmMode
  });

  state.lastVerification.evaluation = evaluation;

  if (state.mode === "verification") {
    applyVerificationOutcome(evaluation);
  }
}

function handleTabDelegationClick(event) {
  const tab = event.target.closest('[role="tab"]');
  if (!tab) return;
  const targetMode = tab.dataset.mode;
  if (targetMode && targetMode !== state.mode) {
    switchMode(targetMode, true);
  }
}

function handleTabKeydown(event) {
  const tabs = [dom.tabEnrollment, dom.tabVerification];
  const currentIdx = tabs.indexOf(event.target);
  if (currentIdx === -1) return;

  let nextIdx = null;
  if (event.key === "ArrowRight") {
    nextIdx = (currentIdx + 1) % tabs.length;
  } else if (event.key === "ArrowLeft") {
    nextIdx = (currentIdx - 1 + tabs.length) % tabs.length;
  } else if (event.key === "Home") {
    nextIdx = 0;
  } else if (event.key === "End") {
    nextIdx = tabs.length - 1;
  }

  if (nextIdx !== null) {
    event.preventDefault();
    const nextTab = tabs[nextIdx];
    switchMode(nextTab.dataset.mode, false);
    nextTab.focus();
  }
}

function bindEvents() {
  attachInputController({
    inputElement: dom.input,
    getAttempt: () => state.currentAttempt,
    onAttemptChange: handleAttemptChange,
    onSubmit: () => handleFormSubmit(),
    onResetAttempt: () => {
      resetCurrentAttempt();
      handleAttemptChange();
    },
    onHygieneAlert: handleHygieneAlert
  });

  dom.form.addEventListener("submit", handleFormSubmit);
  dom.btnClearInput.addEventListener("click", handleClearInput);
  dom.btnResetAttempt.addEventListener("click", handleResetSequence);

  dom.toggleMask.addEventListener("change", () => {
    state.maskText = dom.toggleMask.checked;
    renderTabsAndMode(dom, state);
    renderCadenceVisualization(dom, state);
    dom.input.focus();
  });

  // Event delegation + full keyboard navigation for accessible tabs
  dom.tabList.addEventListener("click", handleTabDelegationClick);
  dom.tabList.addEventListener("keydown", handleTabKeydown);

  dom.toleranceSlider.addEventListener("input", () => {
    setTolerance(dom.toleranceSlider.value);
    reevaluateLastVerification();
    renderSettings(dom, state);
    renderHeader(dom, state);
    renderResultCard(dom, state);
    renderFeedbackBanner(dom, state);
    renderCadenceVisualization(dom, state);
  });

  dom.rhythmRadios.forEach((radio) => {
    radio.addEventListener("change", () => {
      if (!radio.checked) return;
      state.rhythmMode = radio.value === "normalized" ? "normalized" : "strict";
      reevaluateLastVerification();
      renderSettings(dom, state);
      renderHeader(dom, state);
      renderResultCard(dom, state);
      renderFeedbackBanner(dom, state);
      renderCadenceVisualization(dom, state);
    });
  });

  dom.btnReenroll.addEventListener("click", () => {
    openConfirmModal({
      title: "Start New Enrollment?",
      description:
        "This will begin a fresh 3-step enrollment sequence. Your current saved profile stays intact until you complete all 3 new repetitions.",
      acceptLabel: "BEGIN RE-ENROLL",
      onConfirm: () => {
        resetEnrollmentSequence();
        dom.input.value = "";
        switchMode("enrollment", true);
        setFeedback(
          "RE-ENROLLMENT STARTED",
          "Record 3 consecutive repetitions of your new passphrase to replace the saved profile.",
          "info"
        );
        renderEnrollmentProgress(dom, state);
        renderFeedbackBanner(dom, state);
      }
    });
  });

  dom.btnClearProfile.addEventListener("click", () => {
    openConfirmModal({
      title: "Delete Saved Profile?",
      description:
        "This permanently removes your enrolled rhythm profile from localStorage and returns the app to initial enrollment mode.",
      acceptLabel: "DELETE PROFILE",
      onConfirm: () => {
        const res = clearStoredProfile();
        if (!res.ok) {
          // Fix G: reconcile in-memory state with actual persistence result
          state.storageError = `Failed to delete saved profile from localStorage: ${res.error}`;
          setStatus("error");
          setFeedback(
            "STORAGE ERROR",
            "Could not delete the saved profile from localStorage. Your profile remains active until storage access succeeds.",
            "error"
          );
          renderHeader(dom, state);
          renderFeedbackBanner(dom, state);
          dom.btnClearProfile.focus();
          return;
        }

        state.storageError = null;
        state.profile = null;
        state.lastVerification = null;
        resetEnrollmentSequence();
        dom.input.value = "";
        state.mode = "enrollment";
        setStatus("idle");
        setFeedback(
          "PROFILE DELETED",
          "Saved profile removed. Enroll a new passphrase across 3 repetitions to begin.",
          "warning"
        );
        renderAll(dom, state);
        dom.input.focus();
      }
    });
  });

  dom.btnClearHistory.addEventListener("click", () => {
    const res = clearStoredHistory();
    if (!res.ok) {
      state.storageError = `Attempt history could not be cleared from storage: ${res.error}`;
      renderHeader(dom, state);
      return;
    }
    clearHistoryEntries();
    if (state.storageAvailable && state.storageError?.startsWith("Attempt history")) {
      state.storageError = null;
    }
    renderHeader(dom, state);
    renderHistory(dom, state);
  });

  dom.confirmAccept.addEventListener("click", () => {
    const action = pendingConfirmAction;
    closeConfirmModal({ restoreFocus: false });
    if (typeof action === "function") {
      action();
    }
  });

  dom.confirmCancel.addEventListener("click", () => closeConfirmModal({ restoreFocus: true }));

  dom.confirmModal.addEventListener("click", (event) => {
    if (event.target === dom.confirmModal) {
      closeConfirmModal({ restoreFocus: true });
    }
  });

  document.addEventListener("keydown", (event) => {
    if (dom.confirmModal.hidden) return;
    if (event.key === "Escape") {
      closeConfirmModal({ restoreFocus: true });
      return;
    }
    trapModalTabKey(event);
  });
}

function init() {
  state.storageAvailable = isStorageAvailable();

  if (!state.storageAvailable) {
    state.storageError =
      "localStorage is blocked or unavailable in this browser context. Enrolled profiles will last only for this session.";
  } else {
    const loaded = loadProfile();
    if (!loaded.ok) {
      state.storageError = loaded.error;
    } else if (loaded.corrupted) {
      state.storageError = loaded.error;
      clearStoredProfile();
    } else if (loaded.profile) {
      state.profile = loaded.profile;
      state.rhythmMode = loaded.profile.metadata.rhythmMode || "strict";
    }

    state.history = loadHistory();
  }

  if (state.profile) {
    state.mode = "verification";
    setStatus("idle");
    setFeedback(
      "VERIFICATION READY",
      "Saved profile loaded from localStorage. Type your passphrase to verify your typing rhythm.",
      "info"
    );
  } else {
    state.mode = "enrollment";
    setStatus("idle");
    setFeedback(
      "ENROLLMENT REQUIRED",
      "Enter your chosen passphrase and press Enter or click Record Attempt to start step 1 of 3.",
      "neutral"
    );
  }

  bindEvents();
  renderAll(dom, state);
}

init();
