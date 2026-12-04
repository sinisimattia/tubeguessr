import { parseTrustProxy } from '../admission/parseTrustProxy';
import type { GameServerConfiguration } from './GameServerConfiguration';

/** Where the server listens when `PORT` is not set; the port the compose service publishes. */
const DEFAULT_PORT = 2567;

/**
 * Rooms one address may create in an hour. Generous for a group playing game after game,
 * since a new game is a new room, and small against a script filling the server.
 */
const DEFAULT_ROOM_CREATION_LIMIT = 20;
const DEFAULT_ROOM_CREATION_WINDOW_MINUTES = 60;

/** Reads a whole number above zero, or the default when unset; anything else throws. */
function positiveInteger(
  environment: Record<string, string | undefined>,
  name: string,
  fallback: number,
): number {
  const raw = environment[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a whole number above zero, got "${environment[name]}".`);
  }
  return value;
}

/**
 * Reads the server's configuration from environment variables.
 *
 * @param environment - the variables to read; `process.env` unless a test says otherwise
 * @returns the port to listen on and where the backend answers
 * @throws {Error} when `BACKEND_INTERNAL_URL` is missing, or `PORT` is not a port number
 */
export function readGameServerConfiguration(
  environment: Record<string, string | undefined> = process.env,
): GameServerConfiguration {
  const backendInternalUrl = environment.BACKEND_INTERNAL_URL?.trim().replace(/\/+$/, '');
  if (!backendInternalUrl) {
    throw new Error('BACKEND_INTERNAL_URL is required: the game server reads playlist imports from the backend.');
  }
  const port = environment.PORT ? Number(environment.PORT) : DEFAULT_PORT;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be a port number, got "${environment.PORT}".`);
  }
  return {
    port,
    backendInternalUrl,
    roomCreation: {
      limit: positiveInteger(environment, 'ROOM_CREATION_LIMIT', DEFAULT_ROOM_CREATION_LIMIT),
      windowMs: positiveInteger(
        environment,
        'ROOM_CREATION_WINDOW_MINUTES',
        DEFAULT_ROOM_CREATION_WINDOW_MINUTES,
      ) * 60 * 1000,
      trustProxy: parseTrustProxy(environment.TRUST_PROXY),
    },
  };
}
