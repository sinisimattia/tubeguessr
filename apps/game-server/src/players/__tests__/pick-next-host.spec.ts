import { pickNextHostSessionId } from '../pickNextHostSessionId';

describe('pickNextHostSessionId', () => {
  it('picks the player with the smallest connectedAt', () => {
    const candidates = [
      { sessionId: 'late', connectedAt: 300 },
      { sessionId: 'oldest', connectedAt: 100 },
      { sessionId: 'middle', connectedAt: 200 },
    ];
    expect(pickNextHostSessionId(candidates)).toBe('oldest');
  });

  it('keeps the earlier entry when connectedAt ties', () => {
    const candidates = [
      { sessionId: 'first', connectedAt: 100 },
      { sessionId: 'second', connectedAt: 100 },
    ];
    expect(pickNextHostSessionId(candidates)).toBe('first');
  });

  it('answers an empty string when nobody is left', () => {
    expect(pickNextHostSessionId([])).toBe('');
  });
});
