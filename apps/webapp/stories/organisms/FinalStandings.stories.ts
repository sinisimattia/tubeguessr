import type { Meta, StoryObj } from '@storybook-vue/nuxt';
import FinalStandings from '~/components/organisms/FinalStandings.vue';

const meta = {
  title: 'Organisms/FinalStandings',
  component: FinalStandings,
  tags: ['autodocs'],
  argTypes: {
    sessionId: { control: 'text' },
  },
  args: {
    standings: [
      { sessionId: 's-2', nickname: 'Grace', score: 18_420 },
      { sessionId: 's-1', nickname: 'Ada', score: 12_000 },
      { sessionId: 's-3', nickname: 'Linus', score: 3_500 },
    ],
    sessionId: 's-1',
  },
} satisfies Meta<typeof FinalStandings>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Spectating: Story = { args: { sessionId: null } };
