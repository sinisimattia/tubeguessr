# tubeguessr — Design

*Date: 2026-12-04 · Status: approved 2026-12-04*

Items marked *(builder's call)* were filled in during writing, not decided in conversation. Check them while reading.

## 1. Intent

tubeguessr is GeoGuessr for YouTube. Instead of being dropped somewhere on a map, you are dropped into a moment of a YouTube video. You guess which video it is and *where* in that video you are. Distance is measured in seconds instead of kilometres.

It is a **fun, non-commercial project**. Success means three audiences enjoy it:

1. **Friend groups**: game nights, private rooms shared by link.
2. **Creators and communities**: a streamer builds a playlist from their own channel and hosts a room for viewers.
3. **Public players**: strangers find it, play official playlists and climb a ranked ladder.

## 2. Goals, non-goals, anti-goals

**Goals**
- Anyone can play with a link, no account needed.
- Custom playlists (like GeoGuessr custom maps), official playlists and official modes.
- Private games with fully custom settings.
- Real-time multiplayer where every player gets an identical, fair round.
- Ranked 1v1 duels with a single ELO ladder.

**Non-goals**
- Monetisation of any kind (ads, subscriptions, paid features).
- Heavy social features. "Light social" stops at friends and favourites: no chat system, comments or feeds.
- An audio-only mode (see §9, future ideas).

**Anti-goals** (failing these makes the project a failure even if it works)
- **Breaking YouTube's API rules.** Revocation of the API key would kill the whole game, so compliance overrides gameplay wishes.
- **Rounds that leak the answer.** The video title or channel visibly shown during play.
- **Unfair multiplayer.** Players in the same game seeing different clips, or losing time because of a slow connection.
- **Forcing accounts on people who just want to play.**

## 3. Constraints: YouTube API rules (checked 2026-12-04)

Source: YouTube API Services Developer Policies, API Services Terms of Service and the embedded-player parameter docs, as published on 2026-12-04. None of those pages shows a "last updated" date.

| Rule | Consequence for tubeguessr |
|---|---|
| No separating audio from video; no playback from a player that is not visible | No audio-only mode. The player is always visible while playing. |
| No obscuring, overlaying or blocking the player, its links or its attribution | No covering the title or channel. No transparent click/hover-blocking layer. |
| The title and channel avatar always show **before playback, when paused and when the video ends** | **No pause in any mode.** Clips start playing immediately and stop *before* the video ends. "Replay" means seeking back, not pausing. |
| Muting, `controls=0` and driving playback through the IFrame API are not prohibited | Video plays muted where the mode requires it. Our own scrub UI replaces YouTube's controls. |
| No rewarding users for *viewing* content | Points reward **guessing**, never watching (no "watch the full clip" bonus). |
| Unauthenticated API data may be cached for at most **30 days**, then refreshed or deleted | Playlist and channel data needs a background refresh within 30 days. Videos that have been deleted or made private get dropped. |
| Player viewport at least 200×200 px | Minimum player size on all layouts, mobile included. |
| Link to YouTube's ToS; have a privacy policy; show YouTube branding; check each video's "made for kids" status and disable tracking for those | Housekeeping requirements for launch. |
| The YouTube Data API has a daily quota, and live search is very expensive | **No live YouTube search** during play (see §5.3). |

## 4. Accounts

Accounts exist only for persistence and the ranked ladder.

| Feature | Needs account | No account needed |
|---|---|---|
| Play official playlists (solo, casual) | | ✅ |
| Play community playlists (solo, casual) | | ✅ |
| Create a private game with custom settings | | ✅ |
| Join a private game through a link | | ✅ (guest nickname) |
| Pick any playlist (official or community) for a private game | | ✅ |
| Play a one-off game on a pasted YouTube playlist link, without saving it | | ✅ |
| Browse leaderboards and community playlists | | ✅ |
| Create and save a playlist | ✅ | |
| Publish a playlist to the community | ✅ | |
| Favourite a playlist | ✅ | |
| Ranked matchmaking / ELO | ✅ | |
| Friends: add, see online, invite | ✅ | |
| Personal stats and match history | ✅ | |
| Report a playlist | ✅ | |

Private-game results **never** affect ELO, even when every player has an account.

**Saved playlists are snapshots** *(builder's call, to confirm)*. Creating one imports the videos from a YouTube playlist link and/or adds them one at a time. Later changes on YouTube don't flow in automatically; the creator can press "re-import" to pull them. The 30-day refresh job only checks that each video still exists and is embeddable, and refreshes its metadata. If a published playlist drops below 30 videos, it is hidden from community browsing until fixed. Existing links and private games keep working.

**Pasted YouTube playlist links** are fetched once per room and cached, and rate-limited per visitor, to protect the API quota *(builder's call)*.

## 5. Gameplay

### 5.1 A round (regular mode)

1. **The clip plays.** It starts at the round's starting point inside a video from the playlist. The clip is always playing (never paused), and muted if the game says so.
2. **Search.** The player types into a YouTube-style search box. Results look like YouTube's (thumbnail, title, channel).
3. **Pick a video.** The channel credit comes automatically from the picked video's channel.
4. **Place the moment.** The player drags a marker on the picked video's timeline, then locks in.
5. **Reveal.** The answer appears, then the player's marker against the real one, the gap in seconds and the points.

```
┌──────────────────────────────────────────────┐
│  [ clip playing ]              ⏱ 0:47        │
├──────────────────────────────────────────────┤
│  Search:  [ why the sky is▌            ]     │
│  ▦ "Why is the sky blue?" — ChannelA         │
│  ▦ "Sky colours explained" — ChannelB        │
│  Moment:  0:00 ──────●────────────── 12:34   │
│                    4:12         [ GUESS ]    │
└──────────────────────────────────────────────┘
 Reveal → ✓ channel  ✓ video  ⟷ 38s off  = 4,210 pts
```

### 5.2 Scoring

| Outcome | Points |
|---|---|
| Wrong channel | 0 |
| Right channel, wrong video | 1,000 |
| Right video | 5,000 at 0 s off, falling to a floor of 1,000 |

The falloff curve (points lost per second off) gets **tuned in playtesting**. It probably needs to scale with video length, since 30 s off in a 2-minute video is worse than in a 3-hour stream. Decide this while tuning.

### 5.3 What search searches

- **Default:** only the videos in the game's playlist. Fast, free, no quota.
- **"Channel catalogues" switch** (developer-only, production toggle, not a player setting): when on, search also includes every other upload from the channels in the playlist, as decoys. Catalogues are fetched once and cached (30-day refresh rule applies). Turning it off must not break running or future games; it only shrinks the search pool.
- **Minimum playlist size:** a community playlist needs **at least 30 videos** to be published. Private games and pasted links have no minimum.

### 5.4 Modes

| Mode | What you guess | Scoring |
|---|---|---|
| **Regular** | video (via search) + timestamp | §5.2 |
| **Guess the channel** | channel only | 5,000 if right, 0 if wrong, no speed bonus. Unavailable on single-channel playlists. |

"Guess the video in a pre-determined channel" was **discarded**. A single-channel playlist in regular mode covers it.

### 5.5 Game settings (chosen when the game is created)

All parameters are set by the game's creator. **Official modes are saved presets** of these settings.

- **Mode:** regular / guess the channel.
- **Playlist:** official, community, or a pasted YouTube playlist link.
- **Number of rounds** (casual games).
- **Round timer** length.
- **Sound:** on / muted (video-only).
- **Scrubbing:**
  - *Free:* seek anywhere in the video (still no pause).
  - *Limited:* seek only inside a window around the starting point (window length is a setting).
  - *None (single frame):* a **muted ~1-second micro-loop** that keeps replaying, so the player is always playing and the title never shows. A true frozen frame is impossible within the rules.
- **Guess visibility:**
  - *End of round:* everyone's guesses are revealed together.
  - *Live:* before you lock in you only see **who** has locked in (✓). Once you lock in, you see everyone else's guesses (video pick + timeline marker) in real time.
- **First-lock-in countdown** (optional): when the first player locks in, everyone else drops to **15 seconds** (adjustable), or keeps their own time if they already have less.

### 5.6 Fairness rules (multiplayer)

- The server picks each round's **video, starting point and scrub window** once. Every player in the game gets exactly the same values.
- The round timer starts **only once every player's clip is actually playing**, so slow loads cost nobody time. (In streamer mode this wait is capped, see §5.7.)

### 5.7 Room size and streamer mode

- **Normal rooms:** up to **~20 players**. All the rules above apply as written.
- **Streamer mode** (a room setting, for creators hosting their audience):
  - The **host spectates and controls** the game (starts rounds, skips, kicks) and doesn't play.
  - Room size goes well beyond 20. The exact cap is settled in the stack step, based on what the real-time setup can handle.
  - The round timer waits **only a few seconds** for slow loaders, then starts anyway. A player whose clip is late keeps the same deadline as everyone else.
  - **Live guesses show as a summary**, for example a heat-map of markers on the timeline and the most-picked videos, instead of one marker per player.
  - Reveal and scoreboard show the top players plus your own position, not the full list.

## 6. Ranked duels

- **Format:** 1v1, like GeoGuessr duels.
- **Health:** both players start at **6,000 HP**.
- **Damage:** each round, the gap between the two scores is dealt as damage to the lower scorer.
- **Multiplier:** damage multiplier grows each round (e.g. ×1, ×1, ×1.5, ×2, ×2.5…), so matches end in about **5–8 rounds / ~10 minutes**. Exact progression to be tuned.
- **Win:** first player to 0 HP loses (knockout, not a fixed best-of-N).
- **Fixed ranked preset**, so ratings are comparable: regular mode, limited scrubbing, 60 s timer, live guesses, first-lock-in countdown on.
- **Content:** **one big official pool** that mixes all of YouTube, and **one single ELO ladder**. Category playlists (gaming, music, science…) are official but **casual only**.
- **ELO:** standard Elo-style rating. A few placement matches set a player's starting rating. Leaving mid-match counts as a loss.

```
 YOU  ██████████████░░░░  4,300      RIVAL  ████████░░░░░░░░░░  2,600
                     Round 4 · damage ×1.5
```

### 6.1 Cheating

The official YouTube player can't be hidden (§3). Its web address contains the video ID, and the playback time can be read with browser developer tools. **Cheating can't be fully prevented within YouTube's rules, and that is accepted.** Ranked stays, with after-the-fact handling:

- **Player reports** after a duel.
- **Automatic flags** on suspicious patterns, such as near-perfect timestamps round after round or guesses locked in implausibly fast.
- **Review and rating reset** for confirmed cheaters, plus a ranked ban.

Casual and private games get no anti-cheat; friends police themselves.

## 7. Approaches considered (build order)

The tech stack is intentionally **not** decided in this document. The approaches below are about *what gets built first*.

1. **Private rooms first — CHOSEN.** Your friends can play from the first milestone. Streamers can use pasted playlists before accounts exist. Solo is just a one-person room. The hardest part, multiplayer sync, is solved first and reused by ranked.
2. **Solo first, then multiplayer.** A faster first playable, but syncing gets added afterwards on top of a game built without it, which usually means rewriting the round logic. Friends and creators wait longer.
3. **Accounts and playlists first.** A solid community base, but nobody can play for a long time.

## 8. Development phases

0. **Player spike (throwaway, first).** Test the real YouTube embed: how long the title or channel shows before playback starts, whether the micro-loop's seeks flash anything, and what `controls=0` actually hides today. **If the results are bad, the round design comes back for discussion before anything else is built.**
   *Pass/fail thresholds (builder's call, to confirm):*
   - **Pass:** the title or channel shows for about 1 s or less when the clip starts.
   - **Accepted, not a failure:** the title shows only when a player deliberately hovers or inspects the player. That is treated as cheating (§6.1), not as a leak.
   - **Fail:** the title or channel shows during normal, untouched playback.
   - **Per mode:** a failure in one mode (e.g. the micro-loop) removes or reworks only that mode, not the whole round design.
   - **Planning:** plan Phase 0 and Phase 1 in detail. Later phases are planned once the spike passes.

   > **Phase 0 findings (2026-12-04): FAIL, round design back for discussion.** In Chromium (the Claude app's browser pane), the official embed shows the title, channel and "More videos" for about 4 s every time playback starts **and every time it seeks or reloads**, with the mouse off the player and at the smallest allowed size. This breaks the plain clip start, the micro-loop and both scrubbing modes. Confirmed by the user in desktop Chrome; Safari not checked. Details: `spikes/player-test/RESULTS.md`.
1. **Private rooms.** Shareable link, guest nicknames, pasted YouTube playlist link, all game settings in §5.5, both modes, fairness rules, live / end-of-round reveal, scoring, normal rooms up to ~20 players. Streamer mode (§5.7) can follow at the end of this phase or in Phase 2.
2. **Official playlists and modes.** Curated playlists, official presets, the 30-day refresh job, the channel-catalogues switch.
3. **Accounts and community.** Sign-up; creating, saving and publishing playlists (≥30 videos); favourites; reports; friends; stats.
4. **Ranked duels.** Matchmaking, health-bar duels, ELO, placement matches, leaderboards, cheat reports and flags (§6.1).

**Later phases** (from the approaches not chosen as the starting point):

5. **A dedicated solo experience** (from approach 2). Single-player beyond "a room with one person": personal bests per playlist, solo progression, and a polished flow for people who just want to play alone.
6. **A community playlist hub** (from approach 3). A fuller home for creator content: discovery and search, featured and trending playlists, creator profiles and tools that make it easy for streamers to build playlists from their own channel.

## 9. Future ideas (parked)

- **Audio-only mode.** Dropped to comply with YouTube's rules. Revisit only if the rules change or a legitimate content source appears.

## 10. Stack (decided after approval, 2026-12-04)

- **Base:** the user's Forge template (github.com/sinisimattia/forge): TypeScript NX monorepo, NestJS API, Nuxt web app, Postgres with TypeORM, identity platform, Docker Compose, GitHub Actions, Vitest, Storybook.
- **Real-time:** **Colyseus** game server as an extra app in the monorepo. It handles rooms, join-by-link, reconnection and server-owned timers and state. It shares game rules (scoring, round generation, duel damage) with the API through a shared library.
- **Changes to Forge:**
  - Guest identity: an anonymous nickname plus session that can later be upgraded to a real account.
  - The mandatory second login factor becomes optional.
  - Twitch and Discord sign-in, through the existing OpenID Connect support.
- **Library picks (builder's call):**
  - Search: in-browser playlist search with MiniSearch; channel-catalogue search in Postgres.
  - Jobs: pg-boss for the 30-day refresh.
  - Ratings: Glicko-2 for the ranked rating.
  - Tests: Playwright for multi-browser multiplayer tests.
  - YouTube: the official IFrame API script, and direct calls to the YouTube Data API.
- **Hosting:** one VPS at about **€10/month** (e.g. Hetzner), running everything via Forge's Docker Compose setup: API, web app, Colyseus, Postgres. Redis and multi-server Colyseus are added only if streamer mode outgrows one box.
- **YouTube API quota:** launch on the default free quota. No live search is used; playlist and video reads cost about 1 unit per 50 videos. Requesting more quota (and its compliance audit) only if traffic demands it.

## 11. Left to the builder

- The whole tech stack (front end, back end, real-time transport, database, hosting). This is decided in a separate step after this doc is approved; the user's Forge template (github.com/sinisimattia/forge) is the proposed starting point. The hosting budget, expected traffic and YouTube API quota (including whether a quota increase and its compliance audit go on the launch checklist) are settled in that step.
- Exact scoring falloff curve and duel damage multipliers (via playtesting).
- Visual design and branding (within YouTube's branding requirements).
- Moderation details for reports.
- How placement matches and rating changes are tuned.
