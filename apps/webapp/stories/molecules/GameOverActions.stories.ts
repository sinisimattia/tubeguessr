import type { Meta, StoryObj } from '@storybook-vue/nuxt';
import GameOverActions from '~/components/molecules/GameOverActions.vue';

const meta = {
  title: 'Molecules/GameOverActions',
  component: GameOverActions,
  tags: ['autodocs'],
  argTypes: {
    isHost: { control: 'boolean' },
  },
  args: { isHost: true },
} satisfies Meta<typeof GameOverActions>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Host: Story = {};

export const Player: Story = { args: { isHost: false } };
