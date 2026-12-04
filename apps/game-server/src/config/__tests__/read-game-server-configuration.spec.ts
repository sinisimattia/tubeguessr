import { readGameServerConfiguration } from '../readGameServerConfiguration';

describe('readGameServerConfiguration', () => {
  it('reads the backend URL, dropping trailing slashes, and defaults the port to 2567', () => {
    expect(readGameServerConfiguration({ BACKEND_INTERNAL_URL: 'http://backend:3000/' })).toEqual({
      port: 2567,
      backendInternalUrl: 'http://backend:3000',
    });
  });

  it('reads PORT', () => {
    expect(
      readGameServerConfiguration({ BACKEND_INTERNAL_URL: 'http://backend:3000', PORT: '4000' }).port,
    ).toBe(4000);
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
