# RFC-0001: tubeguessr — Game Design

- **Status:** Accepted (revision 2)
- **Date:** 2026-12-04

The product-level design for tubeguessr: what the game is, who it is for, the rules a round follows, the YouTube constraints it lives under, and the order it is built in. Domain shapes that become executable belong in `libs/core` and in the domain RFCs that follow this one (e.g. RFC-0002); this document does not restate them once they exist.

Revision 1 (video clips + timestamp guessing) was approved and then failed its player spike; revision 2 replaces the round design ([ADR-0014](../adrs/0014-rounds-show-thumbnails-not-the-youtube-player.md)). Items marked *(builder's call)* were filled in during writing, not decided in conversation.

## Context

### 0. What changed in revision 2

Phase 0 tested the official YouTube player. It shows the video title, channel and "More videos" for about 4 s **every time playback starts or jumps** (confirmed in Chromium and desktop Chrome). Nothing inside YouTube's rules hides that:
- No player parameter does it.
- The privacy-enhanced host (youtube-nocookie.com) shows the same overlay.
- Cropping the player or covering it is forbidden.
- Video.js and other player libraries use the same embed underneath.

So **rounds no longer use video**. A round shows the video's **official thumbnail**, and you guess the **video** (or the channel). **Timestamp guessing is dropped.** Random-frame rounds are parked as a future phase (§9): no compliant source of truly random frames exists today. Evidence and alternatives: [ADR-0014](../adrs/0014-rounds-show-thumbnails-not-the-youtube-player.md).

### 1. Intent

tubeguessr is GeoGuessr for YouTube. Instead of being dropped somewhere on a map, you're shown a YouTube video's thumbnail with its title and channel hidden, and you guess which video it is. The fun is the flash of recognition: "I know this one!"

It is a **fun, non-commercial project**. Success means three audiences enjoy it:

1. **Friend groups**: game nights, private rooms shared by link.
2. **Creators and communities**: a streamer builds a playlist from their own channel and hosts a room for viewers.
3. **Public players**: strangers find it, play official playlists and climb a ranked ladder.

### 2. Goals, non-goals, anti-goals

**Goals**
- Anyone can play with a link, no account needed.
- Custom playlists (like GeoGuessr custom maps), official playlists and official modes.
- Private games with fully custom settings.
- Real-time multiplayer where every player gets an identical, fair round.
- Ranked 1v1 duels with a single ELO ladder.

**Non-goals**
- Monetisation of any kind (ads, subscriptions, paid features).
- Heavy social features. "Light social" stops at friends and favourites: no chat system, comments or feeds.
- Video or audio during rounds, timestamp guessing, random frames (see §9, future ideas).

**Anti-goals** (failing these makes the project a failure even if it works)
- **Breaking YouTube's rules.** Revocation of the API key would kill the whole game, so compliance overrides gameplay wishes.
- **Rounds that leak the answer through our own UI.** Title, channel or video ID shown during play. Text that the creator put *inside* their thumbnail is accepted: it makes some rounds easier, and that's fine.
- **Unfair multiplayer.** Players in the same game seeing different thumbnails, or losing time because of a slow connection.
- **Forcing accounts on people who just want to play.**

### 3. Constraints: YouTube rules (checked 2026-12-04)

Sources: YouTube API Services Developer Policies, API Services Terms of Service, Required Minimum Functionality, the embedded-player docs, and the YouTube Terms of Service, as published on 2026-12-04.

| Rule | Consequence for tubeguessr |
|---|---|
| Thumbnails come from the documented API (`snippet.thumbnails`); undocumented endpoints are forbidden ("must not use undocumented APIs") | Rounds use **only** the official thumbnail. YouTube's undocumented auto-frames (`maxres1/2/3.jpg` etc.) are **not** used. |
| YouTube must be identified as the source of content, thumbnails included; attribution must not be obscured | Every round shows a visible "Thumbnail from YouTube" credit with YouTube branding. |
| Audiovisual content must not be downloaded, cached, stored or scraped; no automated access (robots, scrapers) | Thumbnails are shown from YouTube's image servers, **never re-hosted**. No headless browsers, screenshots or stream extraction. |
| The embedded player must not be covered, cropped or blocked, and shows the title on start, pause and end | The player appears **only at the reveal**, where the title showing is fine. It plays as-is, nothing on top. |
| No rewarding users for *viewing* content | Points reward **guessing**, never watching. |
| Unauthenticated API data may be cached for at most **30 days**, then refreshed or deleted | Playlist and video data needs a background refresh within 30 days. Videos that have been deleted, made private or made non-embeddable get dropped. |
| Player viewport at least 200×200 px | Applies to the reveal player. |
| Link to YouTube's ToS; have a privacy policy; show YouTube branding; check each video's "made for kids" status and disable tracking for those | Housekeeping requirements for launch. |
| The YouTube Data API has a daily quota, and live search is very expensive | **No live YouTube search** during play (see §5.3). |

## Decision

### 4. Accounts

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

**Saved playlists are snapshots** *(builder's call, confirmed)*. Creating one imports the videos from a YouTube playlist link and/or adds them one at a time. Later changes on YouTube don't flow in automatically; the creator can press "re-import" to pull them. The 30-day refresh job checks that each video still exists and is embeddable, and refreshes its metadata and thumbnail URLs. If a published playlist drops below 30 videos, it is hidden from community browsing until fixed. Existing links and private games keep working.

**Pasted YouTube playlist links** are fetched once per room and cached, and rate-limited per visitor, to protect the API quota *(builder's call)*.

### 5. Gameplay

#### 5.1 A round (regular mode)

1. **The thumbnail appears.** It's the video's official thumbnail at the best available size, with no title, channel or link, plus the "Thumbnail from YouTube" credit.
2. **Search.** The player types into a YouTube-style search box. Results look like YouTube's: title and channel, but **no thumbnails**, which would give the answer away.
3. **Pick a video and lock in.** The channel credit comes automatically from the picked video's channel.
4. **Reveal.** The answer appears: title, channel and points. The official YouTube player loads the video below it, untouched, for anyone who wants to watch.

```
┌──────────────────────────────────────────────┐
│  ┌────────────────────────────┐   ⏱ 0:27     │
│  │                            │              │
│  │      [ thumbnail ]         │              │
│  │                            │              │
│  └────────────────────────────┘              │
│   Thumbnail from ▶ YouTube                   │
├──────────────────────────────────────────────┤
│  Search:  [ why the sky is▌            ]     │
│   "Why is the sky blue?" — ChannelA          │
│   "Sky colours explained" — ChannelB         │
│                                 [ GUESS ]    │
└──────────────────────────────────────────────┘
 Reveal → ✓ channel  ✓ video  = 5,000 pts   [ ▶ watch on YouTube player ]
```

#### 5.2 Scoring

| Outcome | Points |
|---|---|
| Wrong channel | 0 |
| Right channel, wrong video | 1,000 |
| Right video | 5,000 |

**Speed bonus** (decided 2026-12-04): a correct answer (right video, or right channel in "guess the channel" mode) earns up to **+500** points. The bonus falls linearly from 500 when locking in at 0 s to 0 at the end of the round timer, so a perfect round is worth up to 5,500. It's **always on in ranked**, where it breaks ties, and a game setting in casual games *(builder's call: default on)*. It rewards fast recognition, not viewing, so it's within §3.

#### 5.3 What search searches

- **Default:** only the videos in the game's playlist. Fast, free, no quota.
- **"Channel catalogues" switch** (developer-only, production toggle, not a player setting): when on, search also includes every other upload from the channels in the playlist, as decoys. Catalogues are fetched once and cached (30-day refresh rule applies). Turning it off must not break running or future games; it only shrinks the search pool.
- **Minimum playlist size:** a community playlist needs **at least 30 videos** to be published. Private games and pasted links have no minimum.

#### 5.4 Modes

| Mode | What you guess | Scoring |
|---|---|---|
| **Regular** | the video (via search) | §5.2 |
| **Guess the channel** | channel only | 5,000 if right, 0 if wrong. Unavailable on single-channel playlists. |

#### 5.5 Game settings (chosen when the game is created)

All parameters are set by the game's creator. **Official modes are saved presets** of these settings.

- **Mode:** regular / guess the channel.
- **Playlist:** official, community, or a pasted YouTube playlist link.
- **Number of rounds** (casual games).
- **Round timer** length.
- **Guess visibility:**
  - *End of round:* everyone's guesses are revealed together.
  - *Live:* before you lock in you only see **who** has locked in (✓). Once you lock in, you see everyone else's picks in real time.
- **First-lock-in countdown** (optional): when the first player locks in, everyone else drops to **15 seconds** (adjustable), or keeps their own time if they already have less.
- **Speed bonus:** on / off (default on), see §5.2.

**Playing again** *(decided 2026-12-06)*: when a game ends, the host can play again in the same room: same link, playlist, settings and players, scores back to zero, back in the lobby so others can join before the host starts. The new game picks videos the room hasn't played yet first. Final standings rank tied players equally.

#### 5.6 Fairness rules (multiplayer)

- The server picks each round's **video** once. Every player in the game gets the same thumbnail.
- The round timer starts **only once every player's thumbnail has loaded**, so slow connections cost nobody time. (In streamer mode this wait is capped, see §5.7.)
- **The video ID never appears in our UI or round state during a round** *(builder's call)*. The server sends only the thumbnail URL. That URL contains the video ID, which can't be avoided without re-hosting, and re-hosting is forbidden by §3. The client draws the image on a `<canvas>` rather than an `<img>`, so "copy image address" doesn't reveal it. The answer is sent only at the reveal. Anything visible only through developer tools counts as cheating (§6.1).

#### 5.7 Room size and streamer mode

- **Normal rooms:** up to **~20 players**. All the rules above apply as written.
- **Streamer mode** (a room setting, for creators hosting their audience):
  - The **host spectates and controls** the game (starts rounds, skips, kicks) and doesn't play.
  - Room size goes well beyond 20: **300 viewers** plus the host, in one room on one game-server process.
  - The round timer waits **at most 5 seconds** for slow loaders, then starts anyway. A player whose thumbnail is late keeps the same deadline as everyone else.
  - **Live guesses show as a summary**, for example the most-picked videos with percentages, instead of one entry per player. Only viewers who have locked in see it, and only when guess visibility is Live. **The host's screen never shows picks before the reveal**, because the audience is watching it.
  - Reveal and scoreboard show the **top 10** plus your own position, not the full list. Ties share a rank.
  - **Skip** ends the current round at once and goes to its reveal; nobody scores it, and it counts as one of the game's rounds.
  - **Kick** removes a viewer at once and **bars their address from that room** for as long as it lasts. Others on the same network are barred with them.
  - **If the host drops,** the game carries on to the next reveal and waits there. If the host is not back within the reconnection window, or leaves on purpose, the room closes. A viewer never becomes host.
  - Skip and kick exist only in streamer rooms. The design and the remaining calls are in [the streamer mode design](../plans/2026-12-04-streamer-mode-design.md).

### 6. Ranked duels

- **Format:** 1v1, like GeoGuessr duels.
- **Health:** both players start at **6,000 HP**.
- **Damage:** each round, the gap between the two scores is dealt as damage to the lower scorer.
- **Multiplier:** damage multiplier grows each round (e.g. ×1, ×1, ×1.5, ×2, ×2.5…), so matches end in about **5–8 rounds**. Exact progression to be tuned.
- **Win:** first player to 0 HP loses (knockout, not a fixed best-of-N).
- **Tiebreak:** the speed bonus (§5.2) is always on in ranked, so two correct guesses still deal damage to the slower player. If both score exactly the same, no damage is dealt that round.
- **Fixed ranked preset**, so ratings are comparable: regular mode, 30 s timer *(builder's call; was 60 s with video)*, live guesses, first-lock-in countdown on.
- **Content:** **one big official pool** that mixes all of YouTube, and **one single ELO ladder**. Category playlists (gaming, music, science…) are official but **casual only**.
- **ELO:** Glicko-2 rating (§10). A few placement matches set a player's starting rating. Leaving mid-match counts as a loss.

```
 YOU  ██████████████░░░░  4,000      RIVAL  ████████░░░░░░░░░░  2,000
                     Round 4 · damage ×1.5
```

#### 6.1 Cheating

Anything the browser loads can be found with developer tools, and the thumbnail can be reverse-image-searched. **Cheating can't be fully prevented, and that is accepted.** Ranked stays, with after-the-fact handling:

- **Player reports** after a duel.
- **Automatic flags** on suspicious patterns, such as correct guesses locked in implausibly fast, round after round.
- **Review and rating reset** for confirmed cheaters, plus a ranked ban.

Casual and private games get no anti-cheat; friends police themselves.

### 7. Approaches considered (build order)

1. **Private rooms first — CHOSEN.** Your friends can play from the first milestone. Streamers can use pasted playlists before accounts exist. Solo is just a one-person room. The hardest part, multiplayer sync, is solved first and reused by ranked.
2. **Solo first, then multiplayer.** A faster first playable, but syncing gets added afterwards on top of a game built without it, which usually means rewriting the round logic. Friends and creators wait longer.
3. **Accounts and playlists first.** A solid community base, but nobody can play for a long time.

### 8. Development phases

0. **Player spike — DONE (FAIL → revision 2).** See §0 and [ADR-0014](../adrs/0014-rounds-show-thumbnails-not-the-youtube-player.md). Thumbnail rounds don't depend on the player, so no further spike is needed. The reveal player plays normally, where the title showing is fine.
1. **Private rooms.** Shareable link, guest nicknames, pasted YouTube playlist link, all game settings in §5.5, both modes, fairness rules (§5.6), live / end-of-round reveal, scoring, the reveal player, normal rooms up to ~20 players. Streamer mode (§5.7) can follow at the end of this phase or in Phase 2.
2. **Official playlists and modes.** Curated playlists, official presets, the 30-day refresh job, the channel-catalogues switch.
3. **Accounts and community.** Sign-up; creating, saving and publishing playlists (≥30 videos); favourites; reports; friends; stats.
4. **Ranked duels.** Matchmaking, health-bar duels, Glicko-2, placement matches, leaderboards, cheat reports and flags (§6.1).

**Later phases:**

5. **A dedicated solo experience** (from approach 2). Personal bests per playlist, solo progression, and a polished flow for people who just want to play alone.
6. **A community playlist hub** (from approach 3). Discovery and search, featured and trending playlists, creator profiles and tools that make it easy for streamers to build playlists from their own channel.
7. **Random-frame rounds** (parked, §9). Only once a compliant frame source exists.

### 9. Future ideas (parked)

- **Random-frame rounds, with timestamp guessing.** Show a truly random frame from inside the video, the same for every player, and guess the video *and* the moment. Every source checked on 2026-12-04 is blocked:
  - The YouTube player shows the title on every start and jump.
  - YouTube's auto-frames are undocumented. Testing on Tears of Steel placed two of them at 53.8% and 75.8% of the runtime, so they aren't random either.
  - Headless-browser screenshots, stream extraction and re-hosting are scraping or automated access, which the rules forbid.

  Revisit if YouTube documents frame access, or with **creator-uploaded videos**: creators upload their own files, the server extracts random frames, and the timestamp guess comes back for those playlists.
- **"Guess the moment" with the video shown openly.** Title visible, guess the timestamp. Compliant today, but not the fun you want, so not planned.
- **Audio-only mode.** Dropped to comply with YouTube's rules.

## Consequences

### Positive

- Rounds need no video player, so they leak nothing through YouTube's own UI and cost no bandwidth: thumbnails load from YouTube's image servers.
- Every YouTube playlist works from day one — no uploads, no content cold start.
- Private rooms first means friends and streamers can play long before accounts or ranked exist.

### Negative

- Recognition from a thumbnail is easier than from a random frame, and creator-made thumbnails often carry title text.
- Timestamp guessing — the "distance in seconds" idea — is parked until a compliant source of random frames exists (§9).
- Cheating through developer tools or reverse image search cannot be prevented; ranked relies on after-the-fact detection (§6.1).

## Appendix

### 10. Stack (decided 2026-12-04)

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
  - YouTube: direct calls to the YouTube Data API, plus the official IFrame API at the reveal only.
- **Hosting:** one VPS at about **€10/month** (e.g. Hetzner), running everything via Forge's Docker Compose setup: API, web app, Colyseus, Postgres. Redis and multi-server Colyseus are added only if streamer mode outgrows one box. Thumbnails load from YouTube's servers, so they cost us no bandwidth.
- **Node:** Forge requires Node 22; the development Mac runs Node 26, so use a version manager (e.g. fnm) before Phase 1.
- **YouTube API quota:** launch on the default free quota. No live search is used; playlist and video reads cost about 1 unit per 50 videos. Requesting more quota (and its compliance audit) only if traffic demands it.

### 11. Left to the builder

- Exact duel damage multipliers and timer lengths (via playtesting).
- Visual design and branding (within YouTube's branding requirements).
- Moderation details for reports.
- How placement matches and rating changes are tuned.
