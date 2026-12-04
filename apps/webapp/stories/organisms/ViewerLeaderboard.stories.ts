import type { Meta, StoryObj } from '@storybook-vue/nuxt';
import ViewerLeaderboard from '~/components/organisms/ViewerLeaderboard.vue';
import type { Leaderboard, RankedStanding } from '~/types';

const top: RankedStanding[] = [
  { sessionId: 's-1', nickname: 'Grace', score: 24800, rank: 1 },
  { sessionId: 's-2', nickname: 'Linus', score: 24800, rank: 1 },
  { sessionId: 's-3', nickname: 'Ada', score: 21050, rank: 3 },
  { sessionId: 's-4', nickname: 'Margaret', score: 19900, rank: 4 },
  { sessionId: 's-5', nickname: 'Alan', score: 18200, rank: 5 },
  { sessionId: 's-6', nickname: 'Barbara', score: 17000, rank: 6 },
  { sessionId: 's-7', nickname: 'Dennis', score: 15500, rank: 7 },
  { sessionId: 's-8', nickname: 'Ken', score: 12000, rank: 8 },
  { sessionId: 's-9', nickname: 'Frances', score: 9800, rank: 9 },
  { sessionId: 's-10', nickname: 'Edsger', score: 9800, rank: 9 },
];

const outsideTop: Leaderboard = {
  top,
  own: { sessionId: 's-142', nickname: 'You', score: 3100, rank: 142 },
  total: 287,
};

const meta = {
  title: 'Organisms/ViewerLeaderboard',
  component: ViewerLeaderboard,
  tags: ['autodocs'],
  argTypes: {
    sessionId: { control: 'text' },
    heading: { control: 'text' },
  },
  args: { leaderboard: outsideTop, sessionId: 's-142' },
} satisfies Meta<typeof ViewerLeaderboard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const ViewerInTop: Story = {
  args: { leaderboard: { top, own: top[2]!, total: 287 }, sessionId: 's-3' },
};

export const Host: Story = {
  args: { leaderboard: { top, own: null, total: 287 }, sessionId: 'host' },
};

export const Final: Story = { args: { heading: 'Final standings' } };

export const Empty: Story = {
  args: { leaderboard: { top: [], own: null, total: 0 }, sessionId: null },
};
