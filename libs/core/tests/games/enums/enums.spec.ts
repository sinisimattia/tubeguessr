import {
  GameMode,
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
});
