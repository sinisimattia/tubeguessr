import type { Meta, StoryObj } from '@storybook-vue/nuxt';
import AppFooter from '~/components/organisms/AppFooter.vue';

const meta = {
  title: 'Organisms/AppFooter',
  component: AppFooter,
  tags: ['autodocs'],
  argTypes: {
    containerSize: { control: 'select', options: ['xs', 'sm', 'md', 'lg', 'xl', 'full'] },
  },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof AppFooter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Narrow: Story = {
  args: { containerSize: 'md' },
};
