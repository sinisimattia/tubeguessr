import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GameMode, GuessVisibility } from '@tubeguessr/core/games/enums';
import { defaultGameSettings } from '@tubeguessr/core/games/policies';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
import { GameRefusalReason } from '~/types';

const IMPORT_ID = 'import-1' as PlaylistImportId;
const GONE_IMPORT_ID = 'gone' as PlaylistImportId;

/** What the fake `Client` was asked, and what it answers. */
const calls = vi.hoisted(() => ({
  constructed: [] as string[],
  create: [] as { roomName: string; options: unknown }[],
  joinById: [] as { roomId: string; options: unknown }[],
  failure: null as Error | null,
}));

vi.mock('colyseus.js', () => {
  class Client {
    public constructor(url: string) {
      calls.constructed.push(url);
    }

    public create(roomName: string, options: unknown): Promise<{ roomId: string }> {
      calls.create.push({ roomName, options });
      return calls.failure === null ? Promise.resolve({ roomId: 'room-1' }) : Promise.reject(calls.failure);
    }

    public joinById(roomId: string, options: unknown): Promise<{ roomId: string }> {
      calls.joinById.push({ roomId, options });
      return calls.failure === null ? Promise.resolve({ roomId }) : Promise.reject(calls.failure);
    }
  }
  class MatchMakeError extends Error {
    public constructor(message: string, public readonly code: number) {
      super(message);
    }
  }
  class ServerError extends Error {
    public constructor(public readonly code: number, message: string) {
      super(message);
    }
  }
  return { Client, MatchMakeError, ServerError };
});

// Imported after the mock is registered, which `vi.mock` hoisting guarantees.
const { MatchMakeError, ServerError } = await import('colyseus.js');
const { createGame, joinGame } = await import('../game.fetchers');
const { GameServerRefusal } = await import('../GameServerRefusal');

describe('game fetchers', () => {
  beforeEach(() => {
    calls.constructed.length = 0;
    calls.create.length = 0;
    calls.joinById.length = 0;
    calls.failure = null;
  });

  describe('createGame', () => {
    it('creates the `game` room with the import, the settings and the nickname', async () => {
      const settings = {
        ...defaultGameSettings(),
        mode: GameMode.GuessTheChannel,
        guessVisibility: GuessVisibility.Live,
      };

      const room = await createGame('ws://game.test', IMPORT_ID, settings, 'Ada');

      expect(room.roomId).toBe('room-1');
      expect(calls.constructed).toEqual(['ws://game.test']);
      expect(calls.create).toEqual([
        { roomName: 'game', options: { importId: IMPORT_ID, settings, nickname: 'Ada' } },
      ]);
    });

    it('turns a matchmaker refusal into a GameServerRefusal carrying the reason', async () => {
      calls.failure = new MatchMakeError('PlaylistImportNotFoundError', 4404);

      await expect(createGame('ws://game.test', GONE_IMPORT_ID, defaultGameSettings(), 'Ada'))
        .rejects.toMatchObject({ reason: GameRefusalReason.ImportNotFound });
      await expect(createGame('ws://game.test', GONE_IMPORT_ID, defaultGameSettings(), 'Ada'))
        .rejects.toBeInstanceOf(GameServerRefusal);
    });

    it('turns a refusal raised while joining the new room the same way', async () => {
      calls.failure = new ServerError(4422, 'InvalidNicknameError');

      await expect(createGame('ws://game.test', IMPORT_ID, defaultGameSettings(), ' '))
        .rejects.toMatchObject({ reason: GameRefusalReason.InvalidNickname });
    });

    it('reads a failure with no code as a server that could not be reached', async () => {
      calls.failure = new TypeError('Failed to fetch');

      await expect(createGame('ws://game.test', IMPORT_ID, defaultGameSettings(), 'Ada'))
        .rejects.toMatchObject({ reason: GameRefusalReason.Unavailable });
    });
  });

  describe('joinGame', () => {
    it('joins the room by id with the nickname', async () => {
      const room = await joinGame('ws://game.test', 'room-9', 'Grace');

      expect(room.roomId).toBe('room-9');
      expect(calls.joinById).toEqual([{ roomId: 'room-9', options: { nickname: 'Grace' } }]);
    });

    it('turns a refusal into a GameServerRefusal', async () => {
      calls.failure = new ServerError(4422, 'InvalidNicknameError');

      await expect(joinGame('ws://game.test', 'room-9', ''))
        .rejects.toMatchObject({ reason: GameRefusalReason.InvalidNickname });
    });
  });
});
