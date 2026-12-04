import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useGameStore } from '~/stores/game';
import type { GameRoom } from '~/types';

/** The two things the store asks of a room. */
function fakeRoom(roomId: string): { room: GameRoom; leave: ReturnType<typeof vi.fn> } {
  const leave = vi.fn().mockResolvedValue(1000);
  return { room: { roomId, leave } as unknown as GameRoom, leave };
}

describe('game store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('starts with no room', () => {
    const store = useGameStore();

    expect(store.room).toBeNull();
    expect(store.roomId).toBeNull();
    expect(store.nickname).toBeNull();
  });

  it('holds the room it was handed, with the nickname it was joined under', () => {
    const store = useGameStore();
    const { room } = fakeRoom('room-1');

    store.adoptRoom(room, 'Ada');

    expect(store.room).toBe(room);
    expect(store.roomId).toBe('room-1');
    expect(store.nickname).toBe('Ada');
  });

  it('leaves the room it held before taking another', () => {
    const store = useGameStore();
    const first = fakeRoom('room-1');
    const second = fakeRoom('room-2');
    store.adoptRoom(first.room, 'Ada');

    store.adoptRoom(second.room, 'Ada');

    expect(first.leave).toHaveBeenCalledTimes(1);
    expect(second.leave).not.toHaveBeenCalled();
    expect(store.roomId).toBe('room-2');
  });

  it('does not leave a room it is handed again', () => {
    const store = useGameStore();
    const { room, leave } = fakeRoom('room-1');
    store.adoptRoom(room, 'Ada');

    store.adoptRoom(room, 'Ada');

    expect(leave).not.toHaveBeenCalled();
  });

  it('leaves and forgets on request', async () => {
    const store = useGameStore();
    const { room, leave } = fakeRoom('room-1');
    store.adoptRoom(room, 'Ada');

    await store.leave();

    expect(leave).toHaveBeenCalledTimes(1);
    expect(store.room).toBeNull();
    expect(store.roomId).toBeNull();
    expect(store.nickname).toBeNull();
  });

  it('leaving with no room is a no-op', async () => {
    await expect(useGameStore().leave()).resolves.toBeUndefined();
  });
});
