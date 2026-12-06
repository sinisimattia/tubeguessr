import type { Meta, StoryObj } from '@storybook-vue/nuxt';
import FinalStandings from '~/components/organisms/FinalStandings.vue';

const meta = {
  title: 'Organisms/FinalStandings',
  component: FinalStandings,
  tags: ['autodocs'],
  argTypes: {
    sessionId: { control: 'text' },
    isHost: { control: 'boolean' },
  },
  args: {
    standings: [
      { sessionId: 's-2', nickname: 'Grace', score: 18_420, rank: 1 },
      { sessionId: 's-1', nickname: 'Ada', score: 12_000, rank: 2 },
      { sessionId: 's-3', nickname: 'Linus', score: 3_500, rank: 3 },
    ],
    sessionId: 's-1',
  },
} satisfies Meta<typeof FinalStandings>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Host: Story = { args: { isHost: true } };

export const Spectating: Story = { args: { sessionId: null } };

export const Tied: Story = {
  args: {
    standings: [
      { sessionId: 's-1', nickname: 'Ada', score: 6_000, rank: 1 },
      { sessionId: 's-2', nickname: 'Grace', score: 6_000, rank: 1 },
      { sessionId: 's-3', nickname: 'Linus', score: 0, rank: 3 },
    ],
  },
};
