import type { Brand } from '../../shared/types/Brand';

/** A playlist import's identifier. Branded so it cannot be passed where another id is expected. */
export type PlaylistImportId = Brand<string, 'PlaylistImportId'>;
