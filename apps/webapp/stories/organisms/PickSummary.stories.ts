import type { Meta, StoryObj } from '@storybook-vue/nuxt';
import PickSummary from '~/components/organisms/PickSummary.vue';
import type { PickShareRow } from '~/types';

const rows: PickShareRow[] = [
  { key: 'aqz-KE-bpKQ', label: 'Big Buck Bunny 60fps 4K - Official Blender Foundation Short Film', count: 61, percentage: 48 },
  { key: 'eRsGyueVLvQ', label: 'Sintel - Open Movie by Blender Foundation', count: 38, percentage: 30 },
  { key: 'R6MlUcmOul8', label: 'Tears of Steel - Blender VFX Open Movie', count: 17, percentage: 13 },
  { key: 'TLkA0RELQ1g', label: 'Spring - Blender Open Movie', count: 8, percentage: 6 },
  { key: 'gone', label: null, count: 3, percentage: 2 },
];

const meta = {
  title: 'Organisms/PickSummary',
  component: PickSummary,
  tags: ['autodocs'],
  argTypes: {
    lockedInCount: { control: 'number' },
  },
  args: { rows, lockedInCount: 127 },
} satisfies Meta<typeof PickSummary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const SinglePick: Story = {
  args: { rows: [{ ...rows[0]!, count: 1, percentage: 100 }], lockedInCount: 1 },
};

export const Empty: Story = { args: { rows: [], lockedInCount: 0 } };
