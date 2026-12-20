<div align="center">

# CadenceLock (Lite) — Keystroke Rhythm Authenticator

### *Your password has a rhythm.*

A zero-dependency keystroke dynamics authenticator built with pure Vanilla HTML5, CSS3, and ES6+ JavaScript.

<p>
  <kbd>TASK_01 · EASY</kbd>
  &nbsp;
  <kbd>100 POINTS</kbd>
  &nbsp;
  <kbd>VANILLA JS</kbd>
  &nbsp;
  <kbd>ZERO DEPENDENCIES</kbd>
  &nbsp;
  <kbd>PERFORMANCE.NOW()</kbd>
</p>

<br>

**[Overview](#overview)** &nbsp;·&nbsp;
**[Features](#features)** &nbsp;·&nbsp;
**[Architecture](#architecture--workflow)** &nbsp;·&nbsp;
**[Scoring](#timing--scoring-methodology)** &nbsp;·&nbsp;
**[Screenshots](#screenshot-gallery)** &nbsp;·&nbsp;
**[Technical Q&A](#technical-qa)**

<br>

<img src="./assets/screenshots/auth-granted.png" alt="CadenceLock (Lite) verification dashboard showing ACCESS GRANTED with 86.3% rhythm similarity against a 76% threshold" width="92%">

<p><sub>Verification dashboard — exact passphrase match + <b>86.3%</b> rhythm similarity against a <b>76%</b> threshold.</sub></p>

</div>

---

## Overview

**CadenceLock (Lite)** verifies users by **two independent conditions** — never trusting rhythm alone or text alone:

```text
ACCESS GRANTED  =  (Exact Case-Sensitive Passphrase Match)  AND  (Rhythm Similarity >= Tolerance Threshold)
```

| Condition | What It Checks | On Failure |
| :--- | :--- | :--- |
| **1. What you typed** | Exact case-sensitive match against the enrolled passphrase | Immediately denied (`INVALID PASSPHRASE`) regardless of rhythm score |
| **2. How you typed it** | Inter-keystroke flight times captured via `performance.now()` | Denied (`RHYTHM_MISMATCH`) when overall similarity falls below threshold |

---

## Features

<table>
  <thead>
    <tr>
      <th>Feature</th>
      <th>Tier</th>
      <th>What It Does</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><b>3-Attempt Enrollment</b></td>
      <td><code>CORE</code></td>
      <td>Records a custom passphrase (2+ chars) across 3 consecutive identical repetitions; resets cleanly on mismatch.</td>
    </tr>
    <tr>
      <td><b>Averaged Timing Profile</b></td>
      <td><code>CORE</code></td>
      <td>Computes position-by-position arithmetic mean intervals across all 3 valid repetitions.</td>
    </tr>
    <tr>
      <td><b>Local Persistence</b></td>
      <td><code>CORE</code></td>
      <td>Stores a schema-validated (<code>v1</code>) profile in <code>localStorage</code> with intervals only — never absolute timestamps.</td>
    </tr>
    <tr>
      <td><b>Configurable Tolerance</b></td>
      <td><code>CORE</code></td>
      <td>Native slider from <b>25% to 100%</b> (default <b>75%</b>, step <b>1%</b>) that live re-evaluates completed attempts without altering the scoring formula.</td>
    </tr>
    <tr>
      <td><b>Live Cadence Bars</b></td>
      <td><code>CORE</code></td>
      <td>Side-by-side expected vs. actual timing bars with deltas, shared scale, and <code>MATCH</code> / <code>DRIFT</code> / <code>MISMATCH</code> text badges.</td>
    </tr>
    <tr>
      <td><b>Strict Input Hygiene</b></td>
      <td><code>CORE</code></td>
      <td>Blocks paste, drop, <code>event.repeat</code>, composition input, and mid-string edits; keeps <code>Backspace</code> strictly synced with timestamps.</td>
    </tr>
    <tr>
      <td><b>Accessible Neo-Brutalist UI</b></td>
      <td><code>CORE</code></td>
      <td>Semantic HTML5, keyboard-navigable ARIA tabs (<code>ArrowLeft</code>/<code>ArrowRight</code>/<code>Home</code>/<code>End</code>), modal focus trapping with <code>inert</code> background, concise <code>.sr-only</code> announcements, and mask toggle.</td>
    </tr>
    <tr>
      <td><b>Attempt History Log</b></td>
      <td><code>OPTIONAL</code></td>
      <td>Persists the last 5 verification attempts (time, similarity %, threshold %, mode, outcome). Passphrases and raw timestamps are never logged.</td>
    </tr>
    <tr>
      <td><b>Normalized Rhythm Mode</b></td>
      <td><code>OPTIONAL · EXP</code></td>
      <td>Evaluates relative cadence ratios (<code>gap ÷ mean</code>) using per-attempt normalized enrollment averages instead of raw milliseconds.</td>
    </tr>
  </tbody>
</table>

---

## Architecture & Workflow

```mermaid
flowchart LR
  subgraph E["Enrollment (3 Consecutive Reps)"]
    E1["Capture keystrokes<br/>via performance.now()"] --> E2["Derive n - 1<br/>intervals (ms)"]
    E2 --> E3{"Matches Step 1<br/>&amp; 3/3 done?"}
    E3 -- "Mismatch" --> E4["Reset sequence<br/>to 1/3"]
    E3 -- "Yes (3/3)" --> E5["Average intervals<br/>&amp; validate schema v1"]
    E5 --> E6[("localStorage<br/>cadence-lock-profile-v1")]
  end

  subgraph V["Verification"]
    V1["Capture attempt<br/>(same input engine)"] --> V2{"Exact text<br/>match?"}
    V2 -- "No" --> V5["ACCESS DENIED<br/>INVALID PASSPHRASE"]
    V2 -- "Yes" --> V3["Score intervals<br/>(Strict or Normalized)"]
    V3 --> V4{"Similarity &gt;=<br/>Tolerance?"}
    V4 -- "Yes" --> V6["ACCESS GRANTED"]
    V4 -- "No" --> V7["ACCESS DENIED<br/>RHYTHM_MISMATCH"]
  end

  E6 --> V3
```

---

## Timing & Scoring Methodology

### Core Equations

For a passphrase of length $n$, there are $n$ timestamps $[t_0, t_1, \dots, t_{n-1}]$ and **$n - 1$ inter-key intervals** (the gaps *between* consecutive characters):

$$I_i = t_{i+1} - t_i$$

All intervals must be strictly positive, finite numbers (`delta > 0`). Single-character passphrases produce `0` intervals and are rejected.

**Enrollment profile average (3 valid attempts):**

$$\text{Expected}_i = \frac{\text{Attempt1}_i + \text{Attempt2}_i + \text{Attempt3}_i}{3}$$

**Individual transition similarity:**

$$S_i = \max\left(0,\; 1 - \frac{|A_i - E_i|}{E_i}\right) \times 100$$

**Overall rhythm similarity** (unrounded during computation; rounded to 1 decimal place for display only):

$$S_{\text{overall}} = \frac{\sum_{i=1}^{n} S_i}{n}$$

### Formula Asymmetry ($E_i = 200\text{ ms}$)

| Actual ($A_i$) | Relative Error ($\lvert A_i - E_i \rvert / E_i$) | Score ($S_i$) |
| :---: | :---: | :---: |
| `100 ms` | `0.5` | **`50%`** |
| `200 ms` | `0.0` | **`100%`** |
| `300 ms` | `0.5` | **`50%`** |
| `400 ms` | `1.0` | **`0%`** |
| `600 ms` | `2.0` | **`0%`** *(clamped)* |

### Tolerance Slider Behavior
- Native range input: **25%–100%** (default **75%**, step **1%**).
- Changes **only** the acceptance threshold in `authenticate()`.
- Never changes `calculateIntervalScore()`, `calculateSimilarity()`, or the saved profile.
- Immediately re-evaluates the latest completed verification attempt without retyping or logging duplicate history entries.

<details>
<summary><b>Visual Classification vs. Hard Rejection Gate</b></summary>

<br>

- **Visual feedback (implemented):** `classifyIntervalMatch(score)` in `js/scoring.js` labels each bar row:
  - `MATCH` — score $\ge 80\%$
  - `DRIFT` — $55\% \le$ score $< 80\%$
  - `MISMATCH` — score $< 55\%$
- **Minimum individual-transition rejection gate (not enforced):** Authentication does **not** reject an attempt based on a single low transition score. The unlock decision checks strictly:
  1. `passphraseCorrect === true`
  2. `overallSimilarity >= tolerance`

</details>

<details>
<summary><b>Normalized Rhythm Mode — Per-Attempt Averaging (Optional, Experimental)</b></summary>

<br>

When **Normalized Rhythm Mode** is used, each of the 3 enrollment attempts is normalized **independently** before averaging position-by-position (`calculateNormalizedAverageProfile()` in `js/timing.js`):

```text
Example: [100, 200, 300]  →  mean = 200  →  [0.5, 1.0, 1.5]
Enrolled normalized[i] = (normAttempt1[i] + normAttempt2[i] + normAttempt3[i]) / 3
```

Verification attempts are normalized independently and scored with the same `calculateIntervalScore()` function. While typing is incomplete in Normalized Mode, live bars are explicitly labeled **PRELIMINARY (RAW MS)** with `CAPTURED` badges so raw millisecond deltas are never misrepresented as normalized matches. Completed comparison charts always follow `evaluation.rhythmMode`.

</details>

---

## Input Hygiene & Edge Cases

| Situation | Actual Behavior |
| :--- | :--- |
| Repeated `keydown` | `event.repeat` is cancelled with `preventDefault()`, ignored, and reported inline. |
| `Backspace` | Pops the final `{ char, time }` entry via `removeLastCharacterRecord()` and recomputes `text` and `intervals`. Full selection + `Backspace` clears the attempt. |
| Clear Input | Resets `currentAttempt` (`text: ""`, `keystrokes: []`, `intervals: []`) without touching the saved profile. |
| Paste (`Ctrl+V` / `Cmd+V` / menu) | Blocked in both modes via `paste`, `beforeinput` (`insertFromPaste`), and `keydown` interception. |
| Drag & drop | Blocked via `drop` and `beforeinput` (`insertFromDrop`). |
| Modifier / non-character keys | `Shift`, `Control`, `Alt`, `Meta`, `CapsLock`, `Escape`, `ArrowRight`, `End`, and function keys are ignored as characters (`Tab` remains active for navigation). |
| `Shift + letter` | `Shift` alone creates no record; the resulting uppercase `event.key` pushes one `{ char, time }` entry. |
| Mid-string / replacement edits | `Delete`, `ArrowLeft`, `ArrowUp`, `ArrowDown`, `Home`, and composition input are blocked. Typing over selected text appends at the end with `"REPLACEMENT DISABLED — use Clear Input (or Backspace) to start over; character appended at end."` |
| Incorrect passphrase | Immediately denied (`INCORRECT_PASSPHRASE`), regardless of timing score. |
| Invalid timing data | Non-finite or non-positive deltas (`delta <= 0`) and mismatched array lengths are rejected (`INVALID_TIMING_DATA`). |
| Unexpected native mutations / autofill | `handleNativeInput()` checks `inputElement.value !== attempt.text` and resets unsynced attempts cleanly. |
| Storage failures | Malformed JSON or invalid schema profiles are ignored with a warning banner. Failed history saves warn non-blockingly. Failed profile deletions retain `state.profile` in memory so state never contradicts persistence. |

<details>
<summary><b>Correction-Boundary Policy &amp; Supported Character Set</b></summary>

<br>

- **Correction-boundary policy (Backspace):** This implementation does **not** exclude intervals spanning a `Backspace` correction. Popping the final `{ char, time }` record and recomputing deltas between the remaining consecutive records ensures $n$ characters always yield $n - 1$ strictly ordered intervals with no gaps or off-by-one errors.
- **Supported character set:** Ordinary single-key English keyboard characters (`event.key.length === 1`), including letters, digits, spaces, punctuation, and `Shift`-modified characters. IME/composition input and multi-code-unit Unicode sequences are intentionally blocked to preserve exact per-character timing.

</details>

---

## Tech Stack & Project Structure

| Layer | Choice |
| :--- | :--- |
| Markup | Semantic HTML5 (`<header>`, `<main>`, `<section>`, `<article>`, `<form>`, `<label>`, `<output>`, `<footer>`) |
| Styling | Pure CSS3 (custom properties, CSS Grid, Flexbox, responsive breakpoints) |
| JavaScript | ES6+ native modules (`<script type="module">`) |
| APIs | `performance.now()`, Keyboard/Input/Clipboard events, `localStorage` |
| Dependencies | **None** — zero frameworks, UI kits, math libraries, CDNs, or external fonts |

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
│   └── screenshots/    # Application screenshots
├── README.md
└── .gitignore
```

---

## Run Locally & Testing

### Prerequisites & Startup
Serve over HTTP so the browser allows native ES module imports (`<script type="module">` is blocked under `file://` due to CORS):

```bash
# Option 1: Python 3
python -m http.server 4173

# Option 2: Node.js
npx serve -l 4173 .
```

Then open **`http://127.0.0.1:4173`** in any modern browser.

<details>
<summary><b>Automated Checks Executed (Node.js)</b></summary>

<br>

- `node --check` passed on all 8 JavaScript modules.
- All ES module import/export bindings matched across all 8 files.
- All 52 DOM element IDs queried in `js/ui.js` exist in `index.html`.
- Zero disallowed patterns (`innerHTML`, `document.write`, `eval(`, `Date.now`, external URLs/CDNs).
- Local HTTP routes (`/`, `css/style.css`, and all 8 JS modules) returned `200 OK` with expected MIME types.
- Deterministic unit assertions passed for interval math, `200 ms` vs `300 ms` = `50%`, scoring asymmetry table, `25%–100%` tolerance clamping, wrong-passphrase rejection, `5 letters → 2 Backspaces → Shift+F`, 3-step enrollment + mismatch reset, per-attempt normalized averaging, `localStorage` schema/corrupt-JSON handling, and max-5 history truncation.

</details>

<details>
<summary><b>Manual Browser Test Cases</b></summary>

<br>

| Scenario | Expected Result |
| :--- | :--- |
| Successful enrollment | Same passphrase typed 3 consecutive times saves profile and switches to Verification |
| Enrollment mismatch | Changing capitalization on repetition 2 resets sequence to `1/3` |
| One-character passphrase | Submitting `"a"` shows a validation error |
| Incorrect passphrase | Wrong case/text in Verification yields `ACCESS DENIED` / `INVALID PASSPHRASE` |
| Correct passphrase, different rhythm | Noticeably slower/faster typing below threshold yields `ACCESS DENIED` |
| Backspace & Clear Input | 5 chars → 2 Backspaces → `Shift` + letter gives 4 chars / 3 intervals; Clear Input resets to `0/0` |
| Held-down keys | `event.repeat` is ignored with no duplicate characters |
| Paste & drop prevention | `Ctrl+V` / paste / drag-and-drop blocked in both modes with feedback |
| Tolerance slider (`25%–100%`) | Verdict updates live without retyping or duplicating history |
| Malformed `localStorage` | Invalid JSON under `cadence-lock-profile-v1` is rejected safely with warning banner |
| Refresh persistence | Reloading after enrollment opens directly in Verification with saved profile intact |
| Responsive & keyboard-only UX | No horizontal overflow down to `390px`; tabs and modal remain fully keyboard-operable |

</details>

---

## Screenshot Gallery

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/screenshots/enrollment.png" alt="3-step enrollment progress with steps 1 and 2 done and step 3 active">
      <br>
      <sub><b>Enrollment Mode</b> — Steps 1 &amp; 2 completed, step 3 active with live keystroke telemetry.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="./assets/screenshots/auth-denied.png" alt="Verification denied with 42.6% similarity below 85% threshold">
      <br>
      <sub><b>Access Denied</b> — Passphrase matched, but <b>42.6%</b> similarity fell below the <b>85%</b> threshold.</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="./assets/screenshots/cadence-and-history.png" alt="Live cadence expected vs actual bars alongside last 5 attempt history log" width="90%">
      <br>
      <sub><b>Live Cadence Comparison &amp; Attempt History</b> — Expected vs. actual timing bars with deltas, <code>MATCH</code>/<code>DRIFT</code> badges, and the last 5 audit entries.</sub>
    </td>
  </tr>
</table>

---

## Limitations & Security

> [!WARNING]
> **Educational demo only — not production authentication.** Profiles are stored locally in unencrypted `localStorage` (including the plaintext passphrase) so verification and cadence labels can run client-side. Anyone with browser DevTools access can inspect or modify the stored profile.

- **Similarity is not identity probability.** A `90%` **Rhythm Similarity** score measures closeness under the arithmetic formula above — it does **not** represent a 90% statistical probability that the typist is the enrolled user.
- **Formula asymmetry.** Deviations exceeding `2×` the expected interval clamp at `0%`.

---

## Technical Q&A

### Question 01 — Keystroke & Timestamp Synchronization

> *"If I type 5 letters, hit Backspace twice, and then hold Shift for a capital letter, how does your keydown handler keep the timestamps synced with the actual text? Show me where you handle that in your code."*

**Direct answer:** Both the character and its `performance.now()` timestamp are stored together in a single `attempt.keystrokes` array of `{ char, time }` objects, with `text` and `intervals` always derived from it via `syncAttemptFromKeystrokes()`. Pressing `Backspace` pops the last `{ char, time }` pair (dropping 5→3), holding `Shift` is skipped by the modifier guard and `event.repeat` check, and typing the capital letter pushes one new `{ char, time }` pair — keeping 4 characters, 4 timestamps, and 3 intervals perfectly synced.

**Explanation**

`js/input.js` avoids maintaining separate `chars[]` and `timestamps[]` arrays that can drift out of sync. Every character and its `performance.now()` timestamp live together in **one authoritative array**: `attempt.keystrokes = [{ char, time }, ...]`. Both `attempt.text` and `attempt.intervals` are derived from it via `syncAttemptFromKeystrokes()`.

Inside `attachInputController()`, `handleKeydown()` uses a controlled input strategy (`event.preventDefault()` on handled keys):

1. **5 letters typed** — Each printable key (`event.key.length === 1` without `Ctrl`/`Alt`/`Meta`) calls `appendCharacterRecord(attempt, event.key, captureTimestamp())`, pushing `{ char, time }` and rebuilding `text` (5 chars) and `intervals` (4 intervals).
2. **Backspace twice** — `event.key === "Backspace"` calls `removeLastCharacterRecord(attempt)` twice, executing `attempt.keystrokes.pop()` and recalculating `text` (3 chars) and `intervals` (2 intervals).
3. **Hold `Shift` for a capital letter** — `Shift` alone hits the modifier exclusion guard and returns without recording anything; held-down repeats are blocked by `if (event.repeat)`. Pressing the letter while holding `Shift` supplies the uppercase `event.key` (e.g., `"A"`), pushing one `{ char: "A", time }` entry — leaving **4 characters, 4 timestamps, and 3 intervals**.
4. **Autofill / mutation safeguard** — `handleNativeInput()` checks `inputElement.value !== attempt.text` and resets the attempt safely if anything ever drifts out of sync.

**Relevant Code (`js/input.js`)**

```js
// handleKeydown() — controlled capture inside attachInputController()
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
// Single-source-of-truth helpers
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

### Question 02 — Scoring Exact Result & Tolerance Slider Behavior

> *"Open your scoring function. If the saved gap between two keys is 200ms and I type it in 300ms, what exact score does your code give me, and what changes when I drag the tolerance slider?"*

**Direct answer:** `calculateIntervalScore(200, 300)` returns exactly **`50%`** (`max(0, (1 - |300 - 200| / 200) * 100)`). Dragging the tolerance slider (`25%–100%`, default `75%`) never changes that score or the stored profile — it only updates `state.tolerance` and re-runs `similarity >= tolerance` inside `authenticate()` (granted at `25%–50%`, denied at `51%–100%`).

**Result**

| Saved Gap ($E$) | Typed Gap ($A$) | $\lvert A - E \rvert$ | Relative Error | Exact Score |
| :---: | :---: | :---: | :---: | :---: |
| `200 ms` | `300 ms` | `100 ms` | `100 / 200 = 0.5` | **`50%`** |

For multi-character passphrases, `calculateSimilarity()` returns the arithmetic mean of all individual transition scores with no intermediate rounding.

**What changes when you drag the tolerance slider?**  
Nothing inside `calculateIntervalScore()` or `calculateSimilarity()` changes, and the enrolled profile is untouched. The slider (`25%–100%`, default `75%`, step `1%`) updates `state.tolerance` in `js/app.js` and calls `reevaluateLastVerification()`, passing the **unchanged** similarity into `authenticate()`:

- Slider at **`25%`–`50%`** → `50 >= tolerance` → **ACCESS GRANTED** (`unlocked: true`)
- Slider at **`51%`–`100%`** (including default **`75%`**) → `50 < tolerance` → **ACCESS DENIED** (`reason: "RHYTHM_MISMATCH"`)

**Relevant Code (`js/scoring.js`)**

```js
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

---

<div align="center">

<sub>Built with pure Vanilla HTML, CSS &amp; JavaScript — <b>by nextcoder07</b></sub>

</div>
