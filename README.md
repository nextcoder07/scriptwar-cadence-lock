# CADENCE_LOCK (Lite) — Keystroke Rhythm Authenticator

A pure Vanilla HTML5, CSS3, and ES6+ JavaScript keystroke dynamics authenticator that verifies **two independent conditions**:

1. **What you typed** — exact case-sensitive passphrase match.
2. **How you typed it** — inter-keystroke timing rhythm compared against your enrolled profile using `performance.now()`.

> **Live Demo:** _Add your deployed URL here (GitHub Pages / Vercel / Netlify / Cloudflare Pages)_  
> **Repository:** `https://github.com/nextcoder07/scriptwar-cadence-lock`

---

## Features

- **3-Step Passphrase Enrollment** — Type any custom passphrase (2+ characters) 3 consecutive times; computes the arithmetic mean of each inter-key interval and saves a versioned profile in `localStorage`.
- **Controlled Keystroke Capture Engine** — Uses `performance.now()` (never `Date.now()`), stores each `{ char, time }` record together as a single source of truth, ignores `event.repeat`, handles `Shift` modifiers cleanly, pops records on `Backspace`, and blocks paste / drag-and-drop / mid-string edits.
- **Deterministic Similarity Scoring** — Independent of the tolerance slider; evaluates each interval using `max(0, (1 - |A - E| / E) * 100)` and averages across all intervals with no intermediate rounding.
- **Live Tolerance Threshold Slider (25%–100%)** — Adjusts the required minimum similarity to unlock and live re-evaluates completed verification results without altering the enrolled profile or scoring formula.
- **Live Cadence Visualization** — Real-time expected vs. actual timing bars with transition labels, millisecond deltas, consistent scale, and accessible text badges (`MATCH`, `DRIFT`, `MISMATCH`, `CAPTURED`, `PENDING`).
- **Dual Rhythm Modes (Optional / Experimental)** — Switch between **Strict Millisecond Mode** (raw ms gaps) and **Normalized Rhythm Mode** (each enrollment attempt is normalized independently via `gap ÷ mean` and averaged position-by-position).
- **Attempt History Audit Log (Optional)** — Persists the last 5 verification attempts (timestamp, similarity, threshold, mode, outcome) without ever storing passphrases or raw timestamps.
- **Accessible Neo-Brutalist UI** — Semantic HTML5 (`<header>`, `<main>`, `<section>`, `<article>`, `<form>`, `<label>`, `<output>`, `<footer>`), keyboard-navigable ARIA tabs (`ArrowLeft`/`ArrowRight`/`Home`/`End`), modal focus trapping with `inert` background and focus restoration, concise screen-reader live announcements, mask toggle, and responsive layout down to mobile widths.

---

## Tech Stack

- **HTML5** — Semantic structure, native form controls, accessible live regions, and ARIA tablist.
- **CSS3** — Neo-Brutalist design tokens via CSS custom properties, CSS Grid/Flexbox responsive layout, and zero frameworks.
- **JavaScript (ES6+)** — Native ES modules, High Resolution Time API (`performance.now()`), Keyboard/Input/Clipboard events, and `localStorage`.
- **Zero external dependencies** — No React, Tailwind, Bootstrap, jQuery, math/biometric libraries, or external font/CDN requests.

---

## Project Structure

```text
scriptwar-cadence-lock/
├── index.html          # Semantic HTML5 shell & accessible UI structure
├── css/
│   └── style.css       # Neo-Brutalist tokens, dynamic state styles & responsive grid
├── js/
│   ├── app.js          # Initialization, event wiring, mode switching & confirmation modal
│   ├── state.js        # Single authoritative application state & state helpers
│   ├── input.js        # Controlled keystroke capture, Backspace sync & paste blocking
│   ├── timing.js       # performance.now() timestamps, intervals, averaging & normalization
│   ├── enrollment.js   # 3-repetition validation & profile generation
│   ├── storage.js      # Versioned localStorage schema validation, load/save/clear
│   ├── scoring.js      # Deterministic similarity scoring & authentication decisions
│   └── ui.js           # Safe DOM rendering (createElement + textContent only)
├── assets/
│   └── screenshots/    # Application screenshots for documentation
├── README.md
└── .gitignore
```

---

## Local Setup

Because this project uses native ES modules (`<script type="module">`), serve it over HTTP rather than opening `index.html` via `file://`:

```bash
# Option 1: Python
python -m http.server 4173

# Option 2: Node (npx)
npx serve .
```

Then open `http://localhost:4173` in your browser.

---

## How It Works

### 1. Enrollment Workflow
1. Choose **Enrollment** mode and type a passphrase (at least 2 characters, case-sensitive).
2. Submit **3 consecutive identical repetitions** (press `Enter` or click **Record Attempt**).
3. If any repetition differs from step 1, the enrollment sequence resets cleanly so mismatched passphrases are never averaged together.
4. On completion (`3/3`), `calculateAverageProfile()` averages each interval position across all three attempts:
   ```text
   Average[i] = (Attempt1[i] + Attempt2[i] + Attempt3[i]) / 3
   ```
5. The resulting profile is validated against schema version `1` and persisted to `localStorage` under `cadence-lock-profile-v1` (storing **intervals only**, never absolute `performance.now()` timestamps).

### 2. Verification Workflow
1. Type the enrolled passphrase once in **Verification** mode.
2. `handleVerificationSubmit()` validates the keystroke-to-text alignment, computes live intervals with `getIntervals()`, and checks exact case-sensitive text equality.
3. Authentication requires **both** conditions:
   ```text
   UNLOCKED = (PASSPHRASE_CORRECT === true) && (SIMILARITY >= TOLERANCE)
   ```
   A high rhythm score can **never** bypass an incorrect passphrase.

### 3. Similarity Formula & Dual Modes

#### Strict Millisecond Mode (default)
For each expected interval `E` and actual interval `A`:

```text
IntervalScore = max(0, (1 - |A - E| / E) * 100)
OverallSimilarity = sum(IntervalScore[0..n-1]) / n
```

#### Normalized Rhythm Mode (optional, experimental)
To remain mathematically consistent even when overall typing speed varies across repetitions, **each of the three enrollment attempts is normalized independently** by its own arithmetic mean (`normalizeIntervals()`) and then averaged position-by-position via `calculateNormalizedAverageProfile()`:

```text
Attempt ratio example: [100, 200, 300] -> mean = 200 -> [0.5, 1.0, 1.5]
Enrolled normalized profile[i] = (normAttempt1[i] + normAttempt2[i] + normAttempt3[i]) / 3
```

During verification, the attempt is normalized independently and scored with the exact same `calculateIntervalScore()` formula. While typing is still incomplete in Normalized Mode, live bars are explicitly labeled **PRELIMINARY (RAW MS)** and `CAPTURED` — never presented as a normalized match until the attempt is complete. Completed comparison charts always follow `evaluation.rhythmMode`.

#### Rhythm Similarity vs. Confidence
Scores are reported as **Rhythm Similarity** (percentage closeness under the formula below), **not** as statistical identity confidence or a probability that the typist is the enrolled user.

#### Formula Asymmetry Note
For an expected interval `E = 200 ms`, the selected formula yields:

| Actual (`A`) | `|A - E| / E` | Score |
| :--- | :--- | :--- |
| `100 ms` | `0.5` | `50%` |
| `200 ms` | `0.0` | `100%` |
| `300 ms` | `0.5` | `50%` |
| `400 ms` | `1.0` | `0%` |
| `600 ms` | `2.0` | `0%` (clamped) |

Because errors are scaled by `E` and clamped at `0%`, deviations longer than `2E` saturate at `0%`. It is kept intentionally because it is simple, deterministic, and transparent.

### 4. Tolerance Behavior
- Controlled by a native range input (`25%`–`100%`, default `75%`, step `1%`).
- Represents **only** the minimum required overall similarity threshold to grant access.
- Adjusting the slider never modifies the enrolled profile or the similarity score formula; it immediately re-evaluates the latest completed verification attempt so you can observe the pass/fail boundary live.

---

## Organizer Questions (Code-Referenced Answers)

### Question 01
> *"If I type 5 letters, hit Backspace twice, and then hold Shift for a capital letter, how does your keydown handler keep the timestamps synced with the actual text? Show me where you handle that in your code."*

Instead of maintaining two separate arrays (`chars[]` and `timestamps[]`) that can drift out of sync, `js/input.js` stores each character and its `performance.now()` timestamp together inside a single authoritative array: `attempt.keystrokes = [{ char, time }, ...]`. Both `attempt.text` and `attempt.intervals` are **derived** from that array via `syncAttemptFromKeystrokes()`.

In `attachInputController()` (`js/input.js`), `handleKeydown()` uses a controlled input strategy (`event.preventDefault()` on handled keys) so the browser never mutates the `<input>` independently:

1. **Ignoring repeated keys:** `if (event.repeat)` blocks auto-repeating keydowns immediately.
2. **Typing 5 letters:** Each printable key (`event.key.length === 1` without `Ctrl`/`Alt`/`Meta`) calls `appendCharacterRecord(attempt, event.key, captureTimestamp())`, pushing `{ char, time }` and rebuilding `attempt.text` and `attempt.intervals`.
3. **Hitting Backspace twice:** `if (event.key === "Backspace")` calls `removeLastCharacterRecord(attempt)` twice, executing `attempt.keystrokes.pop()` and recalculating `attempt.text` (now 3 chars) and `attempt.intervals` (now 2 intervals).
4. **Holding Shift for a capital letter:** Pressing `Shift` alone matches the modifier exclusion guard and returns without pushing anything (and holding `Shift` down is ignored by `event.repeat`). When you press the letter key while holding `Shift`, the browser supplies the uppercase `event.key` (e.g., `"A"`), which is recorded as a single `{ char: "A", time }` entry — leaving `4` characters, `4` timestamps, and `3` intervals.
5. **Safeguard:** `handleNativeInput()` checks `inputElement.value !== attempt.text` so any unexpected browser autofill or mutation resets the attempt safely instead of accepting unsynced text.

```js
// js/input.js — excerpt from handleKeydown()
if (event.repeat) {
  event.preventDefault();
  onHygieneAlert("KEY REPEAT IGNORED — release and press each key once.", "error");
  return;
}

if (event.key === "Backspace") {
  event.preventDefault();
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
  const result = appendCharacterRecord(attempt, event.key, captureTimestamp());
  // ...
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

In `js/scoring.js`, `calculateIntervalScore(expected, actual)` computes the relative error clamped at `0`:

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

Plugging in **saved gap `expected = 200` ms** and **typed gap `actual = 300` ms**:

- `Math.abs(300 - 200)` = `100`
- `100 / 200` = `0.5`
- `(1 - 0.5) * 100` = **`50` (exact score: `50%`)**

For a multi-character passphrase, `calculateSimilarity()` takes the arithmetic mean of all individual interval scores (rounded only when formatted for display in `ui.js`).

**What changes when you drag the tolerance slider?**  
Nothing inside `calculateIntervalScore()` or `calculateSimilarity()` changes — the slider does **not** take part in the similarity calculation and never modifies the enrolled profile. Instead, `toleranceSlider`'s `input` listener in `js/app.js` updates `state.tolerance` (25%–100%) and calls `reevaluateLastVerification()`, which passes the unchanged similarity into `authenticate()`:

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

So for that **50%** score (assuming the passphrase matches):
- Tolerance at **50%** → `50 >= 50` → **ACCESS GRANTED** (`unlocked: true`)
- Tolerance at **75%** (default) → `50 >= 75` → **ACCESS DENIED** (`unlocked: false`, `reason: "RHYTHM_MISMATCH"`)

---

## Input Hygiene & Error Handling

- **Clipboard & Drop Blocking:** Prevents `paste`, `drop`, `Ctrl+V`/`Cmd+V`, and `beforeinput` types such as `insertFromPaste`, `insertFromDrop`, and `insertReplacementText` in both modes with visible feedback.
- **Controlled Editing Policy:** Disables `Delete`, mid-string cursor movement (`ArrowLeft`, `ArrowUp`, `ArrowDown`, `Home`), selection replacement (explaining explicitly to use **Clear Input** or **Backspace**), and composition input so every visible character maps 1:1 to a recorded keystroke timestamp. Full-field selection + `Backspace` clears the attempt cleanly.
- **Supported Character Set:** Ordinary single-key English keyboard characters (`event.key.length === 1`), including letters, digits, spaces, punctuation, and `Shift`-modified uppercase/symbol characters.
- **Input Attributes:** `autocomplete="off"`, `autocorrect="off"`, `autocapitalize="off"`, `spellcheck="false"`.
- **Storage Resilience:** Validates profile schema version (`1`), passphrase length, interval count (`passphrase.length - 1`), optional `normalizedIntervals` length/values, and finite positive numbers on load. Corrupted JSON, unavailable `localStorage`, history write failures, or profile deletion failures surface explicit warnings — and failed profile deletions **never** drop the in-memory profile as if deletion succeeded.

---

## Limitations

- **Client-side demo only:** Profiles (including the plaintext passphrase and averaged intervals) live in `localStorage`, which is unencrypted, user-readable, and user-modifiable via browser developer tools. This project demonstrates keystroke dynamics concepts and is **not** production-grade identity security.
- **Composition / IME input:** Complex IME composition events and multi-code-unit Unicode inputs are intentionally blocked to preserve exact per-character `performance.now()` timing.

---

## Screenshots

Screenshots are stored in `./assets/screenshots/`:

- _Add `enrollment.png` (3-step enrollment progress & live captured bars)_
- _Add `verification.png` (expected vs. actual cadence comparison, result card & attempt history)_
