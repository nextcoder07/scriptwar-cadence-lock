/**
 * Controlled keystroke capture engine for CADENCE_LOCK (Lite).
 * Guarantees a strict 1:1 mapping between visible characters and
 * performance.now() timestamps.
 */

import { captureTimestamp, getIntervals } from "./timing.js";

const BLOCKED_INPUT_TYPES = new Set([
  "insertFromPaste",
  "insertFromPasteAsQuotation",
  "insertFromDrop",
  "insertFromYank",
  "insertReplacementText",
  "insertCompositionText",
  "insertFromComposition"
]);

/**
 * Rebuilds derived attempt fields (text and intervals) from the single
 * authoritative keystrokes array.
 */
export function syncAttemptFromKeystrokes(attempt) {
  attempt.text = attempt.keystrokes.map((entry) => entry.char).join("");

  if (attempt.keystrokes.length < 2) {
    attempt.intervals = [];
    return { valid: true };
  }

  try {
    attempt.intervals = getIntervals(attempt.keystrokes);
    return { valid: true };
  } catch {
    attempt.intervals = [];
    return { valid: false };
  }
}

/**
 * Pure helper: records a single printable character and timestamp.
 */
export function appendCharacterRecord(attempt, char, time = captureTimestamp()) {
  if (typeof char !== "string" || char.length !== 1) {
    return { ok: false, reason: "NON_PRINTABLE" };
  }

  const prev = attempt.keystrokes[attempt.keystrokes.length - 1];
  if (prev && time <= prev.time) {
    return { ok: false, reason: "NON_MONOTONIC_TIME" };
  }

  attempt.keystrokes.push({ char, time });
  const syncResult = syncAttemptFromKeystrokes(attempt);
  return { ok: syncResult.valid, reason: syncResult.valid ? null : "INVALID_TIMING" };
}

/**
 * Pure helper: removes the final character record via pop() and keeps
 * derived text and intervals strictly synchronized.
 */
export function removeLastCharacterRecord(attempt) {
  if (attempt.keystrokes.length === 0) {
    return false;
  }

  attempt.keystrokes.pop();
  syncAttemptFromKeystrokes(attempt);
  return true;
}

/**
 * Attaches controlled keyboard, paste, drop, composition, and consistency
 * listeners to the passphrase input element.
 */
export function attachInputController({
  inputElement,
  getAttempt,
  onAttemptChange,
  onSubmit,
  onResetAttempt,
  onHygieneAlert
}) {
  let isComposing = false;

  function moveCaretToEnd() {
    const end = inputElement.value.length;
    try {
      inputElement.setSelectionRange(end, end);
    } catch {
      // Certain input types may disallow setSelectionRange; ignore safely.
    }
  }

  function renderControlledValue(attempt) {
    if (inputElement.value !== attempt.text) {
      inputElement.value = attempt.text;
    }
    moveCaretToEnd();
  }

  function isFullSelection() {
    const len = inputElement.value.length;
    return (
      len > 0 &&
      inputElement.selectionStart === 0 &&
      inputElement.selectionEnd === len
    );
  }

  function hasPartialSelectionOrMidCaret() {
    const len = inputElement.value.length;
    const start = inputElement.selectionStart ?? len;
    const end = inputElement.selectionEnd ?? len;
    return start !== end || start !== len;
  }

  function handleKeydown(event) {
    const attempt = getAttempt();

    // Always allow Tab navigation out of the input
    if (event.key === "Tab") {
      return;
    }

    // 1. Block held-down key repeats completely
    if (event.repeat) {
      event.preventDefault();
      onHygieneAlert("KEY REPEAT IGNORED — release and press each key once.", "error");
      return;
    }

    // 2. Reject composition keystrokes that bypass exact flight-time capture
    if (isComposing || event.isComposing || event.key === "Process") {
      event.preventDefault();
      onHygieneAlert("COMPOSITION INPUT BLOCKED — type direct ASCII/Shift characters.", "error");
      return;
    }

    // 3. Submit attempt on Enter
    if (event.key === "Enter") {
      event.preventDefault();
      onSubmit();
      return;
    }

    // 4. Handle Backspace cleanly with pop()
    if (event.key === "Backspace") {
      event.preventDefault();

      if (isFullSelection()) {
        onResetAttempt();
        renderControlledValue(getAttempt());
        onHygieneAlert("INPUT CLEARED — timing records reset.", "info");
        return;
      }

      if (hasPartialSelectionOrMidCaret()) {
        moveCaretToEnd();
        onHygieneAlert("END-ONLY EDITING — mid-string deletion is blocked to preserve timing.", "error");
        return;
      }

      if (removeLastCharacterRecord(attempt)) {
        renderControlledValue(attempt);
        onAttemptChange(attempt);
      }
      return;
    }

    // 5. Block Delete / cursor-jump keys so edits remain strictly at the end
    if (
      event.key === "Delete" ||
      event.key === "ArrowLeft" ||
      event.key === "ArrowUp" ||
      event.key === "ArrowDown" ||
      event.key === "Home"
    ) {
      event.preventDefault();
      moveCaretToEnd();
      onHygieneAlert("MID-STRING EDITING BLOCKED — use Backspace to edit from the end.", "error");
      return;
    }

    // 6. Explicitly ignore modifier & non-character keys (Shift alone stays unrecorded!)
    if (
      event.key === "Shift" ||
      event.key === "Control" ||
      event.key === "Alt" ||
      event.key === "Meta" ||
      event.key === "CapsLock" ||
      event.key === "Escape" ||
      event.key === "ArrowRight" ||
      event.key === "End" ||
      event.key.startsWith("F") && event.key.length <= 3 && /^F\d{1,2}$/.test(event.key)
    ) {
      return;
    }

    // 7. Handle Ctrl/Alt/Meta shortcuts (block paste shortcut explicitly)
    if (event.ctrlKey || event.altKey || event.metaKey) {
      const lower = event.key.toLowerCase();
      if (lower === "v") {
        event.preventDefault();
        onHygieneAlert("PASTE BLOCKED — type the passphrase manually.", "error");
      }
      return;
    }

    // 8. Capture printable single characters (including Shift+letter uppercase!)
    if (event.key.length === 1) {
      event.preventDefault();

      if (hasPartialSelectionOrMidCaret()) {
        moveCaretToEnd();
        onHygieneAlert(
          "REPLACEMENT DISABLED — use Clear Input (or Backspace) to start over; character appended at end.",
          "error"
        );
      }

      const result = appendCharacterRecord(attempt, event.key, captureTimestamp());
      if (!result.ok) {
        onResetAttempt();
        renderControlledValue(getAttempt());
        onHygieneAlert("INVALID TIMING DATA — attempt reset. Please type again.", "error");
        return;
      }

      renderControlledValue(attempt);
      onAttemptChange(attempt);
    }
  }

  function handleBeforeInput(event) {
    if (BLOCKED_INPUT_TYPES.has(event.inputType)) {
      event.preventDefault();
      onHygieneAlert("PASTE / DROP BLOCKED — type the passphrase manually.", "error");
    }
  }

  function handlePaste(event) {
    event.preventDefault();
    onHygieneAlert("PASTE BLOCKED — clipboard insertion is disabled in both modes.", "error");
  }

  function handleDrop(event) {
    event.preventDefault();
    onHygieneAlert("DROP BLOCKED — drag-and-drop insertion is disabled.", "error");
  }

  function handleCompositionStart() {
    isComposing = true;
    onHygieneAlert("COMPOSITION INPUT BLOCKED — use direct keyboard input.", "error");
  }

  function handleCompositionEnd() {
    isComposing = false;
    const attempt = getAttempt();
    if (inputElement.value !== attempt.text) {
      onResetAttempt();
      renderControlledValue(getAttempt());
    }
  }

  // Consistency safeguard against browser autofill or unexpected native mutations
  function handleNativeInput() {
    const attempt = getAttempt();
    if (inputElement.value !== attempt.text) {
      onResetAttempt();
      renderControlledValue(getAttempt());
      onHygieneAlert("UNSUPPORTED EDIT DETECTED — attempt cleared to protect timing accuracy.", "error");
    }
  }

  function handleCaretGuard() {
    // Allow full Ctrl+A selection to stay intact briefly for quick clearing
    if (!isFullSelection() && inputElement.value.length > 0) {
      moveCaretToEnd();
    }
  }

  inputElement.addEventListener("keydown", handleKeydown);
  inputElement.addEventListener("beforeinput", handleBeforeInput);
  inputElement.addEventListener("paste", handlePaste);
  inputElement.addEventListener("drop", handleDrop);
  inputElement.addEventListener("compositionstart", handleCompositionStart);
  inputElement.addEventListener("compositionend", handleCompositionEnd);
  inputElement.addEventListener("input", handleNativeInput);
  inputElement.addEventListener("mouseup", handleCaretGuard);
  inputElement.addEventListener("focus", handleCaretGuard);

  return function detachInputController() {
    inputElement.removeEventListener("keydown", handleKeydown);
    inputElement.removeEventListener("beforeinput", handleBeforeInput);
    inputElement.removeEventListener("paste", handlePaste);
    inputElement.removeEventListener("drop", handleDrop);
    inputElement.removeEventListener("compositionstart", handleCompositionStart);
    inputElement.removeEventListener("compositionend", handleCompositionEnd);
    inputElement.removeEventListener("input", handleNativeInput);
    inputElement.removeEventListener("mouseup", handleCaretGuard);
    inputElement.removeEventListener("focus", handleCaretGuard);
  };
}
