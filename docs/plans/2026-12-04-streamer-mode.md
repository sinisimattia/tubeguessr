# Streamer mode — Implementation Plan

> **For agentic workers:** executed inline by the controller, with package work delegated to
> implementer subagents. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** finish Phase 1 with streamer mode: a room setting where the host runs the game for an
audience of up to 300 viewers.

**Architecture:** core gains the setting, the new messages, payload types and a ranking policy.
The game server keeps normal rooms byte-for-byte as they are and adds a streamer path: per-client
`StateView` filtering of the players map, per-viewer reveal and final payloads, a throttled pick
summary, skip, kick with an address bar, and host-departure closing. The webapp adds the setting,
the host and viewer screens, and the new refusals and close reasons.

**Spec:** [RFC-0001 §5.7](../rfcs/0001-tubeguessr-game-design.md) and the
[design](2026-12-04-streamer-mode-design.md) (its "Calls made while writing" bind too).

## Global Constraints

- Node 22 on the host: `eval "$(fnm env)" && fnm use 22`. `command git` (git is aliased).
- Work on `main`; it stays the only branch. Commits end with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Do not regenerate `package-lock.json`; no new dependencies are needed.
- Docker: restart only this project's containers; never prune.
- Normal rooms must not change behaviour: every existing game-server, webapp and e2e test passes
  unchanged (adding `streamerMode: false` to fixtures is the only allowed edit).
- Per-package `STANDARDS.md` rules apply (TSDoc on exports, one exported symbol per file, no
  abbreviations, i18n keys for every user-facing string, explicit return types).
- Values: viewer cap **300** (`maxClients` 301 with the host); streamer thumbnail wait cap
  **5 000 ms** (normal stays 15 000); top list **10** rows; pick summary **top 5** picks, sent at
  most **once per 1 000 ms**.
- No message that every viewer receives may carry one entry per viewer.

## Review Focus

1. A viewer who reconnects mid-round, at a reveal or after the end gets their own payload and
   their own state row again (a new `Client` needs a new `StateView`).
2. The host never receives picks before the reveal, in either visibility.
3. A kicked viewer is not given a reconnection window and cannot rejoin from the same address
   key; the host cannot kick themselves; normal rooms ignore `kick` and `skip`.
4. The host dropping mid-round: the round still ends on its timer and reveals; the room closes
   when the window lapses; a consented host leave closes at once.
5. Ranking ties: competition ranking (1, 1, 3), ordered by score then join time; a viewer outside
   the top 10 sees their own row.

---

### Task 1: Core (`libs/core/src/games`)

**Produces:**
- `GameSettings.streamerMode: boolean`; `defaultGameSettings()` → `false`.
- `GameClientMessage.Skip = 'skip'`, `GameClientMessage.Kick = 'kick'` (payload `KickPayload { sessionId: string }`).
- `GameServerMessage.PickSummary = 'pick:summary'`, `GameServerMessage.ViewerReveal = 'viewer:reveal'`,
  `GameServerMessage.ViewerFinished = 'viewer:finished'`.
- `GameCloseCode` enum: `Kicked = 4601`, `ClosedByHost = 4602` (4000 stays the consented leave).
- Types: `RankedStanding { sessionId; nickname; score; rank }`;
  `Leaderboard { top: RankedStanding[]; own: RankedStanding | null; total: number }`;
  `PickShare { videoId: string | null; channelId: string; count: number }`;
  `PickSummaryPayload { lockedInCount: number; viewerCount: number; picks: PickShare[] }`;
  `ViewerRevealPayload { answer: PlaylistVideoJSON; skipped: boolean; leaderboard: Leaderboard; own: { score: RoundScore; videoId: string | null; channelId: string | null } | null; picks: PickSummaryPayload }`;
  `ViewerFinishedPayload { leaderboard: Leaderboard }`.
- Policies: `rankStandings(entries: { sessionId; nickname; score; joinedAt }[]): RankedStanding[]`
  (score desc, then joinedAt asc; competition ranks) and
  `buildLeaderboard(ranked: RankedStanding[], sessionId: string | null, size = 10): Leaderboard`
  (`own` is the caller's row when present, even inside the top); `summarizePicks(guesses, viewerCount, limit = 5): PickSummaryPayload`
  (group by video, or by channel when `videoId` is null; count desc, ties by first lock-in order).
- Tests in `libs/core/tests/` for all three policies and the default.

### Task 2: Game server (`apps/game-server`)

**Consumes:** Task 1.
- `assertGameSettingsShape` checks `streamerMode` is boolean.
- `PlayerState.spectator: boolean`; `GameRoomState.viewerCount`, `GameRoomState.lockedInCount`
  (numbers, synced to everyone). `players` becomes `@view()`; each client gets a `StateView`:
  normal rooms add every player to every view (keeping today's behaviour); streamer rooms add a
  viewer's own entry to their view and every entry to the host's view. Reassign the view on a
  reconnected `Client`.
- `GameRoom`: `maxClients` 301 in streamer rooms; the creator's seat is the spectator host; no
  host succession in streamer rooms. Instance `onAuth(client, options, context)` derives the
  address key from `context.req` the same way `RoomCreationAdmission` does (share the function;
  `GameRoomServerOptions` gains the trust setting or a `addressKeyOf(request)` function) and refuses
  a barred key with `BarredFromRoomError` (mapped to 4403 in `toRoomRefusal`).
- Kick (streamer, host only, target is a viewer): mark as kicked, bar its key, `client.leave(GameCloseCode.Kicked)`,
  remove at once (no reconnection window).
- Skip (streamer, host only, phase Round): ends the round as skipped: no scoring, reveal sent.
- Start in streamer rooms needs ≥1 connected viewer.
- Host leaves consented, or the reconnection window lapses: `disconnect(GameCloseCode.ClosedByHost)`.
- `RoundController`: spectators are excluded from thumbnail waits, lock-in waits, scoring and
  standings and cannot guess; thumbnail cap comes from options (5 000 ms streamer). In streamer
  rooms: no `GuessLocked`; `lockedInCount` in state; in Live visibility a throttled
  `PickSummary` to locked-in viewers only; reveal = a `ViewerReveal` per viewer (host gets one with
  `own: null`); end = `ViewerFinished` per client; reconnect catch-up sends the per-session
  version. Normal rooms keep every existing message unchanged.
- Tests: room kinds via `@colyseus/testing`, including 300 simulated viewers through a round,
  kick + barred rejoin, skip, both host-departure paths, reconnect catch-up, and the host never
  receiving `PickSummary`.

### Task 3: Webapp (`apps/webapp`)

**Consumes:** Task 1 and Task 2's wire behaviour.
- Types mirror the new payloads; `GameRefusalReason.Barred` (from `BarredFromRoomError`);
  close codes `Kicked` / `ClosedByHost` end the room with a notice and no reconnection attempt.
- `GameSettingsForm`: a "Streamer mode" switch, with a hint.
- Store and `useGame`: `isStreamerRoom`, `viewerCount`, `lockedInCount`, `pickSummary`,
  `viewerReveal`, `viewerStandings` (leaderboard), `endedReason`, verbs `skipRound()` and
  `kickPlayer(sessionId)`.
- Components: a host lobby/round panel (filterable viewer list with kick buttons, viewer count,
  locked-in count, Skip button, no guess input), `PickSummary`, `Leaderboard` (top 10 + own row
  and "#N of M"). Normal rooms render exactly as today. Stories for new components.
- Tests: store/composable for the new messages and close codes; component specs for the new
  components.

### Task 4: End to end and docs

- `e2e/streamer-room.spec.ts`: host creates a streamer room; two viewers join; host sees both,
  kicks one; the kicked one sees the notice and cannot rejoin; a round is played and one skipped;
  the game finishes with the leaderboard; the host leaving closes the room for the viewer.
- Update the compliance and launch checklists where they describe room size, the plans README
  index, and `CHANGELOG`s that exist.
- Full verification: `npx nx run-many -t lint typecheck test` plus the e2e suite against the dev stack.
