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
- **Join** with `{ nickname }`. Up to 20 players. Nicknames are trimmed, cut to 24
  characters and made unique (`Sam`, `Sam 2`); a blank one is refused with
  `InvalidNicknameError`.
- **Host** is the first player to join. When the host leaves, the player who has been here
  longest takes over.
- **`start`** is accepted from the host in the lobby only, and begins the first round.
- **Rounds** are run by `RoundController` (`src/rounds/`), on the room's own clock. A round
  sends its thumbnail and nothing else about the video until `round:reveal`; the timer
  starts once every player has sent `thumbnail:loaded`, or after 15 s; guesses are checked
  against the import and scored with core's rules; `next` (host only) moves on. The message
  protocol is the `GameRoomMessage` (client to server) and `RoundServerMessage` (server to
  client) enums, with payload types in `src/rounds/types/`.

Rooms are private: they are joined by id, never listed.

## Configuration

| Variable               | Meaning                                                             |
| ---------------------- | ------------------------------------------------------------------- |
| `BACKEND_INTERNAL_URL` | Required. Where the backend answers from this server's network.     |
| `PORT`                 | Listening port. Default 2567.                                       |

`GET /health` answers `{"status":"ok"}`; the compose healthcheck reads it.

## Commands

`npx nx test|lint|typecheck|build game-server`, and `npx nx serve game-server` to run it on
the host. `npm run dev:up` runs it with the rest of the stack.

Specs boot a real server with `@colyseus/testing` and an in-memory stand-in for the backend
(`InMemoryPlaylistImportSource`), so no network is needed.
