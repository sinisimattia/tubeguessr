import type { Meta, StoryObj } from '@storybook-vue/nuxt';
import { GameMode } from '@tubeguessr/core/games/enums';
import { PlaylistVideo } from '@tubeguessr/core/playlists/entities';
import VideoSearch from '~/components/organisms/VideoSearch.vue';
import { GuessRejectionReason } from '~/types';

/** A video as a playlist import holds it; only the title and channel are ever shown. */
function video(
  videoId: string,
  title: string,
  channelId: string,
  channelTitle: string,
): PlaylistVideo {
  return new PlaylistVideo({
    videoId,
    title,
    channelId,
    channelTitle,
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
    madeForKids: false,
  });
}

const videos = [
  video('v-1', 'Why is the sky blue?', 'c-1', 'Science Corner'),
  video('v-2', 'Why is the sea salty?', 'c-2', 'Ocean Facts'),
  video('v-3', 'Lemon cake in ten minutes', 'c-3', 'Kitchen Weekly'),
  video('v-4', 'The sky at night, explained', 'c-1', 'Science Corner'),
];

const meta = {
  title: 'Organisms/VideoSearch',
  component: VideoSearch,
  tags: ['autodocs'],
  argTypes: {
    mode: { control: 'select', options: Object.values(GameMode) },
    disabled: { control: 'boolean' },
    pending: { control: 'boolean' },
    rejection: { control: 'select', options: [null, ...Object.values(GuessRejectionReason)] },
  },
  args: { videos, mode: GameMode.Regular },
} satisfies Meta<typeof VideoSearch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const GuessTheChannel: Story = { args: { mode: GameMode.GuessTheChannel } };

export const Disabled: Story = { args: { disabled: true } };

export const LockingIn: Story = { args: { pending: true } };

export const Rejected: Story = { args: { rejection: GuessRejectionReason.UnknownVideo } };
