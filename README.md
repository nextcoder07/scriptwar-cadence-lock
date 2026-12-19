# CADENCE_LOCK.JS

**TASK_01 — Easy (100 Points) · Biometric-Style Keystroke Dynamics Authenticator**

A zero-dependency, pure Vanilla HTML5, CSS3, and ES6+ JavaScript application that authenticates users using **two independent checks**:

1. **What you typed** — exact case-sensitive passphrase match.
2. **How you typed it** — inter-keystroke timing rhythm captured with `performance.now()` and compared against your enrolled profile.

> **Repository:** https://github.com/nextcoder07/scriptwar-cadence-lock  
> **Live Demo:** _Add your deployed URL here (GitHub Pages / Vercel / Netlify / Cloudflare Pages)_

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Features](#2-features)
3. [Technologies](#3-technologies)
4. [How It Works](#4-how-it-works)
5. [Timing and Scoring Algorithm](#5-timing-and-scoring-algorithm)
6. [Input Hygiene and Edge Cases](#6-input-hygiene-and-edge-cases)
7. [Project Structure](#7-project-structure)
8. [Installation and Execution](#8-installation-and-execution)
9. [Testing and Validation](#9-testing-and-validation)
10. [Screenshots and Demo](#10-screenshots-and-demo)
11. [Limitations and Security](#11-limitations-and-security)
12. [Mandatory Organizer Questions](#12-mandatory-organizer-questions)
13. [Final Submission Checklist](#13-final-submission-checklist)

---

## 1. Project Overview

**CADENCE_LOCK.JS** (Lite Edition) learns a user's typing cadence for a custom passphrase and evaluates subsequent unlock attempts against that saved timing profile.

Authentication succeeds **only** when both conditions hold:

```text
ACCESS GRANTED = (Exact Passphrase Match) AND (Overall Rhythm Similarity >= Tolerance Threshold)
```

A strong rhythm score can **never** unlock an incorrect passphrase, and typing the correct passphrase with a mismatched rhythm is denied when its similarity falls below the configured threshold.

---

## 2. Features

### Core Requirements
- **Three-Attempt Passphrase Enrollment** — Custom case-sensitive passphrase (minimum 2 characters) recorded across 3 consecutive identical repetitions.
- **Average Inter-Key Interval Profile** — Computes the position-by-position arithmetic mean across all 3 valid enrollment attempts.
- **Persistent Profiles (`localStorage`)** — Saves a versioned (`v1`) profile containing intervals and metadata (never absolute `performance.now()` timestamps) and restores it across page reloads.
- **Rhythm Verification** — Evaluates live typing attempts against the enrolled timing profile.
- **Configurable Tolerance Slider (25%–100%)** — Default `75%`, step `1%`. Live re-evaluates the latest completed verification attempt without modifying the enrolled profile or scoring formula.
- **Live Expected vs. Actual Cadence Visualization** — Side-by-side timing bars with transition labels, millisecond values, deltas, and a shared dynamic scale.
- **Numeric Rhythm Similarity Percentage** — Calculated deterministically with no intermediate rounding.
- **Match, Drift, and Mismatch Indicators** — Both color-coded and text-badged (`MATCH`, `DRIFT`, `MISMATCH`, `CAPTURED`, `PENDING`) so status is never communicated by color alone.
- **Strict Input Hygiene** — Blocks clipboard paste, drag-and-drop insertion, held-down key repeats (`event.repeat`), composition input, and unsupported mid-string editing; keeps `Backspace` and Clear Input strictly synchronized with timestamps.
- **Responsive & Keyboard-Accessible UI** — Neo-Brutalist design with semantic HTML5, keyboard-navigable ARIA tabs (`ArrowLeft`/`ArrowRight`/`Home`/`End`), modal focus trapping (`inert` background + restored focus), concise `.sr-only` live announcements, and passphrase mask toggle.

### Optional Enhancements
- **Attempt History Log** — Stores the last 5 verification attempts (local timestamp, similarity %, threshold %, mode, and outcome). Never logs passphrases or raw keystroke timestamps.
- **Normalized Rhythm Mode (Experimental)** — Evaluates relative typing cadence (`gap ÷ mean`) instead of raw milliseconds.

---

## 3. Technologies

| Layer | Technology |
| :--- | :--- |
| Markup | HTML5 (`<header>`, `<main>`, `<section>`, `<article>`, `<form>`, `<label>`, `<output>`, `<footer>`) |
| Styling | CSS3 (custom properties, CSS Grid, Flexbox, responsive breakpoints) |
| Logic | Vanilla JavaScript ES6+ with native ES modules (`<script type="module">`) |
| High-Res Timing | Browser Performance API (`performance.now()`) |
| Events | `keydown`, `beforeinput`, `paste`, `drop`, `composition*`, `input` |
| Persistence | Web Storage API (`localStorage`) |
| External Libraries | **None** — zero frameworks, CSS libraries, CDNs, or external fonts |

---

## 4. How It Works

```text
ENROLL (×3) → CAPTURE → AVERAGE → SAVE → VERIFY → COMPARE → AUTHENTICATE
```

### Enrollment Workflow
1. User enters a custom passphrase (at least 2 characters, case-sensitive).
2. User types and submits it **3 consecutive times** (via `Enter` or **Record Attempt**).
3. On each keystroke, `js/input.js` captures `{ char, time }` using `performance.now()`.
4. `js/timing.js` calculates inter-keystroke intervals (`t[i] - t[i - 1]`).
5. If a repetition does not exactly match step 1, the enrollment sequence resets cleanly so mismatched passphrases are never averaged together.
6. After step `3/3`, `calculateAverageProfile()` averages each interval position across the 3 attempts (and `calculateNormalizedAverageProfile()` averages per-attempt normalized ratios for Normalized Mode), validates the schema, and saves the profile to `localStorage` under `cadence-lock-profile-v1`.
7. The app automatically switches to **Verification** mode.

### Verification Workflow
1. User types the enrolled passphrase once in **Verification** mode.
2. `handleVerificationSubmit()` validates text-to-keystroke alignment and computes actual inter-key intervals via `getIntervals()`.
3. `evaluateAttempt()` compares each actual interval against its corresponding expected interval in either **Strict MS** or **Normalized** mode.
4. `calculateIntervalScore()` and `calculateSimilarity()` compute per-transition and overall similarity percentages.
5. `authenticate()` verifies exact passphrase match **and** `overallSimilarity >= tolerance`.
6. Access is marked **GRANTED** or **DENIED** with an explicit reason, cadence comparison bars, and a new Attempt History entry (capped at 5).

---

## 5. Timing and Scoring Algorithm

### Inter-Key Interval

For a passphrase of length $n$, there are $n$ keystroke timestamps $[t_0, t_1, \dots, t_{n-1}]$ and **$n - 1$ inter-key intervals**, because intervals measure the gaps *between* consecutive characters:

$$I_i = t_{i+1} - t_i$$

All intervals must be strictly positive, finite numbers (`delta > 0`). A 1-character passphrase produces `0` intervals and is rejected.

### Enrollment Averaging

Across the 3 valid enrollment attempts:

$$\text{Expected}_i = \frac{\text{Attempt1}_i + \text{Attempt2}_i + \text{Attempt3}_i}{3}$$

### Individual Transition Similarity

For each expected interval $E_i$ and actual interval $A_i$:

$$S_i = \max\left(0,\; 1 - \frac{|A_i - E_i|}{E_i}\right) \times 100$$

### Overall Similarity

The overall **Rhythm Similarity** is the arithmetic mean of all individual transition scores (unrounded during calculation; rounded to 1 decimal place only for display):

$$S_{\text{overall}} = \frac{\sum_{i=1}^{n} S_i}{n}$$

#### Formula Asymmetry Example ($E_i = 200\text{ ms}$)

| Actual ($A_i$) | Relative Error ($\lvert A_i - E_i \rvert / E_i$) | Individual Score ($S_i$) |
| :---: | :---: | :---: |
| `100 ms` | `0.5` | `50%` |
| `200 ms` | `0.0` | `100%` |
| `300 ms` | `0.5` | `50%` |
| `400 ms` | `1.0` | `0%` |
| `600 ms` | `2.0` | `0%` (clamped) |

Because errors are normalized by $E_i$ and clamped at `0%`, pauses longer than $2E_i$ saturate at `0%`.

### Tolerance Slider Behavior
- Range: **25% to 100%** (default **75%**, step **1%**).
- Changes **only** the acceptance threshold in `authenticate()`.
- Does **not** alter `calculateIntervalScore()`, `calculateSimilarity()`, or the saved profile.
- Moving the slider immediately re-evaluates the latest completed verification attempt without requiring retyping or logging duplicate history entries.

### Visual Transition Classification vs. Minimum Individual-Score Safeguard
- **Implemented for visual feedback:** `classifyIntervalMatch(score)` in `js/scoring.js` labels each interval row:
  - `MATCH`: score $\ge 80\%$
  - `DRIFT`: $55\% \le$ score $< 80\%$
  - `MISMATCH`: score $< 55\%$
- **Not enforced as a hard rejection gate:** This implementation does **not** enforce a separate minimum individual-transition rejection threshold during authentication. Unlocking is determined solely by:
  1. `passphraseCorrect === true`
  2. `overallSimilarity >= tolerance`

### Normalized Rhythm Mode (Optional, Experimental)
When Normalized Mode is used, **each enrollment attempt is normalized independently** by dividing every interval by that attempt's arithmetic mean (`normalizeIntervals()`), and the 3 normalized profiles are averaged position-by-position (`calculateNormalizedAverageProfile()`):

```text
Example: [100, 200, 300] -> mean = 200 -> [0.5, 1.0, 1.5]
```

Verification attempts are normalized independently and scored with the exact same `calculateIntervalScore()` formula. While typing is incomplete in Normalized Mode, live bars are explicitly labeled **PRELIMINARY (RAW MS)** and badged `CAPTURED` so raw millisecond comparisons are never misrepresented as normalized matches. Completed charts always use `evaluation.rhythmMode`.

---

## 6. Input Hygiene and Edge Cases

| Situation | Actual Behavior |
| :--- | :--- |
| Repeated `keydown` | `event.repeat` is intercepted with `preventDefault()`, ignored, and surfaced with an inline warning. |
| `Backspace` | Removes the last `{ char, time }` entry via `pop()`, rebuilds `text` and `intervals`, and updates the controlled input. Full selection + `Backspace` clears the entire attempt. |
| Clear Input | Resets `currentAttempt` (`text: ""`, `keystrokes: []`, `intervals: []`) without touching any enrolled profile. |
| Paste (`Ctrl+V` / `Cmd+V` / context menu) | Blocked in both modes via `paste`, `beforeinput` (`insertFromPaste`), and `keydown` shortcut interception, with visual feedback. |
| Drop | Blocked via `drop` and `beforeinput` (`insertFromDrop`). |
| Modifier / non-character keys | `Shift`, `Control`, `Alt`, `Meta`, `CapsLock`, `Escape`, `ArrowRight`, `End`, and function keys are not recorded as characters. `Tab` stays allowed for accessibility navigation. |
| `Shift + letter` | `Shift` alone creates no record; the resulting uppercase `event.key` is recorded as one `{ char, time }` entry. |
| Mid-string / replacement editing | `Delete`, `ArrowLeft`, `ArrowUp`, `ArrowDown`, `Home`, and composition events are blocked. Typing with selected text appends at the end and displays `"REPLACEMENT DISABLED — use Clear Input (or Backspace) to start over; character appended at end."` |
| Incorrect passphrase | Authentication is immediately denied (`INCORRECT_PASSPHRASE`), regardless of timing similarity. |
| Invalid timing data | Non-finite or non-positive intervals (`delta <= 0`) and mismatched array lengths are rejected (`INVALID_TIMING_DATA`). |
| Unexpected native edits / autofill | `handleNativeInput()` compares `inputElement.value` with `attempt.text`; any mismatch resets the attempt cleanly. |
| Storage failures | Corrupted JSON or invalid schema profiles are ignored with a warning banner. Failed history saves warn non-blockingly. Failed profile deletions keep `state.profile` intact in memory rather than pretending deletion succeeded. |

### Correction-Boundary Policy (Backspace)
This implementation does **not** exclude intervals spanning a `Backspace` correction. When the user presses `Backspace`, `removeLastCharacterRecord()` pops the final `{ char, time }` entry and `syncAttemptFromKeystrokes()` recomputes intervals from the remaining consecutive timestamps. That guarantees `n` characters always yield `n - 1` strictly ordered intervals with zero gaps or off-by-one errors.

### Supported Character Set
Ordinary single-key English keyboard characters (`event.key.length === 1`), including letters, digits, spaces, punctuation, and `Shift`-modified characters. IME/composition input and multi-code-unit Unicode sequences are intentionally blocked to preserve exact per-character timing.

---

## 7. Project Structure

```text
scriptwar-cadence-lock/
├── index.html          # Semantic HTML5 shell, ARIA tabs, settings, result & modal markup
├── css/
│   └── style.css       # Neo-Brutalist tokens, dynamic state styles, .sr-only & responsive layout
├── js/
│   ├── app.js          # App bootstrap, mode switching, modal focus trap & event coordination
│   ├── state.js        # Single authoritative state store, tolerance bounds (25–100%) & helpers
│   ├── input.js        # Controlled keystroke capture, Backspace sync, paste/drop/edit blocking
│   ├── timing.js       # performance.now() capture, interval math, averaging & normalization
│   ├── enrollment.js   # 3-repetition validation, mismatch reset & versioned profile creation
│   ├── storage.js      # Safe localStorage I/O, schema v1 validation & history persistence
│   ├── scoring.js      # Deterministic similarity scoring, match labels & auth decision logic
│   └── ui.js           # Safe DOM rendering (createElement + textContent only; no innerHTML)
├── assets/
│   └── screenshots/    # Application screenshots for README documentation
├── README.md           # Technical documentation & organizer Q&A
└── .gitignore
```

---

## 8. Installation and Execution

### Prerequisites
- A modern browser (Chrome, Edge, Firefox, or Safari).
- Any local static HTTP server (Python 3, Node.js, or VS Code Live Server).

### Clone & Run

```bash
git clone https://github.com/nextcoder07/scriptwar-cadence-lock.git
cd scriptwar-cadence-lock

# Option 1: Python 3
python -m http.server 4173

# Option 2: Node.js
npx serve -l 4173 .
```

Then open **`http://127.0.0.1:4173`** (or the URL printed by your server).

### Why a Local Server Is Required
`index.html` loads `js/app.js` using native ES modules (`<script type="module" src="./js/app.js">`). Modern browsers enforce CORS on module scripts and block ES module imports when opened directly from disk via a `file://` URL.

---

## 9. Testing and Validation

### Automated Checks Executed (Node.js)
The pure ES modules, syntax, bindings, and HTTP asset serving were validated via Node:
- `node --check` passed on all 8 JavaScript modules.
- All ES module import/export bindings matched across all 8 files.
- All 52 DOM element IDs queried in `js/ui.js` exist in `index.html`.
- Zero disallowed patterns (`innerHTML`, `document.write`, `eval(`, `Date.now`, external URLs/CDNs).
- All local HTTP routes (`/`, `css/style.css`, and all 8 JS modules) returned `200 OK` with correct MIME types.
- Deterministic unit assertions passed for interval calculation, `200 ms` vs `300 ms` = `50%`, scoring asymmetry table, `25%–100%` tolerance clamping, wrong-passphrase rejection, `5 letters → 2 Backspaces → Shift+F`, 3-step enrollment + mismatch reset, per-attempt normalized averaging, `localStorage` schema/corrupt-JSON handling, and max-5 history truncation.

### Manual Browser Test Checklist
Run these in a real browser with DevTools Console open to confirm zero runtime errors across your environment:

- [ ] **Successful enrollment:** Type the same passphrase 3 consecutive times → profile saved, auto-switches to Verification.
- [ ] **Enrollment mismatch:** Change capitalization on repetition 2 → enrollment sequence resets to `1/3`.
- [ ] **One-character passphrase:** Submit `"a"` → rejected with validation error.
- [ ] **Incorrect passphrase:** Type wrong case/text in Verification → `ACCESS DENIED` / `INVALID PASSPHRASE`.
- [ ] **Correct passphrase, different rhythm:** Type accurately but noticeably slower/faster → `ACCESS DENIED` when below threshold.
- [ ] **Backspace & Clear Input:** Type 5 chars, press Backspace twice, press `Shift` + letter → 4 chars / 3 intervals; Clear Input resets to 0/0.
- [ ] **Held-down keys:** Hold a key down → `event.repeat` ignored, no extra characters added.
- [ ] **Paste & drop prevention:** Attempt `Ctrl+V` / paste / drag text in both modes → blocked with warning.
- [ ] **Tolerance slider (25%–100%):** Drag across thresholds after a completed verification → verdict updates live without retyping or duplicating history.
- [ ] **Malformed `localStorage`:** Store invalid JSON under `cadence-lock-profile-v1` and reload → rejected safely with warning banner.
- [ ] **Refresh persistence:** Reload after enrolling → opens directly in Verification with saved profile intact.
- [ ] **Responsive layout & keyboard-only navigation:** Test desktop, tablet, and mobile widths (`390px`) with zero horizontal overflow; navigate tabs (`ArrowLeft`/`ArrowRight`/`Home`/`End`) and confirmation modal (`Tab`/`Shift+Tab`/`Escape`).
- [ ] **Browser console:** Verify **0 console errors** on load, enrollment, verification, settings changes, and reload.

---

## 10. Screenshots and Demo

Save screenshots inside `./assets/screenshots/` and replace the placeholders below:

| Screen | File |
| :--- | :--- |
| Enrollment interface | `assets/screenshots/enrollment.png` |
| 3-attempt enrollment progress | `assets/screenshots/enrollment-progress.png` |
| Verification interface | `assets/screenshots/verification.png` |
| Live cadence comparison | `assets/screenshots/cadence-bars.png` |
| Successful authentication (`GRANTED`) | `assets/screenshots/auth-granted.png` |
| Failed authentication (`DENIED`) | `assets/screenshots/auth-denied.png` |
| Settings & tolerance slider (`25%–100%`) | `assets/screenshots/settings.png` |
| Optional Attempt History log | `assets/screenshots/attempt-history.png` |

> **Live Demo:** _Add deployed URL after publishing on GitHub Pages / Vercel / Netlify / Cloudflare Pages._

---

## 11. Limitations and Security

- **`localStorage` is not secure storage.** It is unencrypted, readable, and modifiable via browser DevTools.
- **Plaintext passphrase storage.** The enrolled passphrase is stored in plaintext inside `cadence-lock-profile-v1` so exact verification and cadence labels work locally.
- **Educational demonstration only.** This project demonstrates client-side keystroke dynamics concepts and is **not** production-grade biometric or identity authentication.
- **Similarity is not identity probability.** A `90%` **Rhythm Similarity** score measures closeness under the arithmetic formula above — it does **not** mean a 90% statistical probability that the typist is the enrolled user.
- **Formula asymmetry.** Deviations above `2×` the expected interval clamp at `0%`.

---

## 12. Mandatory Organizer Questions

### Question 01
> *"If I type 5 letters, hit Backspace twice, and then hold Shift for a capital letter, how does your keydown handler keep the timestamps synced with the actual text? Show me where you handle that in your code."*

In `js/input.js`, each captured character and its `performance.now()` timestamp are stored together inside **one authoritative array**: `attempt.keystrokes = [{ char, time }, ...]`. Both `attempt.text` and `attempt.intervals` are derived from that single array by `syncAttemptFromKeystrokes()` — never tracked in separate arrays that could drift out of sync.

`handleKeydown()` inside `attachInputController()` uses a controlled input strategy (`event.preventDefault()` on handled keys) so the browser never modifies the `<input>` independently:

1. **5 letters typed:** Each printable key (`event.key.length === 1` without `Ctrl`/`Alt`/`Meta`) calls `appendCharacterRecord(attempt, event.key, captureTimestamp())`, pushing `{ char, time }` and rebuilding `attempt.text` (5 chars) and `attempt.intervals` (4 intervals).
2. **Backspace twice:** `event.key === "Backspace"` calls `removeLastCharacterRecord(attempt)` twice, executing `attempt.keystrokes.pop()` and recalculating `attempt.text` (3 chars) and `attempt.intervals` (2 intervals).
3. **Hold `Shift` for a capital letter:** Pressing `Shift` alone hits the modifier exclusion guard and returns without pushing anything; held-down repeats are blocked by `if (event.repeat)`. Pressing the letter while holding `Shift` supplies the uppercase `event.key` (e.g., `"A"`), pushing one `{ char: "A", time }` record — leaving **4 characters, 4 timestamps, and 3 intervals**.
4. **Consistency safeguard:** `handleNativeInput()` checks `inputElement.value !== attempt.text` so unexpected autofill or browser mutations reset the attempt cleanly instead of accepting unsynced text.

```js
// js/input.js — excerpt from handleKeydown()
if (event.repeat) {
  event.preventDefault();
  onHygieneAlert("KEY REPEAT IGNORED — release and press each key once.", "error");
  return;
}

if (event.key === "Backspace") {
  event.preventDefault();
  // ...
  if (removeLastCharacterRecord(attempt)) {
    renderControlledValue(attempt);
    onAttemptChange(attempt);
  }
  return;
}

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

if (event.key.length === 1) {
  event.preventDefault();
  // ...
  const result = appendCharacterRecord(attempt, event.key, captureTimestamp());
  renderControlledValue(attempt);
  onAttemptChange(attempt);
}
```

```js
// js/input.js — single source of truth helpers
export function syncAttemptFromKeystrokes(attempt) {
  attempt.text = attempt.keystrokes.map((entry) => entry.char).join("");
  if (attempt.keystrokes.length < 2) {
    attempt.intervals = [];
    return { valid: true };
  }
  attempt.intervals = getIntervals(attempt.keystrokes);
  return { valid: true };
}

export function removeLastCharacterRecord(attempt) {
  if (attempt.keystrokes.length === 0) return false;
  attempt.keystrokes.pop();
  syncAttemptFromKeystrokes(attempt);
  return true;
}
```

---

### Question 02
> *"Open your scoring function. If the saved gap between two keys is 200ms and I type it in 300ms, what exact score does your code give me, and what changes when I drag the tolerance slider?"*

In `js/scoring.js`, `calculateIntervalScore(expected, actual)` computes:

```js
// js/scoring.js
export function calculateIntervalScore(expected, actual) {
  if (!isValidInterval(expected) || !isValidInterval(actual)) {
    throw new Error("Invalid interval");
  }

  return Math.max(0, (1 - Math.abs(actual - expected) / expected) * 100);
}

export function calculateSimilarity(expected, actual) {
  let total = 0;
  for (let i = 0; i < expected.length; i++) {
    total += calculateIntervalScore(expected[i], actual[i]);
  }
  return total / expected.length;
}
```

For **saved gap `expected = 200` ms** and **typed gap `actual = 300` ms**:

- `Math.abs(300 - 200)` = `100`
- `100 / 200` = `0.5`
- `(1 - 0.5) * 100` = **`50` (exact score: `50%`)**

For longer passphrases, `calculateSimilarity()` returns the arithmetic mean across all interval scores without intermediate rounding.

**What changes when you drag the tolerance slider?**  
The slider (`25%`–`100%`, default `75%`, step `1%`) **never** changes the similarity score or the enrolled profile. Instead, its `input` handler in `js/app.js` updates `state.tolerance` and calls `reevaluateLastVerification()`, which passes the unchanged similarity score into `authenticate()`:

```js
// js/scoring.js
export function authenticate({ passphraseCorrect, similarity, tolerance }) {
  if (!passphraseCorrect) {
    return { unlocked: false, reason: "INCORRECT_PASSPHRASE" };
  }
  const unlocked = similarity >= tolerance;
  return {
    unlocked,
    reason: unlocked ? "ACCESS_GRANTED" : "RHYTHM_MISMATCH"
  };
}
```

For that **`50%`** score (assuming the passphrase matches):
- Slider at **`25%`–`50%`** → `50 >= tolerance` → **ACCESS GRANTED** (`unlocked: true`)
- Slider at **`51%`–`100%`** (including default **`75%`**) → `50 < tolerance` → **ACCESS DENIED** (`reason: "RHYTHM_MISMATCH"`)

---

## 13. Final Submission Checklist

- [x] `README.md` completed as full technical documentation
- [x] Both mandatory organizer questions answered with real code references
- [x] Scoring formula and tolerance (`25%–100%`, default `75%`) documented accurately
- [x] Visual classification vs. minimum individual-transition safeguard disclosed honestly
- [x] Correction-boundary policy documented honestly
- [x] Project structure and local execution instructions documented
- [x] Automated Node syntax, module binding, DOM ID, and unit assertions passed
- [ ] Screenshots added to `assets/screenshots/` and embedded in Section 10
- [ ] Manual browser pass completed with **0 console errors**
- [ ] Commits pushed to public GitHub repository
- [ ] Live demo deployed and link added to README
- [ ] Both URLs submitted via `SUBMIT.EXE` before deadline
