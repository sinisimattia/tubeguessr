import type { Meta, StoryObj } from '@storybook-vue/nuxt';
import AppCanvasImage from '~/components/atoms/AppCanvasImage.vue';

const meta = {
  title: 'Atoms/AppCanvasImage',
  component: AppCanvasImage,
  tags: ['autodocs'],
  argTypes: {
    src: { control: 'text' },
    label: { control: 'text' },
  },
} satisfies Meta<typeof AppCanvasImage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    src: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/maxresdefault.jpg',
    label: 'The thumbnail of the video to guess',
  },
};

export const Failed: Story = {
  args: {
    src: 'https://i.ytimg.com/vi/does-not-exist/nothing-here.jpg',
    label: 'The thumbnail of the video to guess',
  },
};
