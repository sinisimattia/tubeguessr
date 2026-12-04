import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { YouTubeModule } from '../youtube';
import { PlaylistImportRecord } from './playlist-import-record.entity';
import { PlaylistImportsController } from './playlist-imports.controller';
import { PlaylistImportsService } from './playlist-imports.service';
import { PlaylistVideoRecord } from './playlist-video-record.entity';

/**
 * Playlist imports: the records, the service over core's `IPlaylistImportService`,
 * and the two public routes. `YouTubeModule` supplies the catalog port; the
 * Colyseus game server (and anything else that reads an import by id) imports
 * this module for {@link PlaylistImportsService}.
 */
@Module({
  imports: [TypeOrmModule.forFeature([PlaylistImportRecord, PlaylistVideoRecord]), YouTubeModule],
  controllers: [PlaylistImportsController],
  providers: [PlaylistImportsService],
  exports: [PlaylistImportsService],
})
export class PlaylistImportsModule {}
