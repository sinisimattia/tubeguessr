import {
  GameClientMessage,
  GameCloseCode,
  GameMode,
  GameServerMessage,
  GuessRejectionReason,
  GuessVisibility,
  RoomPhase,
} from '@tubeguessr/core/games/enums';

describe('games enums', () => {
  it('GameMode values', () => {
    expect(GameMode.Regular).toBe('regular');
    expect(GameMode.GuessTheChannel).toBe('guess_the_channel');
  });

  it('GuessVisibility values', () => {
    expect(GuessVisibility.EndOfRound).toBe('end_of_round');
    expect(GuessVisibility.Live).toBe('live');
  });

  it('RoomPhase values', () => {
    expect(RoomPhase.Lobby).toBe('lobby');
    expect(RoomPhase.Round).toBe('round');
    expect(RoomPhase.Reveal).toBe('reveal');
    expect(RoomPhase.Finished).toBe('finished');
  });

  // The room protocol's strings are what both ends of a game put on the wire, so they are
  // pinned as literals: a rename here is a protocol change, not a refactor.
  it('GameServerMessage values', () => {
    expect(Object.values(GameServerMessage)).toEqual([
      'round:start',
      'round:timer',
      'guess:locked',
      'guess:rejected',
      'round:reveal',
      'game:finished',
      'pick:summary',
      'viewer:reveal',
      'viewer:finished',
      'game:restarted',
    ]);
  });

  it('GameClientMessage values', () => {
    expect(Object.values(GameClientMessage)).toEqual([
      'start',
      'thumbnail:loaded',
      'guess',
      'next',
      'skip',
      'kick',
      'play-again',
    ]);
  });

  it('GameCloseCode values', () => {
    expect(GameCloseCode.Kicked).toBe(4601);
    expect(GameCloseCode.ClosedByHost).toBe(4602);
  });

  it('GuessRejectionReason values', () => {
    expect(Object.values(GuessRejectionReason)).toEqual([
      'invalid_guess',
      'unknown_video',
      'unknown_channel',
    ]);
  });
});
