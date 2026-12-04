import type { Meta, StoryObj } from '@storybook-vue/nuxt';
import RoundThumbnail from '~/components/organisms/RoundThumbnail.vue';

const meta = {
  title: 'Organisms/RoundThumbnail',
  component: RoundThumbnail,
  tags: ['autodocs'],
  argTypes: {
    roundIndex: { control: 'number' },
    roundCount: { control: 'number' },
    thumbnailUrl: { control: 'text' },
    secondsLeft: { control: 'number' },
  },
  args: {
    roundIndex: 2,
    roundCount: 5,
    thumbnailUrl: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/maxresdefault.jpg',
  },
} satisfies Meta<typeof RoundThumbnail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { secondsLeft: 27 } };

export const WaitingForPlayers: Story = { args: { secondsLeft: null } };

export const TimeUp: Story = { args: { secondsLeft: 0 } };

export const ThumbnailFailed: Story = {
  args: {
    secondsLeft: null,
    thumbnailUrl: 'https://i.ytimg.com/vi/does-not-exist/nothing-here.jpg',
  },
};
