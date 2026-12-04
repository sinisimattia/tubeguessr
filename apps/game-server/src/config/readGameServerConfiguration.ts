import type { GameServerConfiguration } from './GameServerConfiguration';

/** Where the server listens when `PORT` is not set; the port the compose service publishes. */
const DEFAULT_PORT = 2567;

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
  return { port, backendInternalUrl };
}
