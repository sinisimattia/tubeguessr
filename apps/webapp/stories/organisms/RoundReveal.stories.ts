import type { Meta, StoryObj } from '@storybook-vue/nuxt';
import RoundReveal from '~/components/organisms/RoundReveal.vue';
import type { RevealRow } from '~/types';

const answer = {
  videoId: 'aqz-KE-bpKQ',
  title: 'Big Buck Bunny 60fps 4K - Official Blender Foundation Short Film',
  channelId: 'UCSMOQeBJ2RAnuFungnQOxLg',
  channelTitle: 'Blender',
  thumbnailUrl: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/maxresdefault.jpg',
  madeForKids: false,
};

const rows: RevealRow[] = [
  {
    sessionId: 's-2',
    nickname: 'Grace',
    isSelf: false,
    pickLabel: answer.title,
    score: {
      basePoints: 5000, speedBonus: 320, total: 5320, channelCorrect: true, videoCorrect: true,
    },
  },
  {
    sessionId: 's-1',
    nickname: 'Ada',
    isSelf: true,
    pickLabel: 'Sintel - Open Movie by Blender Foundation',
    score: {
      basePoints: 1000, speedBonus: 0, total: 1000, channelCorrect: true, videoCorrect: false,
    },
  },
  {
    sessionId: 's-3',
    nickname: 'Linus',
    isSelf: false,
    pickLabel: null,
    score: { basePoints: 0, speedBonus: 0, total: 0, channelCorrect: false, videoCorrect: false },
  },
];

const meta = {
  title: 'Organisms/RoundReveal',
  component: RoundReveal,
  tags: ['autodocs'],
  argTypes: {
    isHost: { control: 'boolean' },
    isLastRound: { control: 'boolean' },
    skipped: { control: 'boolean' },
  },
  args: { answer, rows, isHost: false, isLastRound: false },
} satisfies Meta<typeof RoundReveal>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Host: Story = { args: { isHost: true } };

export const HostAfterLastRound: Story = { args: { isHost: true, isLastRound: true } };

export const MadeForKids: Story = { args: { answer: { ...answer, madeForKids: true } } };

export const Skipped: Story = { args: { skipped: true, rows: [] } };
