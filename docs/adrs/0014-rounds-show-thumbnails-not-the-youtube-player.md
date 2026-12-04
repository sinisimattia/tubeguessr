# ADR-0014: Rounds Show Official Thumbnails, Never the YouTube Player

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

The game's first design (RFC-0001, revision 1) dropped players into a moment of a YouTube video:
they watched a clip in the official embedded player and guessed the video and the timestamp. The
title and channel had to stay hidden while they guessed, and staying inside YouTube's API rules is
non-negotiable: a revoked API key switches the whole game off.

A throwaway player spike measured the official IFrame Player with the settings the game would use
(`autoplay:1, controls:0, disablekb:1, fs:0, iv_load_policy:3, rel:0, playsinline:1, mute:1`).
It ran in Chromium (the Claude desktop app's browser pane) and was confirmed by hand in desktop
Chrome:

| Case | Result |
|---|---|
| Clip start | Title, channel name and avatar, "More videos", share button and YouTube logo visible for **~4 s after playback starts**, with the pointer off the player. Load to playing took 587–926 ms. |
| Any `seekTo` (scrubbing) | The same overlay comes back for ~3–5 s. |
| A 1-second micro-loop (repeated seeks) | ~300 ms of buffering per seek, and the overlay stays up continuously. |
| Seeking by reloading (`loadVideoById` with `startSeconds`) | Same overlay. |
| A smaller player (356×200, near the 200 px minimum) | Overlay still shown, title truncated but readable. |
| Privacy-enhanced host (`youtube-nocookie.com`) | Same overlay. |

Alternatives that were researched and rejected:

- **Player parameters.** `showinfo` has been ignored since 2018 and `modestbranding` since 2023,
  so no parameter hides the title.
- **"Video background" plugins and libraries** (jquery.mb.YTPlayer, youtube-background, CodePen
  patterns). They oversize the iframe inside an `overflow:hidden` box and often add a
  click-blocking layer. Cropping obscures links and attribution, which Developer Policies
  III.I.4, III.F.2.c and III.I.6 and Required Minimum Functionality forbid. A covering overlay is
  forbidden in so many words. Elementor states that it cannot hide the title at all.
- **Video.js (`videojs-youtube`).** It wraps the same embed, so the same overlay appears. It also
  covers the iframe with its own UI and a transparent blocker, and the plugin has had no release
  since April 2023.
- **A custom player on the raw stream** (extraction tools such as `yt-dlp`). Forbidden by the
  YouTube Terms of Service and the API policies (no downloading, caching or proxying of
  audiovisual content). It also breaks whenever YouTube changes its stream protection.
- **YouTube's auto-generated frames** (`maxres1/2/3.jpg` and siblings). These are undocumented,
  and the policies say "You must not use undocumented APIs without express permission". They
  aren't random either: matched against Blender's original *Tears of Steel*, two of them sit at
  53.8% and 75.8% of the runtime.
- **Headless-browser screenshots or re-hosting frames.** Automated access, scraping and storing
  content are all forbidden.

## Decision

A round shows the video's **official thumbnail** from the documented Data API
(`snippet.thumbnails`), loaded from YouTube's image servers and never re-hosted. Players guess the
**video**, or the **channel** in the channel mode. **Timestamp guessing is dropped.** The official
player appears **only at the reveal**, untouched, where the title showing is the point.

Random-frame rounds, which would bring timestamp guessing back, are parked until a compliant source
of truly random frames exists: creator-uploaded videos, or YouTube documenting frame access.

## Consequences

### Positive

- Nothing in a round can leak through YouTube's own UI, and the design needs no workaround that a
  YouTube layout change could break.
- No video bandwidth, no player sync and no autoplay rules during rounds.
- Any public playlist works immediately.

### Negative

- Rounds are easier: thumbnails are designed to be recognisable and often contain title text.
- The thumbnail URL contains the video ID. Developer-tools inspection and reverse image search are
  cheating that can't be prevented, only detected after the fact (RFC-0001 §6.1).
- The "distance in seconds" mechanic is gone until random frames become possible.
