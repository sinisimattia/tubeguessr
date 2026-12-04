import { describe, expect, it } from 'vitest';
import { YouTubePlayerHost } from '~/types';
import { youTubePlayerHost } from '../youTubePlayerHost';

describe('youTubePlayerHost', () => {
  it('uses the privacy-enhanced host for a video made for kids', () => {
    expect(youTubePlayerHost(true)).toBe(YouTubePlayerHost.PrivacyEnhanced);
    expect(YouTubePlayerHost.PrivacyEnhanced).toBe('https://www.youtube-nocookie.com');
  });

  it('uses the standard host otherwise', () => {
    expect(youTubePlayerHost(false)).toBe(YouTubePlayerHost.Standard);
  });
});
