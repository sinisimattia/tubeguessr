/** What the game server needs from its environment. */
export interface GameServerConfiguration {
  /** The port the server listens on, inside its container. */
  port: number;
  /** Where the backend answers on the network the game server shares with it; no trailing slash. */
  backendInternalUrl: string;
}
