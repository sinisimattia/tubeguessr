import type { IncomingMessage } from 'node:http';
import type { TrustProxySetting } from '../parseTrustProxy';
import { RoomCreationAdmission, TooManyRoomsError } from '../RoomCreationAdmission';

/** A request as the game server's matchmaking route sees it. */
function request(remoteAddress: string, forwardedFor?: string): IncomingMessage {
  return {
    socket: { remoteAddress },
    connection: { remoteAddress },
    headers: forwardedFor === undefined ? {} : { 'x-forwarded-for': forwardedFor },
  } as unknown as IncomingMessage;
}

describe('RoomCreationAdmission', () => {
  let now: number;
  const clock = (): number => now;

  beforeEach(() => {
    now = 1_000_000;
  });

  /** A limiter over a one-minute window, on the test's clock. */
  const admissionOf = (
    limit: number,
    trustProxy: TrustProxySetting = false,
  ): RoomCreationAdmission =>
    new RoomCreationAdmission({ limit, windowMs: 60_000, trustProxy, now: clock });

  it('admits up to the limit from one address, then refuses', () => {
    const admission = admissionOf(2);

    admission.admit(request('203.0.113.7'));
    admission.admit(request('203.0.113.7'));

    expect(() => admission.admit(request('203.0.113.7'))).toThrow(TooManyRoomsError);
  });

  it('counts each address on its own', () => {
    const admission = admissionOf(1);
    admission.admit(request('203.0.113.7'));

    expect(() => admission.admit(request('203.0.113.8'))).not.toThrow();
  });

  it('admits again once the oldest creation leaves the window', () => {
    const admission = admissionOf(1);
    admission.admit(request('203.0.113.7'));

    now += 60_001;

    expect(() => admission.admit(request('203.0.113.7'))).not.toThrow();
  });

  it('does not count a refused creation', () => {
    const admission = admissionOf(1);
    admission.admit(request('203.0.113.7'));
    now += 30_000;
    expect(() => admission.admit(request('203.0.113.7'))).toThrow(TooManyRoomsError);

    now += 30_001;

    expect(() => admission.admit(request('203.0.113.7'))).not.toThrow();
  });

  it('counts a whole IPv6 /64 as one address', () => {
    const admission = admissionOf(1);
    admission.admit(request('2001:db8:1:2::1'));

    expect(() => admission.admit(request('2001:db8:1:2:ffff::9'))).toThrow(TooManyRoomsError);
    expect(() => admission.admit(request('2001:db8:1:3::1'))).not.toThrow();
  });

  it('ignores X-Forwarded-For when no proxy is trusted, so a caller cannot pick a new address', () => {
    const admission = admissionOf(1);
    admission.admit(request('203.0.113.7', '198.51.100.1'));

    expect(() => admission.admit(request('203.0.113.7', '198.51.100.2'))).toThrow(TooManyRoomsError);
  });

  it('reads the client behind a trusted proxy from X-Forwarded-For', () => {
    const admission = admissionOf(1, 1);
    admission.admit(request('10.0.0.2', '198.51.100.1'));

    expect(() => admission.admit(request('10.0.0.2', '198.51.100.2'))).not.toThrow();
    expect(() => admission.admit(request('10.0.0.2', '198.51.100.1'))).toThrow(TooManyRoomsError);
  });

  it('trusts only the listed proxies', () => {
    const admission = admissionOf(1, ['10.0.0.0/8']);
    admission.admit(request('203.0.113.7', '198.51.100.1'));

    // Not from a listed proxy: the socket address counts, whatever the header says.
    expect(() => admission.admit(request('203.0.113.7', '198.51.100.2'))).toThrow(TooManyRoomsError);
  });

  it('names a request\'s address key the same way it counts it, without counting it', () => {
    const admission = admissionOf(1, 1);

    expect(admission.addressKeyOf(request('10.0.0.2', '2001:db8:1:2::1'))).toBe('client:2001:db8:1:2::/64');
    expect(admission.addressKeyOf(request('203.0.113.7'))).toBe('client:203.0.113.7');
    expect(() => admission.admit(request('203.0.113.7'))).not.toThrow();
  });

  it('forgets an address once its creations are past the window, though it never returns', () => {
    jest.useFakeTimers();
    try {
      const admission = admissionOf(1);
      admission.admit(request('203.0.113.7'));
      expect(admission.trackedAddressCount).toBe(1);

      now += 60_001;
      jest.advanceTimersByTime(60_000);

      expect(admission.trackedAddressCount).toBe(0);
      admission.dispose();
    } finally {
      jest.useRealTimers();
    }
  });
});
