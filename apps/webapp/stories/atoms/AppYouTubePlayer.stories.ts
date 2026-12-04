import type { Meta, StoryObj } from '@storybook-vue/nuxt';
import AppYouTubePlayer from '~/components/atoms/AppYouTubePlayer.vue';
import { YouTubePlayerHost } from '~/types';

const meta = {
  title: 'Atoms/AppYouTubePlayer',
  component: AppYouTubePlayer,
  tags: ['autodocs'],
  argTypes: {
    videoId: { control: 'text' },
    host: { control: 'select', options: Object.values(YouTubePlayerHost) },
  },
} satisfies Meta<typeof AppYouTubePlayer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { videoId: 'aqz-KE-bpKQ' } };

export const PrivacyEnhanced: Story = {
  args: { videoId: 'aqz-KE-bpKQ', host: YouTubePlayerHost.PrivacyEnhanced },
};
