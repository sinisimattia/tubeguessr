import type { Meta, StoryObj } from '@storybook-vue/nuxt';
import RoomLobby from '~/components/organisms/RoomLobby.vue';
import type { RoomPlayerRow } from '~/types';

const players: RoomPlayerRow[] = [
  { sessionId: 's-1', nickname: 'Ada', isHost: true, isSelf: true, hasLockedIn: false, pickLabel: null },
  { sessionId: 's-2', nickname: 'Grace', isHost: false, isSelf: false, hasLockedIn: false, pickLabel: null },
  { sessionId: 's-3', nickname: 'Linus', isHost: false, isSelf: false, hasLockedIn: false, pickLabel: null },
];

const meta = {
  title: 'Organisms/RoomLobby',
  component: RoomLobby,
  tags: ['autodocs'],
  argTypes: {
    isHost: { control: 'boolean' },
    inviteLink: { control: 'text' },
  },
  args: { players, inviteLink: 'http://localhost:3001/play/aBc123XyZ' },
} satisfies Meta<typeof RoomLobby>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Host: Story = { args: { isHost: true } };

export const Guest: Story = {
  args: {
    isHost: false,
    players: players.map((player) => ({ ...player, isSelf: player.sessionId === 's-2' })),
  },
};

export const Alone: Story = { args: { isHost: true, players: players.slice(0, 1) } };
