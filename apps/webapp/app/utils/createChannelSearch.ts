import MiniSearch from 'minisearch';
import type { ChannelOption } from '~/types';
import { SEARCH_RESULT_LIMIT } from './searchResultLimit';

/**
 * Builds a search over a playlist's channels, by name, for guess-the-channel mode.
 *
 * An empty query lists every channel, so the list itself is what a player picks from and
 * typing only narrows it. A query shows at most {@link SEARCH_RESULT_LIMIT}, best first.
 *
 * @param channels - the playlist's channels, in the order an empty query lists them
 * @returns a function from a query to the channels it finds
 */
export function createChannelSearch(
  channels: readonly ChannelOption[],
): (query: string) => ChannelOption[] {
  const byId = new Map(channels.map((channel) => [channel.channelId, channel]));
  const index = new MiniSearch<ChannelOption>({
    idField: 'channelId',
    fields: ['channelTitle'],
    searchOptions: { prefix: true, fuzzy: 0.2, combineWith: 'AND' },
  });
  index.addAll([...byId.values()]);

  return (query) => {
    if (query.trim() === '') return [...channels];
    return index.search(query)
      .slice(0, SEARCH_RESULT_LIMIT)
      .map((result) => byId.get(result.id as string))
      .filter((channel): channel is ChannelOption => channel !== undefined);
  };
}
