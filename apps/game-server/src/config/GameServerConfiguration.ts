import type { RoomCreationAdmissionOptions } from '../admission/RoomCreationAdmission';

/** What the game server needs from its environment. */
export interface GameServerConfiguration {
  /** The port the server listens on, inside its container. */
  port: number;
  /** Where the backend answers on the network the game server shares with it; no trailing slash. */
  backendInternalUrl: string;
  /** How many rooms one address may create, over what window, and how its address is read. */
  roomCreation: RoomCreationAdmissionOptions;
}
