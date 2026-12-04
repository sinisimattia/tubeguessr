import { BadGatewayException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PlaylistNotFoundOrPrivateError } from '@tubeguessr/core/playlists/errors';
import type { IYouTubeCatalog } from '../IYouTubeCatalog';
import type { YouTubeCatalogVideo } from '../types/YouTubeCatalogVideo.types';

const API_BASE = 'https://www.googleapis.com/youtube/v3';
/** The most videos one listing returns; later ones are ignored. */
export const MAX_PLAYLIST_VIDEOS = 500;
const PAGE_SIZE = 50;
/** Documented `snippet.thumbnails` keys, largest first (ADR-0014: nothing else). */
const THUMBNAIL_PREFERENCE = ['maxres', 'standard', 'high', 'medium', 'default'] as const;

interface PlaylistItemsResponse {
  nextPageToken?: string;
  items?: { contentDetails?: { videoId?: string } }[];
}

interface VideosResponse {
  items?: {
    id: string;
    snippet?: {
      title?: string;
      channelId?: string;
      channelTitle?: string;
      thumbnails?: Partial<Record<(typeof THUMBNAIL_PREFERENCE)[number], { url: string }>>;
    };
    status?: { embeddable?: boolean; privacyStatus?: string; madeForKids?: boolean };
  }[];
}

/**
 * {@link IYouTubeCatalog} backed by the YouTube Data API v3.
 *
 * Reads `playlistItems.list` (`part=contentDetails`) page by page up to
 * {@link MAX_PLAYLIST_VIDEOS}, then hydrates the IDs through `videos.list`
 * (`part=snippet,status`, 50 per call). Only documented `snippet.thumbnails`
 * are used (ADR-0014). Uses the global `fetch`; any transport failure or
 * non-2xx answer becomes `BadGatewayException({ messageKey: 'errors.youtube.unavailable' })`,
 * except that `playlistItems.list` answering `404` (or `403` `playlistItemsNotAccessible`)
 * is `PlaylistNotFoundOrPrivateError`: the playlist is missing or private, which is not an outage.
 */
@Injectable()
export class YouTubeDataApiCatalog implements IYouTubeCatalog {
  private readonly apiKey: string;

  public constructor(config: ConfigService) {
    this.apiKey = config.getOrThrow<string>('YOUTUBE_API_KEY');
  }

  /** @inheritdoc */
  public async listPlaylistVideos(playlistId: string): Promise<YouTubeCatalogVideo[]> {
    const ids = await this.listVideoIds(playlistId);
    const videos: YouTubeCatalogVideo[] = [];
    for (let i = 0; i < ids.length; i += PAGE_SIZE) {
      videos.push(...(await this.hydrate(ids.slice(i, i + PAGE_SIZE))));
    }
    return videos;
  }

  private async listVideoIds(playlistId: string): Promise<string[]> {
    const ids: string[] = [];
    let pageToken: string | undefined;
    do {
      const page = await this.get<PlaylistItemsResponse>(
        'playlistItems',
        {
          part: 'contentDetails',
          maxResults: String(PAGE_SIZE),
          playlistId,
          ...(pageToken ? { pageToken } : {}),
        },
        () => new PlaylistNotFoundOrPrivateError(playlistId),
      );
      for (const item of page.items ?? []) {
        const id = item.contentDetails?.videoId;
        if (id) ids.push(id);
      }
      pageToken = page.nextPageToken;
    } while (pageToken && ids.length < MAX_PLAYLIST_VIDEOS);
    return ids.slice(0, MAX_PLAYLIST_VIDEOS);
  }

  private async hydrate(ids: string[]): Promise<YouTubeCatalogVideo[]> {
    const response = await this.get<VideosResponse>('videos', {
      part: 'snippet,status',
      id: ids.join(','),
      maxResults: String(PAGE_SIZE),
    });
    const byId = new Map((response.items ?? []).map((item) => [item.id, item]));
    const videos: YouTubeCatalogVideo[] = [];
    // Playlist order; an ID videos.list omits (deleted video) is simply absent.
    for (const id of ids) {
      const item = byId.get(id);
      if (!item) continue;
      const thumbnails = item.snippet?.thumbnails ?? {};
      const key = THUMBNAIL_PREFERENCE.find((k) => thumbnails[k]?.url);
      const title = item.snippet?.title ?? '';
      const channelId = item.snippet?.channelId ?? '';
      const channelTitle = item.snippet?.channelTitle ?? '';
      const thumbnailUrl = key ? (thumbnails[key]?.url ?? '') : '';
      // A video missing any shown fact would render a blank round, so it is never playable.
      const complete = [title, channelId, channelTitle, thumbnailUrl].every((v) => v !== '');
      videos.push({
        videoId: id,
        title,
        channelId,
        channelTitle,
        thumbnailUrl,
        madeForKids: item.status?.madeForKids === true,
        playable: complete && item.status?.embeddable === true && item.status.privacyStatus !== 'private',
      });
    }
    return videos;
  }

  private async get<T>(
    resource: string,
    params: Record<string, string>,
    inaccessible?: () => Error,
  ): Promise<T> {
    const url = new URL(`${API_BASE}/${resource}`);
    for (const [name, value] of Object.entries({ ...params, key: this.apiKey })) {
      url.searchParams.set(name, value);
    }
    let response: Response;
    try {
      response = await fetch(url);
    } catch {
      throw unavailable();
    }
    if (!response.ok) {
      if (inaccessible && (await isPlaylistInaccessible(response))) throw inaccessible();
      throw unavailable();
    }
    return (await response.json()) as T;
  }
}

function unavailable(): BadGatewayException {
  return new BadGatewayException({ messageKey: 'errors.youtube.unavailable' });
}

/** Whether a failed `playlistItems.list` says the playlist is missing or private, not that YouTube is down. */
async function isPlaylistInaccessible(response: Response): Promise<boolean> {
  if (response.status === 404) return true;
  if (response.status !== 403) return false;
  try {
    const body = (await response.json()) as { error?: { errors?: { reason?: string }[] } };
    return body.error?.errors?.some((e) => e.reason === 'playlistItemsNotAccessible') === true;
  } catch {
    return false;
  }
}
