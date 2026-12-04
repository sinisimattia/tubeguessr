import type { Meta, StoryObj } from '@storybook-vue/nuxt';
import StreamerRoundStatus from '~/components/organisms/StreamerRoundStatus.vue';

const meta = {
  title: 'Organisms/StreamerRoundStatus',
  component: StreamerRoundStatus,
  tags: ['autodocs'],
  argTypes: {
    lockedInCount: { control: 'number' },
    viewerCount: { control: 'number' },
    canSkip: { control: 'boolean' },
  },
  args: { lockedInCount: 87, viewerCount: 212, canSkip: false },
} satisfies Meta<typeof StreamerRoundStatus>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Host: Story = { args: { canSkip: true } };

export const NobodyLockedIn: Story = { args: { lockedInCount: 0 } };
