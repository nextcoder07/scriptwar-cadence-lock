/**
 * Safe DOM rendering module for CADENCE_LOCK (Lite).
 * Uses textContent and createElement exclusively — never injects user HTML.
 */

import { MAX_TOLERANCE, MIN_TOLERANCE, REQUIRED_ENROLLMENT_ATTEMPTS } from "./state.js";
import { classifyIntervalMatch, calculateIntervalScore } from "./scoring.js";
import { getMeanInterval, normalizeIntervals } from "./timing.js";

const STATUS_LABELS = {
  idle: "SYSTEM READY",
  typing: "TYPING IN PROGRESS",
  "attempt-complete": "ATTEMPT COMPLETED",
  enrolling: "ENROLLMENT IN PROGRESS",
  enrolled: "ENROLLMENT SUCCESSFUL",
  verifying: "PROCESSING",
  unlocked: "ACCESS GRANTED",
  denied: "ACCESS DENIED",
  error: "ERROR"
};

const REASON_LABELS = {
  ACCESS_GRANTED: "Passphrase & rhythm verified",
  RHYTHM_MISMATCH: "Correct passphrase, rhythm below threshold",
  INCORRECT_PASSPHRASE: "Incorrect passphrase (case-sensitive)",
  INVALID_TIMING_DATA: "Invalid or incomplete timing data"
};

const MATCH_LABELS = {
  match: "MATCH",
  drift: "DRIFT",
  mismatch: "MISMATCH",
  captured: "CAPTURED",
  pending: "PENDING"
};

const BAR_COLORS = {
  match: "var(--match-color)",
  drift: "var(--drift-color)",
  mismatch: "var(--mismatch-color)",
  captured: "var(--blue)"
};

function formatChar(char) {
  if (char === " ") return "SPC";
  return char;
}

function formatMs(ms) {
  return `${Math.round(ms)} ms`;
}

function formatDelta(deltaMs) {
  const rounded = Math.round(deltaMs);
  if (rounded === 0) return "±0 ms";
  return `${rounded > 0 ? "+" : ""}${rounded} ms`;
}

function formatPercent(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return `${value.toFixed(1)}%`;
}

function formatHistoryTime(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Unknown time";
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
}

function createEl(tag, className, textContent) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (textContent !== undefined) el.textContent = textContent;
  return el;
}

export function createDomRefs() {
  return {
    appContent: document.getElementById("app-content"),
    systemStatusPill: document.getElementById("system-status-pill"),
    systemStatusText: document.getElementById("system-status-text"),
    profileStatusPill: document.getElementById("profile-status-pill"),
    profileStatusText: document.getElementById("profile-status-text"),
    btnReenroll: document.getElementById("btn-reenroll"),
    btnClearProfile: document.getElementById("btn-clear-profile"),
    storageWarning: document.getElementById("storage-warning"),
    storageWarningText: document.getElementById("storage-warning-text"),

    tabList: document.querySelector(".mode-tabs"),
    tabEnrollment: document.getElementById("tab-enrollment"),
    tabVerification: document.getElementById("tab-verification"),
    workspacePanel: document.getElementById("panel-workspace"),

    modeKicker: document.getElementById("mode-kicker"),
    modeHeading: document.getElementById("mode-heading"),
    modeInstructions: document.getElementById("mode-instructions"),
    attemptBadge: document.getElementById("attempt-badge"),
    enrollmentProgress: document.getElementById("enrollment-progress"),
    progressSteps: Array.from(document.querySelectorAll(".progress-step")),
    enrolledHint: document.getElementById("enrolled-hint"),
    enrolledMetaText: document.getElementById("enrolled-meta-text"),

    form: document.getElementById("cadence-form"),
    input: document.getElementById("passphrase-input"),
    toggleMask: document.getElementById("toggle-mask"),
    charCount: document.getElementById("char-count"),
    intervalCount: document.getElementById("interval-count"),
    lastDelta: document.getElementById("last-delta"),
    hygieneFeedback: document.getElementById("hygiene-feedback"),
    btnSubmit: document.getElementById("btn-submit"),
    btnClearInput: document.getElementById("btn-clear-input"),
    btnResetAttempt: document.getElementById("btn-reset-attempt"),

    feedbackBanner: document.getElementById("feedback-banner"),
    feedbackCode: document.getElementById("feedback-code"),
    feedbackMessage: document.getElementById("feedback-message"),

    cadenceSummary: document.getElementById("cadence-summary"),
    cadenceLiveStatus: document.getElementById("cadence-live-status"),
    cadenceBars: document.getElementById("cadence-bars"),

    resultBadge: document.getElementById("result-badge"),
    resultSimilarity: document.getElementById("result-similarity"),
    resultScoreFill: document.getElementById("result-score-fill"),
    resultThresholdMarker: document.getElementById("result-threshold-marker"),
    resultPassphraseStatus: document.getElementById("result-passphrase-status"),
    resultThresholdValue: document.getElementById("result-threshold-value"),
    resultModeValue: document.getElementById("result-mode-value"),
    resultReason: document.getElementById("result-reason"),

    toleranceSlider: document.getElementById("tolerance-slider"),
    toleranceOutput: document.getElementById("tolerance-output"),
    rhythmRadios: Array.from(document.querySelectorAll('input[name="rhythm-mode"]')),

    historyList: document.getElementById("history-list"),
    btnClearHistory: document.getElementById("btn-clear-history"),

    confirmModal: document.getElementById("confirm-modal"),
    confirmTitle: document.getElementById("confirm-title"),
    confirmDescription: document.getElementById("confirm-description"),
    confirmAccept: document.getElementById("confirm-accept"),
    confirmCancel: document.getElementById("confirm-cancel")
  };
}

export function renderHeader(dom, state) {
  const label = STATUS_LABELS[state.status] || "SYSTEM READY";
  dom.systemStatusPill.dataset.state = state.status;
  dom.systemStatusText.textContent = label;

  const hasProfile = Boolean(state.profile);
  dom.profileStatusPill.dataset.enrolled = String(hasProfile);
  dom.profileStatusText.textContent = hasProfile
    ? `PROFILE READY (${state.profile.passphrase.length} CHARS)`
    : "NO PROFILE";

  dom.btnReenroll.hidden = !hasProfile;
  dom.btnClearProfile.hidden = !hasProfile;

  if (!state.storageAvailable || state.storageError) {
    dom.storageWarning.hidden = false;
    dom.storageWarningText.textContent =
      state.storageError || "localStorage is unavailable. Profiles will not persist after refresh.";
  } else {
    dom.storageWarning.hidden = true;
    dom.storageWarningText.textContent = "";
  }
}

export function renderTabsAndMode(dom, state) {
  const isEnrollment = state.mode === "enrollment";
  const hasProfile = Boolean(state.profile);

  dom.tabEnrollment.setAttribute("aria-selected", String(isEnrollment));
  dom.tabEnrollment.tabIndex = isEnrollment ? 0 : -1;
  dom.tabVerification.setAttribute("aria-selected", String(!isEnrollment));
  dom.tabVerification.tabIndex = !isEnrollment ? 0 : -1;
  dom.workspacePanel.setAttribute(
    "aria-labelledby",
    isEnrollment ? "tab-enrollment" : "tab-verification"
  );

  if (isEnrollment) {
    const nextStep = Math.min(state.enrollment.currentAttempt + 1, REQUIRED_ENROLLMENT_ATTEMPTS);
    dom.modeKicker.textContent = "MODE // ENROLLMENT";
    dom.modeHeading.textContent = "Enroll Your Typing Rhythm";
    dom.attemptBadge.textContent = `STEP ${nextStep} / ${REQUIRED_ENROLLMENT_ATTEMPTS}`;
    dom.attemptBadge.className = "tag tag-blue";
    dom.modeInstructions.textContent =
      "Type a custom passphrase (at least 2 characters) 3 consecutive times with your natural rhythm. Paste, repeat keys, and mid-string edits are blocked to keep timing accurate.";
    dom.enrollmentProgress.hidden = false;
    dom.enrolledHint.hidden = true;
    dom.btnSubmit.textContent = `RECORD ATTEMPT (${nextStep}/${REQUIRED_ENROLLMENT_ATTEMPTS})`;
    dom.btnSubmit.disabled = false;
    dom.btnResetAttempt.hidden = false;
    dom.btnResetAttempt.textContent = "RESET SEQUENCE";
    dom.input.placeholder =
      state.enrollment.attempts.length > 0
        ? "Re-type your exact passphrase (case-sensitive)"
        : "Type passphrase here (e.g. script wars 2026)";
  } else {
    dom.modeKicker.textContent = "MODE // VERIFICATION";
    dom.modeHeading.textContent = "Verify Your Typing Rhythm";
    dom.attemptBadge.textContent = hasProfile ? "PROFILE ACTIVE" : "NO PROFILE";
    dom.attemptBadge.className = hasProfile ? "tag tag-lime" : "tag tag-danger";
    dom.modeInstructions.textContent = hasProfile
      ? "Type your enrolled passphrase once. Both the exact text (case-sensitive) and your typing rhythm must meet the threshold to unlock."
      : "No enrolled profile found. Switch to Enrollment to record 3 repetitions first.";
    dom.enrollmentProgress.hidden = true;
    dom.enrolledHint.hidden = !hasProfile;

    if (hasProfile) {
      const intervalsCount = state.profile.profile.intervals.length;
      const meanMs = Math.round(getMeanInterval(state.profile.profile.intervals));
      dom.enrolledMetaText.textContent = `${state.profile.passphrase.length} chars · ${intervalsCount} intervals · avg ${meanMs} ms`;
    }

    dom.btnSubmit.textContent = "VERIFY RHYTHM";
    dom.btnSubmit.disabled = !hasProfile;
    dom.btnResetAttempt.hidden = true;
    dom.input.placeholder = hasProfile
      ? "Type your enrolled passphrase to unlock"
      : "Enroll a profile first";
  }

  dom.input.type = state.maskText ? "password" : "text";
  dom.toggleMask.checked = state.maskText;
}

export function renderEnrollmentProgress(dom, state) {
  const completed = state.enrollment.currentAttempt;

  dom.progressSteps.forEach((stepEl, idx) => {
    const stepNumber = idx + 1;
    const stateLabel = stepEl.querySelector(".step-state");
    const detailLabel = stepEl.querySelector(".step-detail");

    if (stepNumber <= completed) {
      stepEl.dataset.status = "done";
      stateLabel.textContent = "DONE";
      const meanMs = Math.round(getMeanInterval(state.enrollment.attempts[idx].intervals));
      detailLabel.textContent = `Avg ${meanMs} ms/gap`;
    } else if (stepNumber === completed + 1) {
      stepEl.dataset.status = "active";
      stateLabel.textContent = "ACTIVE";
      detailLabel.textContent =
        completed > 0
          ? `Match ${state.enrollment.passphrase.length}-char phrase`
          : "Waiting for attempt";
    } else {
      stepEl.dataset.status = "pending";
      stateLabel.textContent = "PENDING";
      detailLabel.textContent = "Locked";
    }
  });
}

export function renderInputTelemetry(dom, state) {
  const { text, keystrokes, intervals } = state.currentAttempt;
  if (dom.input.value !== text) {
    dom.input.value = text;
  }

  dom.charCount.textContent = `${keystrokes.length} ${keystrokes.length === 1 ? "CHAR" : "CHARS"}`;
  dom.intervalCount.textContent = `${intervals.length} ${intervals.length === 1 ? "INTERVAL" : "INTERVALS"}`;

  if (intervals.length > 0) {
    const latest = intervals[intervals.length - 1];
    dom.lastDelta.textContent = `LAST GAP: ${Math.round(latest)} ms`;
  } else {
    dom.lastDelta.textContent = "LAST GAP: —";
  }
}

export function renderHygieneFeedback(dom, state) {
  dom.hygieneFeedback.textContent = state.hygieneMessage;
  dom.hygieneFeedback.dataset.tone = state.hygieneTone;
}

export function flashInputBlocked(dom) {
  dom.input.classList.remove("is-flash-blocked");
  void dom.input.offsetWidth;
  dom.input.classList.add("is-flash-blocked");
  window.setTimeout(() => {
    dom.input.classList.remove("is-flash-blocked");
  }, 260);
}

export function renderFeedbackBanner(dom, state) {
  dom.feedbackBanner.dataset.tone = state.feedback.tone;
  dom.feedbackCode.textContent = state.feedback.code;
  dom.feedbackMessage.textContent = state.feedback.message;
}

export function renderSettings(dom, state) {
  dom.toleranceSlider.value = String(state.tolerance);
  dom.toleranceOutput.textContent = `${state.tolerance}%`;

  const fillPct = ((state.tolerance - MIN_TOLERANCE) / (MAX_TOLERANCE - MIN_TOLERANCE)) * 100;
  dom.toleranceSlider.style.setProperty("--slider-fill", `${fillPct}%`);
  dom.resultThresholdMarker.style.setProperty("--threshold-pct", `${state.tolerance}%`);

  dom.rhythmRadios.forEach((radio) => {
    radio.checked = radio.value === state.rhythmMode;
  });
}

export function renderResultCard(dom, state) {
  const result = state.lastVerification?.evaluation || null;
  dom.resultThresholdValue.textContent = `${state.tolerance}%`;
  dom.resultModeValue.textContent = state.rhythmMode === "normalized" ? "NORMALIZED" : "STRICT MS";
  dom.resultThresholdMarker.style.setProperty("--threshold-pct", `${state.tolerance}%`);

  if (!result) {
    dom.resultBadge.textContent = "STANDBY";
    dom.resultBadge.dataset.outcome = "pending";
    dom.resultSimilarity.textContent = "—";
    dom.resultScoreFill.style.setProperty("--score-pct", "0%");
    dom.resultScoreFill.style.setProperty("--state-accent", "var(--blue)");
    dom.resultPassphraseStatus.textContent = "—";
    dom.resultReason.textContent = state.profile
      ? "Awaiting verification attempt"
      : "Enroll a profile to begin";
    return;
  }

  dom.resultBadge.textContent = result.unlocked ? "GRANTED" : "DENIED";
  dom.resultBadge.dataset.outcome = result.unlocked ? "unlocked" : "denied";

  dom.resultPassphraseStatus.textContent = result.passphraseCorrect ? "MATCH" : "MISMATCH";
  dom.resultReason.textContent = REASON_LABELS[result.reason] || result.reason;

  if (typeof result.similarity === "number" && Number.isFinite(result.similarity)) {
    dom.resultSimilarity.textContent = formatPercent(result.similarity);
    dom.resultScoreFill.style.setProperty("--score-pct", `${Math.min(100, Math.max(0, result.similarity))}%`);
    dom.resultScoreFill.style.setProperty(
      "--state-accent",
      result.unlocked ? "var(--lime)" : "var(--danger)"
    );
  } else {
    dom.resultSimilarity.textContent = "—";
    dom.resultScoreFill.style.setProperty("--score-pct", "0%");
    dom.resultScoreFill.style.setProperty("--state-accent", "var(--danger)");
  }
}

function buildBarLine(tag, valueMs, maxMs, fillClass, colorVar, textValue) {
  const line = createEl("div", "bar-line");
  line.appendChild(createEl("span", "bar-tag", tag));

  const track = createEl("div", "bar-track");
  const fill = createEl("div", `bar-fill ${fillClass}`);
  const pct = maxMs > 0 && valueMs > 0 ? Math.min(100, Math.max(2, (valueMs / maxMs) * 100)) : 0;
  fill.style.setProperty("--bar-pct", `${pct}%`);
  if (colorVar) {
    fill.style.setProperty("--bar-color", colorVar);
  }
  track.appendChild(fill);
  line.appendChild(track);
  line.appendChild(createEl("span", "bar-ms", textValue));

  return line;
}

function buildEmptyCadence(message) {
  const box = createEl("div", "empty-state");
  box.appendChild(createEl("p", "mono-label", "NO INTERVAL DATA YET"));
  box.appendChild(createEl("p", "", message));
  return box;
}

export function renderCadenceVisualization(dom, state) {
  dom.cadenceBars.textContent = "";
  dom.cadenceSummary.textContent = "";
  dom.cadenceSummary.hidden = true;

  const mask = state.maskText;
  const formatPairLabel = (fromChar, toChar, idx) =>
    mask ? `#${idx + 1} → #${idx + 2}` : `${formatChar(fromChar)} → ${formatChar(toChar)}`;

  // 1. Enrollment mode: show captured intervals only (no invented expected profile)
  if (state.mode === "enrollment") {
    const { keystrokes, intervals } = state.currentAttempt;
    if (intervals.length === 0) {
      dom.cadenceLiveStatus.textContent = "";
      dom.cadenceBars.appendChild(
        buildEmptyCadence("Type at least two characters to capture real-time inter-key flight times in milliseconds.")
      );
      return;
    }

    const maxMs = Math.max(...intervals, 100);
    const meanMs = getMeanInterval(intervals);
    dom.cadenceSummary.hidden = false;
    dom.cadenceSummary.appendChild(createEl("span", "", `CAPTURED: ${intervals.length} INTERVALS`));
    dom.cadenceSummary.appendChild(createEl("span", "", `AVG GAP: ${formatMs(meanMs)}`));
    dom.cadenceSummary.appendChild(createEl("span", "", `SCALE MAX: ${formatMs(maxMs)}`));
    dom.cadenceLiveStatus.textContent = `${intervals.length} enrollment intervals captured.`;

    intervals.forEach((actualMs, idx) => {
      const row = createEl("div", "cadence-row");
      const top = createEl("div", "cadence-row-top");
      top.appendChild(
        createEl("span", "transition-pair", formatPairLabel(keystrokes[idx].char, keystrokes[idx + 1].char, idx))
      );

      const meta = createEl("div", "transition-meta");
      meta.appendChild(createEl("span", "", `ACTUAL ${formatMs(actualMs)}`));
      const badge = createEl("span", "row-status-badge", MATCH_LABELS.captured);
      badge.dataset.match = "captured";
      meta.appendChild(badge);
      top.appendChild(meta);
      row.appendChild(top);

      const stack = createEl("div", "bar-stack");
      stack.appendChild(
        buildBarLine("ACT", actualMs, maxMs, "bar-fill-actual", BAR_COLORS.captured, formatMs(actualMs))
      );
      row.appendChild(stack);
      dom.cadenceBars.appendChild(row);
    });
    return;
  }

  // 2. Verification mode without an enrolled profile
  if (!state.profile) {
    dom.cadenceBars.appendChild(
      buildEmptyCadence("Enroll a passphrase profile first to compare expected vs. actual typing rhythm.")
    );
    return;
  }

  const expectedIntervals = state.profile.profile.intervals;
  const enrolledPhrase = state.profile.passphrase;
  const isTyping = state.currentAttempt.keystrokes.length > 0;

  // If user is currently typing a fresh attempt, show live expected vs. actual bars
  // Otherwise, if a completed verification result exists with comparisons, show that
  const completedEval = state.lastVerification?.evaluation;
  const showCompleted = !isTyping && completedEval && completedEval.comparisons.length > 0;

  if (showCompleted) {
    // Fix C: always drive units & bars from the evaluation's own rhythmMode
    const comparisons = completedEval.comparisons;
    const isNormalized = completedEval.rhythmMode === "normalized";
    const maxScale = isNormalized
      ? Math.max(...comparisons.flatMap((c) => [c.expectedCompared, c.actualCompared]), 1)
      : Math.max(...comparisons.flatMap((c) => [c.expectedMs, c.actualMs]), 100);

    dom.cadenceSummary.hidden = false;
    dom.cadenceSummary.appendChild(
      createEl("span", "", `OVERALL: ${formatPercent(completedEval.similarity)}`)
    );
    dom.cadenceSummary.appendChild(
      createEl("span", "", `THRESHOLD: ${state.tolerance}%`)
    );
    dom.cadenceSummary.appendChild(
      createEl("span", "", `MODE: ${isNormalized ? "NORMALIZED RATIO" : "STRICT MS"}`)
    );
    dom.cadenceLiveStatus.textContent = `Comparison ready: ${comparisons.length} intervals evaluated in ${isNormalized ? "normalized" : "strict millisecond"} mode.`;

    comparisons.forEach((item, idx) => {
      const row = createEl("div", "cadence-row");
      const top = createEl("div", "cadence-row-top");
      top.appendChild(
        createEl("span", "transition-pair", formatPairLabel(item.fromChar, item.toChar, idx))
      );

      const meta = createEl("div", "transition-meta");
      meta.appendChild(createEl("span", "", `Δ ${formatDelta(item.deltaMs)}`));
      meta.appendChild(createEl("span", "", `SCORE ${item.score.toFixed(0)}%`));
      const badge = createEl("span", "row-status-badge", MATCH_LABELS[item.matchLevel]);
      badge.dataset.match = item.matchLevel;
      meta.appendChild(badge);
      top.appendChild(meta);
      row.appendChild(top);

      const stack = createEl("div", "bar-stack");
      if (isNormalized) {
        stack.appendChild(
          buildBarLine(
            "EXP",
            item.expectedCompared,
            maxScale,
            "bar-fill-expected",
            null,
            `${item.expectedCompared.toFixed(2)}×`
          )
        );
        stack.appendChild(
          buildBarLine(
            "ACT",
            item.actualCompared,
            maxScale,
            "bar-fill-actual",
            BAR_COLORS[item.matchLevel],
            `${item.actualCompared.toFixed(2)}×`
          )
        );
      } else {
        stack.appendChild(
          buildBarLine("EXP", item.expectedMs, maxScale, "bar-fill-expected", null, formatMs(item.expectedMs))
        );
        stack.appendChild(
          buildBarLine(
            "ACT",
            item.actualMs,
            maxScale,
            "bar-fill-actual",
            BAR_COLORS[item.matchLevel],
            formatMs(item.actualMs)
          )
        );
      }
      row.appendChild(stack);
      dom.cadenceBars.appendChild(row);
    });
    return;
  }

  // Live typing (or ready standby) view in Verification mode
  const actualIntervals = state.currentAttempt.intervals;
  const maxMs = Math.max(...expectedIntervals, ...actualIntervals, 100);
  const isNormalizedMode = state.rhythmMode === "normalized";
  const canNormalizeLive =
    isNormalizedMode &&
    actualIntervals.length === expectedIntervals.length &&
    actualIntervals.length > 0;
  const storedNormalized = state.profile.profile.normalizedIntervals;
  const normExpected = canNormalizeLive
    ? (Array.isArray(storedNormalized) && storedNormalized.length === expectedIntervals.length
        ? storedNormalized
        : normalizeIntervals(expectedIntervals))
    : null;
  const normActual = canNormalizeLive ? normalizeIntervals(actualIntervals) : null;

  dom.cadenceSummary.hidden = false;
  dom.cadenceSummary.appendChild(
    createEl("span", "", `EXPECTED: ${expectedIntervals.length} INTERVALS`)
  );
  dom.cadenceSummary.appendChild(
    createEl("span", "", `LIVE: ${actualIntervals.length} / ${expectedIntervals.length}`)
  );
  if (isNormalizedMode && !canNormalizeLive) {
    dom.cadenceSummary.appendChild(
      createEl("span", "", "PRELIMINARY (RAW MS) — NORMALIZED MATCH COMPUTED ON COMPLETION")
    );
  } else {
    dom.cadenceSummary.appendChild(
      createEl("span", "", `SCALE MAX: ${formatMs(maxMs)}`)
    );
  }

  dom.cadenceLiveStatus.textContent =
    actualIntervals.length > 0
      ? `${actualIntervals.length} of ${expectedIntervals.length} intervals captured.`
      : "";

  expectedIntervals.forEach((expectedMs, idx) => {
    const hasActual = idx < actualIntervals.length;
    const actualMs = hasActual ? actualIntervals[idx] : null;
    const row = createEl("div", "cadence-row");
    const top = createEl("div", "cadence-row-top");
    top.appendChild(
      createEl(
        "span",
        "transition-pair",
        formatPairLabel(enrolledPhrase[idx], enrolledPhrase[idx + 1], idx)
      )
    );

    const meta = createEl("div", "transition-meta");
    if (hasActual) {
      if (isNormalizedMode && !canNormalizeLive) {
        // Fix B: never label raw ms gaps as a normalized match while incomplete
        meta.appendChild(createEl("span", "", `RAW ${formatMs(actualMs)}`));
        const badge = createEl("span", "row-status-badge", MATCH_LABELS.captured);
        badge.dataset.match = "captured";
        meta.appendChild(badge);
        top.appendChild(meta);
        row.appendChild(top);

        const stack = createEl("div", "bar-stack");
        stack.appendChild(
          buildBarLine("EXP", expectedMs, maxMs, "bar-fill-expected", null, formatMs(expectedMs))
        );
        stack.appendChild(
          buildBarLine("ACT", actualMs, maxMs, "bar-fill-actual", BAR_COLORS.captured, formatMs(actualMs))
        );
        row.appendChild(stack);
      } else {
        const score = canNormalizeLive
          ? calculateIntervalScore(normExpected[idx], normActual[idx])
          : calculateIntervalScore(expectedMs, actualMs);
        const level = classifyIntervalMatch(score);
        meta.appendChild(createEl("span", "", `Δ ${formatDelta(actualMs - expectedMs)}`));
        const badge = createEl("span", "row-status-badge", MATCH_LABELS[level]);
        badge.dataset.match = level;
        meta.appendChild(badge);
        top.appendChild(meta);
        row.appendChild(top);

        const stack = createEl("div", "bar-stack");
        stack.appendChild(
          buildBarLine("EXP", expectedMs, maxMs, "bar-fill-expected", null, formatMs(expectedMs))
        );
        stack.appendChild(
          buildBarLine("ACT", actualMs, maxMs, "bar-fill-actual", BAR_COLORS[level], formatMs(actualMs))
        );
        row.appendChild(stack);
      }
    } else {
      const badge = createEl("span", "row-status-badge", MATCH_LABELS.pending);
      badge.dataset.match = "pending";
      meta.appendChild(badge);
      top.appendChild(meta);
      row.appendChild(top);

      const stack = createEl("div", "bar-stack");
      stack.appendChild(
        buildBarLine("EXP", expectedMs, maxMs, "bar-fill-expected", null, formatMs(expectedMs))
      );
      stack.appendChild(
        buildBarLine("ACT", 0, maxMs, "bar-fill-actual", null, "—")
      );
      row.appendChild(stack);
    }

    dom.cadenceBars.appendChild(row);
  });
}

export function renderHistory(dom, state) {
  dom.historyList.textContent = "";
  const items = state.history;
  dom.btnClearHistory.hidden = items.length === 0;

  if (items.length === 0) {
    dom.historyList.appendChild(
      createEl(
        "p",
        "history-empty",
        "No verification attempts recorded yet. Passphrases and raw timestamps are never logged."
      )
    );
    return;
  }

  items.forEach((entry) => {
    const item = createEl("div", "history-item");

    const main = createEl("div", "history-item-main");
    const modeLabel = entry.rhythmMode === "normalized" ? "NORMALIZED" : "STRICT MS";
    main.appendChild(
      createEl("span", "mono-value", REASON_LABELS[entry.reason] || entry.reason)
    );
    main.appendChild(
      createEl(
        "span",
        "history-item-meta",
        `${formatHistoryTime(entry.timestamp)} · ${modeLabel} · MIN ${entry.tolerance}%`
      )
    );

    const right = createEl("div", "history-item-score");
    const badge = createEl("span", "tag", entry.unlocked ? "GRANTED" : "DENIED");
    badge.dataset.outcome = entry.unlocked ? "unlocked" : "denied";
    right.appendChild(badge);
    right.appendChild(
      createEl(
        "span",
        "mono-value",
        entry.similarity === null ? "—" : formatPercent(entry.similarity)
      )
    );

    item.appendChild(main);
    item.appendChild(right);
    dom.historyList.appendChild(item);
  });
}

export function renderAll(dom, state) {
  renderHeader(dom, state);
  renderTabsAndMode(dom, state);
  renderEnrollmentProgress(dom, state);
  renderInputTelemetry(dom, state);
  renderHygieneFeedback(dom, state);
  renderFeedbackBanner(dom, state);
  renderSettings(dom, state);
  renderResultCard(dom, state);
  renderCadenceVisualization(dom, state);
  renderHistory(dom, state);
}
