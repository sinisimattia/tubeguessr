# RFC-0002: Game and Playlist Domains

- **Status:** Proposed
- **Date:** 2026-12-04

The entity, enum and rule shapes for the two domains Phase 1 (private rooms) adds to `libs/core`: `playlists` (an imported YouTube playlist) and `games` (settings, guesses, answers and scores). Until the code exists, this document is authoritative for these shapes; once it does, `libs/core` is, and this document stops restating them (see `docs/rfcs/README.md`). The product rules behind them are in [RFC-0001](0001-tubeguessr-game-design.md) (revision 2, §5); the constraints that shape them are in [ADR-0014](../adrs/0014-rounds-show-thumbnails-not-the-youtube-player.md) and [ADR-0015](../adrs/0015-rooms-run-on-a-colyseus-game-server.md).

## Context

Phase 1 lets friends open a room link, paste a YouTube playlist, choose settings and play thumbnail rounds together. Three packages need the same vocabulary:

- The backend imports a playlist from YouTube, caches it, and serves it to guests.
- The game server (ADR-0015) picks rounds, owns timers, and scores guesses.
- The webapp shows a round, collects a guess and renders the reveal.

If each defines its own idea of a "guess" or a "game mode", the rules drift. The domain lives in `libs/core`, rules are pure policies there (ADR-0015), and enums are never written as inline string literals (`docs/standards/data-conventions.md`). This RFC fixes the shapes before any of that code is written.

YouTube's rules bind the data: thumbnails come from the documented API and are never re-hosted, and cached API data expires after 30 days (RFC-0001 §3).

## Decision

### 1. `playlists` domain

A **playlist import** is a snapshot of one YouTube playlist, fetched once through the backend and cached. The game server reads it from the backend; it never talks to YouTube (ADR-0015).

**`PlaylistImport`**

| Field | Type | Meaning |
|---|---|---|
| `id` | `PlaylistImportId` | Identifier of this import. Opaque to clients. |
| `sourcePlaylistId` | `string` | The YouTube playlist ID the import came from. |
| `createdAt` | `Date` | When the import was fetched (UTC). |
| `expiresAt` | `Date` | `createdAt` + 30 days (UTC). |
| `videos` | `PlaylistVideo[]` | The playable videos only. |

**`PlaylistVideo`**

| Field | Type | Meaning |
|---|---|---|
| `videoId` | `string` | YouTube video ID. |
| `title` | `string` | Video title. Hidden until the reveal. |
| `channelId` | `string` | YouTube channel ID. |
| `channelTitle` | `string` | Channel name. Hidden until the reveal. |
| `thumbnailUrl` | `string` | The largest official thumbnail from `snippet.thumbnails`, on YouTube's image servers. |
| `madeForKids` | `boolean` | YouTube's "made for kids" flag. The reveal player uses the privacy-enhanced host when true. |

Rules:

- **Only playable videos are stored.** Private, deleted and non-embeddable videos are dropped at import (RFC-0001 §3).
- **An import has at least one video.** An import that would be empty is an error, not an empty import.
- **Distinct channels** are derivable from `videos`. Guess-the-channel mode needs at least two.
- **30-day expiry.** `expiresAt` is `createdAt` plus 30 days. After it, the import reads as not found. This is YouTube's cap on caching unauthenticated API data (RFC-0001 §3), not a tuning choice.
- **Thumbnails are never re-hosted or cached.** `thumbnailUrl` points at YouTube.
- **Guests can read imports.** Imports hold only public YouTube metadata, so the two import routes are public by design. The backend notes this where the routes are declared.

### 2. `games` domain

#### 2.1 Enums

Each enum is its own file in `libs/core/src/games/enums`, and every consumer uses the enum rather than the literal.

**`GameMode`** (RFC-0001 §5.4)

| Member | Value | What the player guesses |
|---|---|---|
| `Regular` | `'regular'` | The video, picked through search. |
| `GuessTheChannel` | `'guess_the_channel'` | The channel only. Unavailable on single-channel playlists. |

**`GuessVisibility`** (RFC-0001 §5.5)

| Member | Value | Meaning |
|---|---|---|
| `EndOfRound` | `'end_of_round'` | Everyone's guesses are revealed together. |
| `Live` | `'live'` | Before locking in, a player sees only who has locked in. After locking in, they see everyone's picks as they arrive. |

**`RoomPhase`**

The game server and the webapp both branch on where a room is in its life, so the phase is an enum rather than a status string (`docs/standards/data-conventions.md`).

| Member | Value | Meaning |
|---|---|---|
| `Lobby` | `'lobby'` | Players are joining and the host is choosing settings. No round has started. |
| `Round` | `'round'` | A thumbnail is showing, the timer is running and guesses are being accepted. |
| `Reveal` | `'reveal'` | The answer, points and the reveal player are showing. No guesses are accepted. |
| `Finished` | `'finished'` | The last reveal is done and the final scoreboard is showing. |

A room moves `Lobby` → `Round` → `Reveal`, back to `Round` for each remaining round, and from the last `Reveal` to `Finished`.

#### 2.2 `GameSettings`

Chosen by the host before the game starts (RFC-0001 §5.5). The playlist is not a setting: it is the import the room was created from.

| Field | Type | Meaning |
|---|---|---|
| `mode` | `GameMode` | What is guessed. |
| `roundCount` | `number` | Rounds in the game. |
| `roundTimerSeconds` | `number` | Length of each round's timer. |
| `guessVisibility` | `GuessVisibility` | When guesses become visible. |
| `firstLockInCountdownEnabled` | `boolean` | Whether the first lock-in shortens everyone else's time. |
| `firstLockInCountdownSeconds` | `number` | What remains for others after the first lock-in, or less if they already have less. |
| `speedBonusEnabled` | `boolean` | Whether correct answers earn a speed bonus. |

**Bounds** (all values are integers):

| Field | Minimum | Maximum |
|---|---|---|
| `roundCount` | 1 | 20 |
| `roundTimerSeconds` | 10 | 120 |
| `firstLockInCountdownSeconds` | 5 | 60 |

**Defaults:**

| Field | Default |
|---|---|
| `mode` | `Regular` |
| `roundCount` | 5 |
| `roundTimerSeconds` | 30 |
| `guessVisibility` | `EndOfRound` |
| `firstLockInCountdownEnabled` | `false` |
| `firstLockInCountdownSeconds` | 15 |
| `speedBonusEnabled` | `true` |

**Validation against the playlist.** Settings are valid for a playlist only when:

- every bound above holds;
- the playlist has at least `roundCount` videos (otherwise "not enough videos");
- in `GuessTheChannel` mode, the playlist has at least two distinct channels.

**Room size** is at most 20 players (RFC-0001 §5.7). Streamer mode is out of scope.

#### 2.3 Round shapes

| Shape | Fields | Meaning |
|---|---|---|
| `RoundGuess` | `videoId: string \| null`, `channelId: string`, `lockedInAfterMs: number` | A locked-in guess. `videoId` is `null` in `GuessTheChannel` mode. `lockedInAfterMs` is measured by the server from when the round's timer started. |
| `RoundAnswer` | `videoId: string`, `channelId: string` | What the round's video is. Sent to clients only at the reveal. |
| `RoundScore` | `basePoints: number`, `speedBonus: number`, `total: number`, `channelCorrect: boolean`, `videoCorrect: boolean` | The result of scoring a guess against the answer. |

A player who never locked in has no `RoundGuess` and scores zero.

#### 2.4 Scoring (RFC-0001 §5.2)

| Outcome | Base points |
|---|---|
| Wrong channel | 0 |
| Right channel, wrong video (`Regular`) | 1,000 |
| Right video (`Regular`) | 5,000 |
| Right channel (`GuessTheChannel`) | 5,000 |
| Wrong channel (`GuessTheChannel`) | 0 |

**Speed bonus.** A correct answer (right video in `Regular`, right channel in `GuessTheChannel`) earns `round(500 × (1 − lockedInAfterMs / roundDurationMs))`, clamped to 0–500. It is zero when the setting is off, and a "right channel, wrong video" answer earns none. A perfect `Regular` round is worth 5,500.

#### 2.5 How a guess's channel is determined

The client never gets to say which channel a video belongs to.

- **`Regular` mode.** The server derives the guess's channel from the import's record of the picked video. Any `channelId` the client sends is ignored. A `videoId` that is not in the import is rejected.
- **`GuessTheChannel` mode.** The client sends a `channelId`, and the server checks it against the import's set of channels. An unknown channel is rejected with the reason `unknown_channel`.

In both modes the first lock-in counts: a repeated guess, or one that arrives after the deadline, is ignored.

#### 2.6 Where the rules live

Scoring, the speed bonus, round picking, settings validation and the first-lock-in countdown are pure policies in `libs/core`; the game server and the webapp import them and restate none of them (ADR-0015). Modules are named here and not linked, because they do not exist yet: `games` (enums, settings, guess/answer/score shapes, policies, errors) and `playlists` (entities, the import service contract, link parsing, conformance suite).

### 3. Non-goals

- **Accounts.** A player is a nickname within a room (ADR-0015); nothing here links to a user.
- **Ranked play.** No ratings, damage or health; private games never affect ELO.
- **Streamer mode.** No host-spectator role, no summary reveals, no rooms beyond 20 players.
- **Saved playlists.** An import is a throwaway snapshot with a 30-day life. Naming, saving, publishing and re-importing are Phase 3.

## Consequences

### Positive

- Backend, game server and webapp share one vocabulary, and enums keep status and mode literals out of every package.
- The channel of a guess comes from data the server already trusts, so a client cannot claim credit for a channel it did not pick.
- The 30-day expiry is part of the shape, so the cache rule cannot be forgotten by a later feature.

### Negative

- Imports are snapshots: a playlist edited on YouTube is not reflected until it is imported again.
- Dropping unplayable videos at import means a room can be refused when too few remain for the chosen round count.
- The bounds and defaults here are first guesses; changing one later is an edit to this RFC, `libs/core` and its tests together.
