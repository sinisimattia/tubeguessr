import type { Meta, StoryObj } from '@storybook-vue/nuxt';
import PlaylistLinkForm from '~/components/organisms/PlaylistLinkForm.vue';
import { PlaylistImportFailure } from '~/types';

const meta = {
  title: 'Organisms/PlaylistLinkForm',
  component: PlaylistLinkForm,
  tags: ['autodocs'],
  parameters: { layout: 'centered' },
  argTypes: {
    pending: { control: 'boolean' },
    failure: {
      control: 'select',
      options: [null, ...Object.values(PlaylistImportFailure)],
    },
  },
} satisfies Meta<typeof PlaylistLinkForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Importing: Story = { args: { pending: true } };

export const Imported: Story = { args: { summary: { videoCount: 42, channelCount: 7 } } };

export const InvalidLink: Story = { args: { failure: PlaylistImportFailure.InvalidLink } };

export const NoPlayableVideos: Story = {
  args: { failure: PlaylistImportFailure.NoPlayableVideos },
};

export const YouTubeUnavailable: Story = { args: { failure: PlaylistImportFailure.Unavailable } };

export const RateLimited: Story = { args: { failure: PlaylistImportFailure.RateLimited } };
