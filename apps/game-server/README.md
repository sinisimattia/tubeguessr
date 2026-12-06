# game-server

The Colyseus server that runs tubeguessr's rooms (ADR-0015). It is authoritative: the
server owns room state, and game rules come from `@tubeguessr/core`, never from here.

## What it does today

One room type, `game`: the lobby (create, join, leave, nicknames, host migration) and the
round loop, from `start` to `game:finished`.

- **Create** with `{ importId, settings, nickname }`. The room reads the import from the
  backend (`GET {BACKEND_INTERNAL_URL}/playlist-imports/:importId`) and checks the settings
  with core's `validateGameSettings`. A refusal reaches the client as an error whose message
  is the domain error's name (`PlaylistImportNotFoundError`, `InvalidGameSettingsError`,
  `NotEnoughVideosError`, `ChannelModeNeedsSeveralChannelsError`,
  `PlaylistImportSourceUnavailableError`), with a numeric code that groups them: 4404 not
  found, 4422 refused, 4503 backend unavailable.
- **Join** with `{ nickname }`. Up to 20 players (300 viewers in a streamer room, below). Nicknames are trimmed, cut to 24
  characters and made unique (`Sam`, `Sam 2`); a blank one is refused with
  `InvalidNicknameError`.
- **Host** is the first player to join. When the host leaves, the player who has been here
  longest takes over.
- **Reconnection.** A player who leaves on purpose is removed at once. One whose connection
  drops (a reload, a phone switching apps) keeps their seat, score and host role for 20 s
  (`allowReconnection`), shown as `connected: false` in the state; rounds do not wait on them
  meanwhile. Coming back with the room's reconnection token, they are sent what a mid-round
  joiner gets plus their own lock-in (and, in Live visibility, the picks they had seen), or
  the reveal or final standings they missed. Never anything about the answer early.
- **Final standings** come ranked: tied scores share a rank (1, 1, 3), listed by who joined
  first.
- **`play-again`** (host, once the game is over) sends the room back to its lobby with the
  same playlist, settings and players, every score at zero, and broadcasts
  `game:restarted`. The next game picks the videos the room has not played yet first; once
  all have been played, only the game just finished counts as played. The host then starts
  it as usual. Streamer rooms work the same way, kick bars included.
- **`start`** is accepted from the host in the lobby only, and begins the first round.
- **Rounds** are run by `RoundController` (`src/rounds/`), on the room's own clock. A round
  sends its thumbnail and nothing else about the video until `round:reveal`; the timer
  starts once every player has sent `thumbnail:loaded`, or after 15 s; guesses are checked
  against the import and scored with core's rules; `next` (host only) moves on. The message
  protocol is core's: the `GameClientMessage` and `GameServerMessage` enums and their payload
  types, in `@tubeguessr/core/games/enums` and `@tubeguessr/core/games/types`.

Rooms are private: they are joined by id, never listed.

### Streamer rooms

A room created with `settings.streamerMode: true` is a streamer room (RFC-0001 §5.7). The rules
above hold, with these differences:

- **The creator hosts and spectates** (`spectator: true` on their seat): they never guess, score
  or appear in standings, and the round waits only on viewers. Up to **300 viewers** plus the
  host. No viewer ever becomes host.
- **Each client sees only what is theirs.** The `players` map is filtered per client with a
  `StateView`: a viewer's state holds only their own seat, the host's holds every seat.
  `viewerCount` (viewers whose connection is open) and `lockedInCount` in the room state are
  shared by all.
- **Messages per viewer, never per room.** No `guess:locked`. In Live visibility, a viewer who
  has locked in gets `pick:summary` (the five most-picked answers), at most once a second
  (a lock-in inside that second is included when it ends); the
  host never gets picks before the reveal, because the stream is public. Each client gets its
  own `viewer:reveal` and `viewer:finished` (top 10 plus its own row and rank) instead of
  `round:reveal` and `game:finished`.
- **The thumbnail wait** is capped at 5 s instead of 15 s.
- **`start`** needs at least one connected viewer. **`skip`** (host, during a round) ends the
  round unscored and reveals it. **`kick`** `{ sessionId }` (host, on a viewer) closes that
  viewer's connection with `4601`, gives them no reconnection window, and bars their address
  from the room: a later join from it is refused with `4403` `BarredFromRoomError`, at
  matchmaking, before a seat is reserved. A viewer kicked while dropped loses the seat held for
  them at once. The address is read in the static `onAuth`, the same way room creation reads
  it, so a wrong
  `TRUST_PROXY` would bar everyone behind the proxy at once.
- **When the host leaves on purpose**, or drops and is not back within the reconnection
  window, the room closes for everyone with `4602`. Until then the game goes on to the next
  reveal and waits there.

Normal rooms ignore `skip` and `kick`.

**Creating rooms is limited per address**: 20 an hour by default, counted in memory in a
sliding window (`src/admission/`). Past it, `create` is refused with `4429`
`TooManyRoomsError`; joining is never limited here. The limit sits in the room's static
`onAuth`, the one hook that sees the HTTP matchmaking request, and the request's route tells
a creation from a join. The address comes from the socket, or through `TRUST_PROXY` from
`X-Forwarded-For`, read the same way the backend reads it (an IPv6 `/64` is one address).
Several game server processes would each count on their own.

## Configuration

| Variable               | Meaning                                                             |
| ---------------------- | ------------------------------------------------------------------- |
| `BACKEND_INTERNAL_URL` | Required. Where the backend answers from this server's network.     |
| `PORT`                 | Listening port. Default 2567.                                       |
| `ROOM_CREATION_LIMIT`  | Rooms one address may create per window. Default 20.                |
| `ROOM_CREATION_WINDOW_MINUTES` | The window, in minutes. Default 60.                         |
| `TRUST_PROXY`          | Which proxies may name the client. Same values as the backend's; unset trusts none. |

`GET /health` answers `{"status":"ok"}`; the compose healthcheck reads it.

## Commands

`npx nx test|lint|typecheck|build game-server`, and `npx nx serve game-server` to run it on
the host. `npm run dev:up` runs it with the rest of the stack.

Specs boot a real server with `@colyseus/testing` and an in-memory stand-in for the backend
(`InMemoryPlaylistImportSource`), so no network is needed.
