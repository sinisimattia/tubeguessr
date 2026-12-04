import { DomainError } from '@tubeguessr/core/shared/errors';

/**
 * Raised when someone joins a streamer room from an address its host has kicked a viewer
 * from. The bar lasts as long as the room.
 */
export class BarredFromRoomError extends DomainError {
  /** Takes no arguments: the address is never echoed back to the client. */
  public constructor() {
    super('This address has been removed from the room by its host.');
  }
}
