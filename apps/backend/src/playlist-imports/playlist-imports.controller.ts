import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  InvalidPlaylistLinkError,
  PlaylistHasNoPlayableVideosError,
  PlaylistImportNotFoundError,
} from '@tubeguessr/core/playlists/errors';
import type { PlaylistImportId } from '@tubeguessr/core/playlists/types';
import { Public } from '../auth/decorators';
import type { TranslatableErrorResponse } from '../common/i18n';
import { Throttled } from '../throttling/throttled.decorator';
import { CreatePlaylistImportDto, type PlaylistImportResponseDto } from './dto';
import { PlaylistImportsService } from './playlist-imports.service';

const NOT_FOUND: TranslatableErrorResponse = { messageKey: 'errors.playlist_imports.not_found' };

/**
 * A malformed id answers exactly as an unknown one does. The shared
 * `ParseUuidParamPipe` answers 400 `errors.common.invalid_uuid`; here that
 * would let a caller tell "not shaped like an id" from "no such import", which
 * is a distinction this route has no reason to draw.
 */
const ParseImportIdPipe = new ParseUUIDPipe({
  exceptionFactory: () => new NotFoundException(NOT_FOUND),
});

/**
 * Playlist imports: paste a YouTube playlist link, read the import back by id.
 *
 * **Both routes are `@Public()`, a deliberate opt-out of the default-deny
 * guard (reviewer dimension B8).** They serve public YouTube metadata (titles,
 * channels, thumbnails) to guests: a host pastes a link before any account
 * exists, and the game server and webapp read the import by id with no
 * credential of their own. Nothing here is private to a user, an import is
 * keyed by an unguessable UUID and expires after 30 days. The write route is
 * metered by `@Throttled('playlistImport')` because it spends the deployment's
 * YouTube Data API quota on behalf of an anonymous caller.
 *
 * The service throws core's domain errors; this controller maps them to the
 * HTTP statuses and keys the API documents, so `HttpExceptionFilter`'s shared
 * domain-error vocabulary is untouched.
 */
@Controller('playlist-imports')
export class PlaylistImportsController {
  public constructor(private readonly playlistImports: PlaylistImportsService) {}

  /** Imports a playlist's playable videos. */
  @Post()
  @Public()
  @Throttled('playlistImport')
  public async create(@Body() body: CreatePlaylistImportDto): Promise<PlaylistImportResponseDto> {
    try {
      const imported = await this.playlistImports.importPlaylist({
        playlistLink: body.playlistLink,
      });
      return imported.toJSON();
    } catch (error) {
      if (error instanceof InvalidPlaylistLinkError) {
        throw new BadRequestException({
          messageKey: 'errors.playlist_imports.invalid_link',
        } satisfies TranslatableErrorResponse);
      }
      if (error instanceof PlaylistHasNoPlayableVideosError) {
        throw new UnprocessableEntityException({
          messageKey: 'errors.playlist_imports.no_playable_videos',
        } satisfies TranslatableErrorResponse);
      }
      throw error;
    }
  }

  /** Reads an import by id. Unknown, expired and malformed ids all answer 404. */
  @Get(':importId')
  @Public()
  public async get(
    @Param('importId', ParseImportIdPipe) importId: string,
  ): Promise<PlaylistImportResponseDto> {
    try {
      const imported = await this.playlistImports.getImport(importId as PlaylistImportId);
      return imported.toJSON();
    } catch (error) {
      if (error instanceof PlaylistImportNotFoundError) throw new NotFoundException(NOT_FOUND);
      throw error;
    }
  }
}
