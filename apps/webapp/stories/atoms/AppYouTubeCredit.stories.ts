import type { Meta, StoryObj } from '@storybook-vue/nuxt';
import AppYouTubeCredit from '~/components/atoms/AppYouTubeCredit.vue';

const meta = {
  title: 'Atoms/AppYouTubeCredit',
  component: AppYouTubeCredit,
  tags: ['autodocs'],
  argTypes: {
    label: { control: 'text' },
  },
} satisfies Meta<typeof AppYouTubeCredit>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { label: 'Thumbnail from YouTube' } };
