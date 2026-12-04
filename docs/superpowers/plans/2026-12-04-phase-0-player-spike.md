# Phase 0 — YouTube Player Spike Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Find out, with the real YouTube embed, whether tubeguessr's round design survives. Specifically: how long the title or channel is visible when a clip starts, whether the micro-loop and our own seeking leak anything, and whether sound can start without a fresh click.

**Architecture:** One throwaway static page (`spikes/player-test/index.html` + `spike.js`). It loads the official IFrame Player API, drives it with the exact settings tubeguessr will use, and logs every player event with timestamps. A human runs a fixed test matrix across browsers and records the results in `RESULTS.md` against the pass/fail thresholds in the design doc.

**Tech Stack:** Plain HTML + vanilla JS (no build, no dependencies), the official YouTube IFrame Player API (`https://www.youtube.com/iframe_api`), served by `python3 -m http.server`. The IFrame API refuses `file://` origins, so a local server is required.

**Spec:** `docs/superpowers/specs/2026-12-04-tubeguessr-design.md` (§3 constraints, §5.5 scrubbing modes, §8 Phase 0 thresholds)

## Global Constraints

- **This is a throwaway spike.** No automated tests, no framework, nothing here is reused by Phase 1. Only `RESULTS.md` survives as a decision record.
- **Stay inside YouTube's rules even in the spike.** No element may cover, overlay or block the player. No hidden or zero-size player. The player viewport is **at least 200×200 px**.
- **Player settings must match what the game will use:** `controls: 0`, `disablekb: 1`, `fs: 0`, `iv_load_policy: 3`, `rel: 0`, `playsinline: 1`, `mute: 1` (unless the test says otherwise), `autoplay: 1`.
- **Never call `pauseVideo()` in a game path.** It is only used in Task 5, to *confirm* the documented leak.
- **Pass/fail thresholds** (design doc §8, verbatim):
  - **Pass:** title or channel visible for about 1 s or less when the clip starts.
  - **Accepted, not a failure:** the title appears only when a player deliberately hovers or inspects the player.
  - **Fail:** the title or channel is visible during normal, untouched playback.
  - **Per mode:** a failure in one mode (e.g. the micro-loop) removes or reworks only that mode, not the whole round design.

## Review Focus

1. **Slow network.** On a throttled connection (DevTools "Slow 4G") the pre-playback title stays up longer. Record the duration under throttling as well as normal speed, because real players aren't all on fibre. Covered in Task 2's matrix.
2. **Mobile Safari.** iOS has its own autoplay and inline rules. Test it on a real iPhone or the iOS Simulator, not only desktop Safari. Covered in Task 6's matrix.
3. **Starting near the end of a video.** A clip window that runs past the end triggers the end screen, which shows the title and related videos. Task 4 tests a start point 5 s before the end.
4. **Videos that can't be embedded or are age-restricted.** They show an error card that may contain the title. Task 2 includes one such video ID and records what is shown and which `onError` code fires.
5. **Tab in background.** Some browsers pause media in background tabs; a paused player shows the title. Task 5 records what happens when the tab is hidden and shown again.

---

### Task 1: Repository and spike page skeleton

**Files:**
- Create: `.gitignore`
- Create: `spikes/player-test/index.html`
- Create: `spikes/player-test/spike.js`

**Interfaces:**
- Produces (in `spike.js`, globals used by later tasks):
  - `createPlayer(videoId: string, startSeconds: number, opts: { muted: boolean }): Promise<YT.Player>`. Destroys any existing player, creates a new one in `#player` (640×360) with the Global Constraints settings plus `start: Math.floor(startSeconds)`, and resolves on `onReady`.
  - `log(event: string, detail?: object): void`. Appends a row `[+<ms since page load>] event detail` to `#log` and to an in-memory array.
  - `exportLog(): void`. Downloads the array as `spike-log-<ISO time>.json`.
  - Every `onStateChange` is logged by name (`UNSTARTED`, `ENDED`, `PLAYING`, `PAUSED`, `BUFFERING`, `CUED`), and every `onError` with its code.
- `index.html` controls: video ID input, start-seconds input, a "muted" checkbox (checked by default), a mode select (`plain`, `micro-loop`, `limited-scrub`, `free-scrub`), a scrub `<input type=range>` (hidden unless a scrub mode is selected), and buttons **Load**, **Export log**, **Pause (leak test)** and **Clear log**. All controls sit *below* the player, never on top of it.

- [ ] **Step 1: Initialise git and commit the design docs**

```bash
cd /Users/sinisimattia/Progetti/tubeguessr
git init
printf 'node_modules/\n.DS_Store\nspike-log-*.json\n' > .gitignore
git add .gitignore docs/
git commit -m "docs: tubeguessr design and phase 0 plan"
```

- [ ] **Step 2: Write `index.html` and `spike.js`**, with the controls and globals listed above. Load the API by inserting `<script src="https://www.youtube.com/iframe_api">` and wait for `window.onYouTubeIframeAPIReady`.

- [ ] **Step 3: Serve and smoke-test**

Run: `cd spikes/player-test && python3 -m http.server 8765`
Open `http://localhost:8765`, enter any public video ID, press **Load**.
Expected: the video plays muted with no YouTube control bar, and the log shows `ready`, then `BUFFERING`, then `PLAYING` with timestamps.

- [ ] **Step 4: Commit**

```bash
git add spikes/player-test
git commit -m "spike: player test page skeleton"
```

### Task 2: Measure the title flash at clip start (plain mode)

**Files:**
- Modify: `spikes/player-test/spike.js`
- Create: `spikes/player-test/RESULTS.md`

**Interfaces:**
- Consumes: `createPlayer`, `log` (Task 1).
- Produces: in `log`, a `load-to-playing` entry with `{ ms }` = time from `createPlayer` call to the first `PLAYING` state. This is the *upper bound* on how long the pre-playback title can be visible.

- [ ] **Step 1: Add the `load-to-playing` measurement** in `createPlayer`.

- [ ] **Step 2: Create `RESULTS.md`** with this matrix (one row per run), and the video-ID list used:

```markdown
| # | Browser | Network | Video type | load→PLAYING (ms) | Title/channel visible? For how long (screen recording) | Anything else visible | Verdict |
|---|---------|---------|------------|-------------------|---------------------------------------------------------|----------------------|---------|
```

Video types to cover: a normal 10–20 min video, a short (< 60 s, not a YouTube Short URL), a 2 h+ stream VOD, a music video from a label channel, a video that is **not embeddable** (record the `onError` code and what is shown), and a "made for kids" video.

- [ ] **Step 3: Run the matrix.** Desktop Chrome, Firefox and Safari, each at normal speed and "Slow 4G" throttling. Use a screen recording (macOS: Cmd+Shift+5) and step through it frame by frame to time how long the title or avatar stays visible.
Expected output: every row filled in. The verdict column uses the Global Constraints thresholds.

- [ ] **Step 4: Commit**

```bash
git add spikes/player-test
git commit -m "spike: measure title flash at clip start"
```

### Task 3: Micro-loop (no-scrubbing mode)

**Files:**
- Modify: `spikes/player-test/spike.js`
- Modify: `spikes/player-test/RESULTS.md`

**Interfaces:**
- Consumes: `createPlayer`, `log`.
- Produces: `startMicroLoop(player: YT.Player, startSeconds: number, loopSeconds = 1): () => void`, which returns a stop function. Every 50 ms it checks `player.getCurrentTime()`. When the time is `>= startSeconds + loopSeconds` or `< startSeconds`, it calls `player.seekTo(startSeconds, true)` and logs `loop-seek`.

- [ ] **Step 1: Implement `startMicroLoop`** and wire it to the `micro-loop` mode.

- [ ] **Step 2: Run for 60 s per browser** (Chrome, Firefox, Safari, normal network), screen-recording.
Record in `RESULTS.md` (new section "Micro-loop"):
  - Does any seek show `BUFFERING`, a spinner, the title, the avatar or a frame of black?
  - Is the loop visually smooth enough to read as "a frame that breathes"?
  - How many `loop-seek` events fired, and did any `PAUSED` state ever appear?

- [ ] **Step 3: Repeat with `loopSeconds = 2`** if 1 s looked jerky, and record which length works best.

- [ ] **Step 4: Commit**

```bash
git add spikes/player-test
git commit -m "spike: micro-loop test"
```

### Task 4: Our own scrubbing (limited and free) and the end-of-video edge

**Files:**
- Modify: `spikes/player-test/spike.js`
- Modify: `spikes/player-test/RESULTS.md`

**Interfaces:**
- Consumes: `createPlayer`, `log`.
- Produces: `bindScrub(player: YT.Player, min: number, max: number): void`, which sets the range input's `min`/`max` and on `input` calls `player.seekTo(value, true)`, clamping to `[min, max]`. Limited mode uses `[start, start + 20]`; free mode uses `[0, player.getDuration() - 3]`. The `- 3` keeps playback away from the end screen.
- Produces: `guardEnd(player: YT.Player, marginSeconds = 3): void`. Every 250 ms, if `getCurrentTime() >= getDuration() - marginSeconds`, it seeks back to the clip's start and logs `end-guard`.

- [ ] **Step 1: Implement `bindScrub` and `guardEnd`**, and wire them to the scrub modes. `guardEnd` is always on.

- [ ] **Step 2: Test scrubbing.** Drag the slider quickly back and forth for 30 s in Chrome, Firefox and Safari. Record whether any seek shows the title, avatar or a paused-looking state.

- [ ] **Step 3: Test the end edge.** Load with start = duration − 5 s in plain mode. Record whether `guardEnd` catches it before `ENDED` fires, and whether the end screen (title + related videos) ever appears.

- [ ] **Step 4: Commit**

```bash
git add spikes/player-test
git commit -m "spike: scrubbing and end-of-video guard"
```

### Task 5: Hover, pause, background tab — confirming the known leaks

**Files:**
- Modify: `spikes/player-test/RESULTS.md`

**Interfaces:**
- Consumes: the **Pause (leak test)** button from Task 1 (calls `player.pauseVideo()`), `log`.

- [ ] **Step 1: Hover.** During playback with `controls: 0`, move the mouse over the player and hold it there for 5 s. Record what appears (title? avatar? "Watch on YouTube"? share button?) and whether it goes away when the mouse leaves. Per the thresholds this is "accepted, not a failure" if it only appears on hover, but record it exactly.

- [ ] **Step 2: Pause.** Press **Pause (leak test)**. Record that the title and avatar appear, confirming the documented behaviour that justifies "no pause in any mode".

- [ ] **Step 3: Background tab.** Start playback, switch to another tab for 30 s, come back. Record whether the log shows `PAUSED` and whether the title is visible on return.

- [ ] **Step 4: Commit**

```bash
git add spikes/player-test/RESULTS.md
git commit -m "spike: record hover, pause and background-tab behaviour"
```

### Task 6: Sound without a fresh click, and mobile

**Files:**
- Modify: `spikes/player-test/spike.js`
- Modify: `spikes/player-test/RESULTS.md`

**Interfaces:**
- Consumes: `createPlayer`, `log`.
- Produces: `delayedLoad(seconds: number, muted: boolean): void`, wired to a new **Load in 10 s** button. It simulates the multiplayer case where the *server* starts the round some time after the player last clicked anything.

- [ ] **Step 1: Implement `delayedLoad`.**

- [ ] **Step 2: Sound test, desktop.** Uncheck "muted", click **Load in 10 s**, don't touch the page. Record per browser whether the clip starts with sound, starts muted, or doesn't start at all, and what the log shows. This tells Phase 1 whether rooms need a "click to join the round" gate for sound-on games.

- [ ] **Step 3: Mobile.** On iOS Safari (real device or iOS Simulator) and Android Chrome (real device or the Browser pane's mobile emulation for a first look), repeat Task 2's plain-mode run and Step 2's sound test, at a 360-px-wide layout with the player at least 200×200 px. Fill rows in `RESULTS.md`.

- [ ] **Step 4: Commit**

```bash
git add spikes/player-test
git commit -m "spike: autoplay-with-sound and mobile results"
```

### Task 7: Verdict

**Files:**
- Modify: `spikes/player-test/RESULTS.md`
- Modify: `docs/superpowers/specs/2026-12-04-tubeguessr-design.md` (only if a mode fails)

- [ ] **Step 1: Write the verdict section** at the top of `RESULTS.md`, one line per item:
  - Clip start (plain): PASS / FAIL, with worst measured title-visible time per browser and network.
  - Micro-loop: PASS / FAIL, best loop length.
  - Limited and free scrub: PASS / FAIL.
  - End guard: PASS / FAIL.
  - Hover: what shows (accepted per thresholds).
  - Sound without fresh click: works / needs a click gate, per browser.
  - Mobile: PASS / FAIL per platform.
  - Non-embeddable video: `onError` codes seen, and whether the playlist import must filter them.

- [ ] **Step 2: Apply the thresholds.** If everything passes, Phase 1 planning goes ahead unchanged. If any mode fails, add a "Phase 0 findings" note to the affected section of the design doc and **stop: the round design goes back to the user for discussion** (design doc §8).

- [ ] **Step 3: Commit**

```bash
git add spikes/player-test/RESULTS.md docs/
git commit -m "spike: phase 0 verdict"
```
