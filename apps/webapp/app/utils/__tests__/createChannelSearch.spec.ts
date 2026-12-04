import { describe, expect, it } from 'vitest';
import { createChannelSearch } from '../createChannelSearch';

const CHANNELS = [
  { channelId: 'c-1', channelTitle: 'Kitchen Weekly' },
  { channelId: 'c-2', channelTitle: 'Ocean Facts' },
  { channelId: 'c-3', channelTitle: 'Science Corner' },
];

describe('createChannelSearch', () => {
  it('finds a channel by its name, as it is typed', () => {
    expect(createChannelSearch(CHANNELS)('oce')).toEqual([CHANNELS[1]]);
  });

  it('lists every channel for an empty query, so the list can replace search', () => {
    expect(createChannelSearch(CHANNELS)('')).toEqual(CHANNELS);
  });

  it('returns at most ten results for a query', () => {
    const many = Array.from({ length: 15 }, (_, index) => ({ channelId: `c${index}`, channelTitle: `Show ${index}` }));

    expect(createChannelSearch(many)('show')).toHaveLength(10);
  });
});
