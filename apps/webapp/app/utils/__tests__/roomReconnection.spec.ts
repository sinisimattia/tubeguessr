import { beforeEach, describe, expect, it } from 'vitest';
import {
  forgetRoomReconnection,
  readRoomReconnection,
  saveRoomReconnection,
} from '~/utils/roomReconnection';

describe('room reconnection storage', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('gives back what was saved for a room, and only for that room', () => {
    saveRoomReconnection('room-1', { token: 'room-1:abc', nickname: 'Ada' });

    expect(readRoomReconnection('room-1')).toEqual({ token: 'room-1:abc', nickname: 'Ada' });
    expect(readRoomReconnection('room-2')).toBeNull();
  });

  it('forgets a room', () => {
    saveRoomReconnection('room-1', { token: 'room-1:abc', nickname: 'Ada' });

    forgetRoomReconnection('room-1');

    expect(readRoomReconnection('room-1')).toBeNull();
  });

  it('keeps it in this tab only, in session storage', () => {
    saveRoomReconnection('room-1', { token: 'room-1:abc', nickname: 'Ada' });

    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(1);
  });

  it('reads anything malformed as nothing saved', () => {
    sessionStorage.setItem('tubeguessr:room-reconnection:room-1', '{not json');
    sessionStorage.setItem('tubeguessr:room-reconnection:room-2', JSON.stringify({ token: 7 }));

    expect(readRoomReconnection('room-1')).toBeNull();
    expect(readRoomReconnection('room-2')).toBeNull();
  });
});
