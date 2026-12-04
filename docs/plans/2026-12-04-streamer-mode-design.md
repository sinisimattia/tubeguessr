# Streamer mode — design

**Spec:** [RFC-0001 §5.7](../rfcs/0001-tubeguessr-game-design.md). This document records the
decisions §5.7 left open and how the build answers them; the rules it settles are written back
into §5.7 itself, which stays the authority (ADR-0001).

## Why

Streamer mode is the last part of Phase 1 (RFC §8). The owner wants Phase 1 complete before
the first deployment, so a creator can host their audience from launch day.

## Goals

- A room setting, chosen at creation, that turns a room into a streamer room.
- The host (the creator) watches and runs the game: starts it, skips a round, kicks a viewer.
  The host never plays, scores or appears in standings.
- Up to **300 viewers** in one room, on one game-server process.
- The round timer waits at most **5 seconds** for slow thumbnails (normal rooms: 15 s).
- Live guesses as a summary; reveal and scoreboard as the top 10 plus your own position.

## Non-goals

- Spreading one room over several processes (ADR-0015 leaves that path open for later).
- Skip and kick in normal rooms. Normal rooms do not change at all.
- Moderation beyond kick: no mute, no chat, no report.

## Anti-goals

- A streamer room that is slower or heavier per viewer as it grows: no message that every
  viewer receives may carry one entry per viewer.
- Leaking the answer earlier than a normal room does (RFC §5.6 holds unchanged).

## Decisions (owner, 2026-12-04)

| Question | Decision |
|---|---|
| Room cap | 300 viewers, plus the host |
| Skip | Host only, during a round: ends it now and goes to the reveal. Nobody scores that round |
| Kick | Host only. The kicked viewer is removed at once and **barred from that room by address** (the same address key the room-creation limit uses, so an IPv6 /64 counts as one address). Barring can catch others on the same network; accepted |
| Streamer drops | Keeps the host seat for the reconnection window. If they do not come back, the room closes for everyone. No viewer ever becomes host |
| Streamer leaves on purpose | The room closes for everyone at once |
| Scope | Kick and skip exist only in streamer rooms |

## Approaches considered

1. **Per-viewer filtering — chosen.** The room's synced state stays the single source for each
   client's own row; Colyseus 0.16 `StateView` sends each viewer only their own player entry and
   sends the host every entry (needed to find and kick someone). Shared views (top 10, ranks,
   live pick summary) travel as messages. Normal rooms keep sending every entry to everyone.
   Costs two code paths on the server, covered by tests for both room kinds.
2. **Summaries only.** Take players out of synced state in streamer rooms and send everything as
   messages. Simpler on paper, but the host's player list, each viewer's own row and the catch-up
   after a reconnection would all need hand-built messages that state sync already provides.
3. **Sync everything, cap at ~60.** Least work, but does not deliver "well beyond 20".

## How it is built

**Core (`libs/core/src/games`)**
- `GameSettings` gains `streamerMode: boolean` (default `false`); validation unchanged otherwise.
- New payload types for the streamer room's messages: a live pick summary, a per-viewer reveal
  and a per-viewer final standing. Each carries the top 10 and the recipient's own row and rank,
  never the full list.
- New client messages for skip and kick, and a refusal reason for "barred from this room".
- Ranking (sort by score, ties share a rank) is a pure policy, so both apps use one definition.

**Game server**
- Streamer rooms: `maxClients` 301; the host's seat is marked as a spectator and excluded from
  thumbnail waits, lock-in counts, scoring and standings.
- `StateView` per client in streamer rooms: own player entry for viewers, all entries for the host.
  A `lockedInCount` / `playerCount` pair in room state gives everyone the "who has locked in" signal.
- Live visibility: instead of one `GuessLocked` per player, the server sends a pick summary (top
  picked videos with shares, plus counts) at most once a second, to the host and to viewers who
  have locked in, matching §5.5's rule that you see picks only after locking in.
- Reveal and game end: each viewer gets a payload built for them (top 10 + own row + rank); the
  host gets the top 10 and the pick summary.
- Kick: closes the viewer's connection with a dedicated close code, removes them without a
  reconnection window, and records their address key; joins from a recorded key are refused.
- Host drop / leave: as decided above; the room closes with a close code the webapp explains.

**Webapp**
- Create form: a "Streamer mode" switch.
- Host screens: lobby with viewer count and a searchable list with kick buttons; during a round
  the thumbnail, timer, locked-in count, live summary and a Skip button, no guess input.
- Viewer screens: own nickname and the viewer count in the lobby; during a round the usual guess
  UI plus the summary; reveal and final screen show top 10 and "you are #N of M".
- New refusal and close messages: kicked, barred, room closed by the streamer.

**Tests**
- Core: ranking and settings validation.
- Game server: both room kinds through `@colyseus/testing`, including a full streamer room
  (many simulated viewers), kick + barred rejoin, skip, and both host-departure paths.
- Webapp: component and composable tests for the new screens and messages.
- E2E: one streamer game in Playwright: host plus two viewers, a kick, a barred rejoin, a skip,
  a finished game.

## Calls made while writing (correct any)

- **The streamer's screen is public.** The audience watches the stream, so the host's screen
  never shows picks before the reveal, in either visibility setting: during a round it shows the
  thumbnail, timer, and "N of M locked in". The pick summary goes only to viewers who have locked
  in, and only when the room's guess visibility is Live; with End of round, nobody sees picks
  until the reveal (as in normal rooms).
- **The host is the creator.** Colyseus creates the room and seats the creator in one step, and
  the room is private (joined by link), so the first seat is always the creator's.
- **Host away mid-game:** the game does not pause. A running round ends on its timer (or when
  every viewer has locked in) and shows its reveal; the game then waits on the reveal for the
  host's "next", as normal rooms wait on theirs. If the host does not return within the
  reconnection window, the room closes.
- **Skip** works from the moment a round starts (thumbnail wait included) until its reveal. A
  skipped round counts as one of the game's rounds; there is no replay.
- **Start** needs at least one connected viewer.
- **Every other setting applies as in normal rooms,** counting viewers only: both modes, first
  lock-in countdown, speed bonus, and the round ending early once every connected viewer has
  locked in. (Ranked play is Phase 4 and does not exist yet.)
- **Barred addresses** live in the room's memory and go when the room closes. The host cannot be
  kicked. A kicked viewer's seat is freed at once. Barring is only as accurate as `TRUST_PROXY`:
  behind a proxy that is not trusted, every viewer shares one address, and one kick would bar
  everyone; the launch checklist already requires `TRUST_PROXY` to match the proxy.
- **Top 10** is cut at 10 rows, ordered by score, then by join time. Tied players share a rank
  number. A viewer outside those rows sees their own row and rank under the list.
- **The host receives every player entry** (300 at most); no server-side pagination. The webapp
  filters the list locally. The many-viewers test checks behaviour with 300 simulated clients,
  not timings.

## Left to the builder

Exact payload field names, the summary's "top picked videos" count (suggested: 5), the close
codes' numbers, and component boundaries, following each package's `STANDARDS.md`.
