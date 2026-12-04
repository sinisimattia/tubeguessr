import type { IncomingMessage } from 'node:http';
import { createAddressKeyReader } from './createAddressKeyReader';
import type { TrustProxySetting } from './parseTrustProxy';

/** Raised when one address has created as many rooms as the window allows. */
export class TooManyRoomsError extends Error {
  public override readonly name = 'TooManyRoomsError';

  public constructor() {
    super('This address has created too many rooms recently.');
  }
}

/** How generous room creation is, and how a client's address is read. */
export interface RoomCreationAdmissionOptions {
  /** Rooms one address may create within {@link windowMs}. */
  readonly limit: number;
  /** The sliding window, in milliseconds. */
  readonly windowMs: number;
  /** Which proxies may name the client in `X-Forwarded-For`; see `parseTrustProxy`. */
  readonly trustProxy: TrustProxySetting;
  /** The clock, in epoch milliseconds; `Date.now` unless a test needs to move it. */
  readonly now?: () => number;
}

/**
 * Limits how many rooms one address creates in a sliding window.
 *
 * A room holds memory for as long as it lives, and creating one makes the game server read
 * the playlist import from the backend. Without a limit, one script could fill the server
 * with empty rooms. Joining is not limited here: a room admits a fixed number of players,
 * and the cost was paid when the room was created.
 *
 * Counted in memory, per process. A restart forgets the counts, and two game server
 * processes would each allow the limit. That is enough for one process; a deployment that
 * runs several needs the limit at its proxy as well.
 *
 * An address is forgotten once its creations are all older than the window, by a sweep that
 * runs once per window on an unreferenced timer, so it never keeps the process alive. The
 * privacy page says the counts last about that long; this is what makes that true.
 *
 * The address is read the way the backend reads it: from the socket unless `TRUST_PROXY`
 * names the proxy in front, and an IPv6 `/64` counts as one address. Abuse damping, never
 * an access decision: rotating addresses gets past it.
 */
export class RoomCreationAdmission {
  private readonly createdAt = new Map<string, number[]>();

  private readonly readAddressKey: (request: IncomingMessage) => string;

  private readonly now: () => number;

  private readonly sweepTimer: NodeJS.Timeout;

  public constructor(private readonly options: RoomCreationAdmissionOptions) {
    this.readAddressKey = createAddressKeyReader(options.trustProxy);
    this.now = options.now ?? Date.now;
    this.sweepTimer = setInterval(() => this.sweep(), options.windowMs);
    this.sweepTimer.unref();
  }

  /** How many addresses are being counted; for tests. */
  public get trackedAddressCount(): number {
    return this.createdAt.size;
  }

  /** Stops the sweep. A server that lives as long as its process never needs to. */
  public dispose(): void {
    clearInterval(this.sweepTimer);
  }

  /**
   * Reads a request's client address key, as {@link admit} counts it, without counting it.
   *
   * @param request - a matchmaking request
   * @returns the client's address key
   */
  public addressKeyOf(request: IncomingMessage): string {
    return this.readAddressKey(request);
  }

  /**
   * Counts one room creation from the request's client, or refuses it.
   *
   * @param request - the matchmaking request that would create the room
   * @throws {TooManyRoomsError} when the client has used up its rooms for the window; a
   * refused creation is not counted
   */
  public admit(request: IncomingMessage): void {
    const now = this.now();
    const since = now - this.options.windowMs;
    const key = this.readAddressKey(request);
    const recent = (this.createdAt.get(key) ?? []).filter((at) => at > since);
    if (recent.length >= this.options.limit) {
      this.createdAt.set(key, recent);
      throw new TooManyRoomsError();
    }
    recent.push(now);
    this.createdAt.set(key, recent);
  }

  private sweep(): void {
    const since = this.now() - this.options.windowMs;
    for (const [key, times] of this.createdAt) {
      if (times.every((at) => at <= since)) this.createdAt.delete(key);
    }
  }
}
