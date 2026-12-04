# Phase 0 — Player spike results

## Verdict (partial — stopped early on a FAIL, per design doc §8)

| Item | Result | Evidence |
|---|---|---|
| Clip start (plain) | **FAIL** (Chromium) | Title, channel name and avatar, "More videos", share button and YouTube logo are visible for **~4 s after PLAYING**, with the mouse off the player. Gone by ~6 s. |
| Micro-loop | **FAIL** (Chromium) | Every loop seek causes ~300 ms of `BUFFERING` and re-shows the title overlay, so it stays up continuously. |
| Limited / free scrub | **FAIL** (Chromium) | A single `seekTo` re-shows the full title overlay for ~3–5 s. |
| Seek by reload (`loadVideoById` with `startSeconds`) | **FAIL** (Chromium) | Same overlay as a seek. |
| Smaller player (356×200, near the 200 px minimum) | **FAIL** (Chromium) | Overlay still shown, title truncated but readable. |
| Privacy-enhanced host (`youtube-nocookie.com`) | **FAIL** (Chromium) | Same overlay as the normal host. |
| End guard, hover, pause, background tab, sound without a fresh click, Firefox/Safari, mobile | **Not run** | Stopped once the core round failed; these only matter if the round design survives. |

**Conclusion:** with the official embed and our required settings (`controls=0`, muted, autoplay), YouTube shows the title and channel for several seconds **every time playback starts or jumps**. That is "visible during normal, untouched playback", the design doc's FAIL threshold. It hits the core round, not just one mode, so per §8 the round design goes back for discussion before anything else is built.

## Environment

- Claude desktop app's built-in browser pane (Chromium-based), macOS, normal network, 2026-12-04.
- Player settings: `autoplay:1, controls:0, disablekb:1, fs:0, iv_load_policy:3, rel:0, playsinline:1, mute:1`.
- Test video: `aqz-KE-bpKQ` (Big Buck Bunny, Blender Foundation, 635 s), start 60 s.
- The mouse pointer was over the page's buttons, below the player, never over it.

## Caveat to check — RESOLVED: user confirmed the overlay in desktop Chrome on 2026-12-04

The built-in pane is Chromium inside Electron, not desktop Chrome. Before re-designing, confirm in real Chrome (and ideally Safari) with a screen recording. Run `python3 -m http.server 8765 --directory spikes/player-test`, open `http://localhost:8765`, press **Load**, and keep the mouse away from the player.

## Raw timings (Chromium)

| Run | load→PLAYING | Title visible after PLAYING |
|---|---|---|
| plain #1 | 926 ms | not captured at start; gone at ~4 s |
| plain #2 | 587 ms | visible at 1, 2, 3, 4 s; gone by 6 s |
| plain, 356×200 | 4,090 ms | visible at ~0.5 s and ~2.5 s |
| micro-loop (1 s) | 847 ms | visible continuously; `BUFFERING` ~300 ms on each of 24 seeks |
| limited scrub, one seek 60→72 s | — | visible immediately and at ~3 s; gone by ~8 s |
| plain, privacy-enhanced host (`youtube-nocookie.com`) | — | same overlay, visible at ~2 s and ~4 s |

## Research: how "video background" plugins hide YouTube's UI (2026-12-04)

- **Technique:** every library checked (jquery.mb.YTPlayer, youtube-background, CodePen patterns) oversizes the iframe inside an `overflow:hidden` box so the title bar and logo are cropped off-screen, often plus a transparent click-blocking div or `pointer-events:none`. No player parameter can hide the title any more (`showinfo` ignored since 2018, `modestbranding` since 2023).
- **Elementor** (major builder) says it cannot hide the title, because YouTube controls it, and recommends self-hosted MP4 or Vimeo.
- **Limits even if used:** cropping can't hide centred UI (play/pause bezel, "More videos" panel, end screen) and is fragile across aspect ratios and YouTube UI changes.
- **Compliance:** cropping is implicitly prohibited (Developer Policies III.I.4 links, III.F.2.c attribution, III.I.6 blocking; Required Minimum Functionality: no changes to the player not described in the docs). A covering overlay is explicitly prohibited (RMF: no overlays "in front of any part" of the player). → Not usable for tubeguessr.
- **Vimeo** has an official `background=1` mode with no UI, but only for videos owned by the (reportedly paid) account, not arbitrary public videos.
- **Video.js (videojs-youtube plugin):** wraps the same official IFrame Player API (`new YT.Player`, `controls:0`, plus `showinfo`/`modestbranding`, which YouTube ignores), so the overlay is identical. It also puts Video.js's own UI and a transparent `.vjs-iframe-blocker` div over the iframe, which the "no overlays" rule forbids. Last release v3.0.1, April 2023; effectively unmaintained. Video.js core can't play YouTube without the plugin.

## Random-frame investigation (2026-12-04) → parked

- **YouTube auto-frames** (`maxres1/2/3.jpg`, also `hq`/`sd`/`1-3`) exist in 1280×720 for the tested videos. Matching them against Blender's original Tears of Steel (`R6MlUcmOul8`, 734 s) placed frame 2 at 394.8 s (53.8%) and frame 3 at 556.4 s (75.8%), both near-exact pixel matches. Frame 1 (an early bridge scene) wasn't located before Blender's server rate-limited the download (HTTP 429), and the test was stopped as moot.
  - So the frames are **not random**: they sit at fixed points.
  - They're also **undocumented**. The developer policies say "You must not use undocumented APIs without express permission".
- **Headless-browser screenshots / stream extraction / re-hosting frames:** forbidden by the YouTube ToS (no automated access, robots or scrapers) and the API policies (III.E.1 no storing copies of content, III.E.6 no scraping). Not attempted.
- **Decision (user, 2026-12-04):** rounds use the **official thumbnail only**; guess the video and channel; **timestamp guessing is dropped**. Random frames are a future phase, needing creator-uploaded videos or YouTube documenting frame access.
