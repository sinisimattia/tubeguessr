import type { Meta, StoryObj } from '@storybook-vue/nuxt';
import ViewerList from '~/components/organisms/ViewerList.vue';
import type { RoomPlayerRow } from '~/types';

const NICKNAMES = ['Grace', 'Linus', 'Ada', 'Margaret', 'Alan', 'Barbara', 'Dennis', 'Ken', 'Frances', 'Edsger'];

function viewers(count: number): RoomPlayerRow[] {
  return Array.from({ length: count }, (_, index) => ({
    sessionId: `s-${index}`,
    nickname: `${NICKNAMES[index % NICKNAMES.length]}${index < NICKNAMES.length ? '' : index}`,
    isHost: false,
    isSelf: false,
    hasLockedIn: false,
    pickLabel: null,
  }));
}

const meta = {
  title: 'Organisms/ViewerList',
  component: ViewerList,
  tags: ['autodocs'],
  args: { viewers: viewers(6) },
} satisfies Meta<typeof ViewerList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const FullRoom: Story = { args: { viewers: viewers(300) } };

export const Empty: Story = { args: { viewers: [] } };
