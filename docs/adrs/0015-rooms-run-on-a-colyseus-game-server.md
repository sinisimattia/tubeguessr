# ADR-0015: Rooms Run on a Colyseus Game Server

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

tubeguessr's core is real-time multiplayer: rooms joined by link, the same thumbnail for every
player, a server-owned round timer, live lock-in status, reconnection after a dropped connection,
and later 1v1 ranked duels and large streamer rooms (RFC-0001 §5.5–§6). The template ships a
REST API (`apps/backend`) with no real-time transport.

Two options were weighed:

1. **A gateway on top of the existing backend** using a raw socket library. It has fewer moving
   parts and one process, but room lifecycle, reconnection, server-owned state and later
   cross-process scaling would all be written by hand.
2. **A dedicated Colyseus game server**, an authoritative room framework that provides room
   lifecycle, matchmaking primitives, reconnection, and state sync with delta patches. It can
   spread rooms over several processes when streamer mode needs it.

## Decision

Rooms run on **Colyseus**, as a separate NX app: `apps/game-server`.

- Game rules (scoring, speed bonus, round picking, settings validation) live in `libs/core` as pure
  policies, and the game server imports them. Rules are never restated in the game server or the
  webapp (the same principle as ADR-0006).
- The game server is **authoritative**. It picks each round's video, owns every timer, and never
  sends the answer before the reveal (RFC-0001 §5.6).
- The backend remains the owner of Postgres and of YouTube access (ADR-0008). The game server
  reads playlist imports from the backend; it doesn't talk to YouTube or the database directly.
- Phase 1 has no accounts. A player is a nickname within a room. Linking a room session to an
  account is decided when accounts arrive (Phase 3).

## Consequences

### Positive

- Room lifecycle, reconnection and state sync come from the framework rather than custom code.
- One source of game rules, shared by every package through `libs/core`.
- A path to scale streamer rooms (multi-process presence) without a rewrite.

### Negative

- A third deployable app, with its own container, port (2567) and CI targets.
- Two transports in the webapp: REST for the backend, WebSocket for rooms.
- The game server depends on the backend being reachable at room creation.
