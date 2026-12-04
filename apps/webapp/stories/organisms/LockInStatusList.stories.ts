import type { Meta, StoryObj } from '@storybook-vue/nuxt';
import LockInStatusList from '~/components/organisms/LockInStatusList.vue';
import type { RoomPlayerRow } from '~/types';

const players: RoomPlayerRow[] = [
  { sessionId: 's-1', nickname: 'Ada', isHost: true, isSelf: true, hasLockedIn: true, pickLabel: null },
  { sessionId: 's-2', nickname: 'Grace', isHost: false, isSelf: false, hasLockedIn: true, pickLabel: null },
  { sessionId: 's-3', nickname: 'Linus', isHost: false, isSelf: false, hasLockedIn: false, pickLabel: null },
];

const meta = {
  title: 'Organisms/LockInStatusList',
  component: LockInStatusList,
  tags: ['autodocs'],
  args: { players },
} satisfies Meta<typeof LockInStatusList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const LivePicks: Story = {
  args: {
    players: players.map((player) => ({
      ...player,
      pickLabel: player.hasLockedIn ? 'Why is the sky blue?' : null,
    })),
  },
};

export const NobodyYet: Story = {
  args: { players: players.map((player) => ({ ...player, hasLockedIn: false })) },
};
