import { readGameServerConfiguration } from '../readGameServerConfiguration';

describe('readGameServerConfiguration', () => {
  const BACKEND = { BACKEND_INTERNAL_URL: 'http://backend:3000', PORT: '2567' };

  it('reads the port and the backend URL, dropping trailing slashes, and defaults the rest', () => {
    expect(readGameServerConfiguration({ BACKEND_INTERNAL_URL: 'http://backend:3000/', PORT: '2567' })).toEqual({
      port: 2567,
      backendInternalUrl: 'http://backend:3000',
      roomCreation: { limit: 20, windowMs: 60 * 60 * 1000, trustProxy: false },
    });
  });

  it('reads the room creation limit and its window, in minutes', () => {
    const { roomCreation } = readGameServerConfiguration({
      ...BACKEND,
      ROOM_CREATION_LIMIT: '5',
      ROOM_CREATION_WINDOW_MINUTES: '10',
    });
    expect(roomCreation.limit).toBe(5);
    expect(roomCreation.windowMs).toBe(10 * 60 * 1000);
  });

  it.each(['0', '-1', '2.5', 'many'])('rejects a room creation limit of %p', (value) => {
    expect(() => readGameServerConfiguration({ ...BACKEND, ROOM_CREATION_LIMIT: value }))
      .toThrow('ROOM_CREATION_LIMIT');
  });

  it('rejects a window that is not a positive number of minutes', () => {
    expect(() => readGameServerConfiguration({ ...BACKEND, ROOM_CREATION_WINDOW_MINUTES: '0' }))
      .toThrow('ROOM_CREATION_WINDOW_MINUTES');
  });

  it('reads TRUST_PROXY the way the backend does', () => {
    expect(readGameServerConfiguration({ ...BACKEND, TRUST_PROXY: '1' }).roomCreation.trustProxy).toBe(1);
    expect(readGameServerConfiguration({ ...BACKEND, TRUST_PROXY: '10.0.0.0/8' }).roomCreation.trustProxy)
      .toEqual(['10.0.0.0/8']);
    expect(() => readGameServerConfiguration({ ...BACKEND, TRUST_PROXY: 'true' })).toThrow('TRUST_PROXY');
  });

  it('reads PORT', () => {
    expect(
      readGameServerConfiguration({ BACKEND_INTERNAL_URL: 'http://backend:3000', PORT: '4000' }).port,
    ).toBe(4000);
  });

  it('requires PORT, with no port of its own to fall back to', () => {
    expect(() => readGameServerConfiguration({ BACKEND_INTERNAL_URL: 'http://backend:3000' })).toThrow('PORT');
    expect(() => readGameServerConfiguration({ BACKEND_INTERNAL_URL: 'http://backend:3000', PORT: ' ' }))
      .toThrow('PORT is required');
  });

  it('requires the backend URL', () => {
    expect(() => readGameServerConfiguration({})).toThrow('BACKEND_INTERNAL_URL');
  });

  it('rejects a PORT that is not a port number', () => {
    expect(() =>
      readGameServerConfiguration({ BACKEND_INTERNAL_URL: 'http://backend:3000', PORT: 'abc' }),
    ).toThrow('PORT');
  });
});
