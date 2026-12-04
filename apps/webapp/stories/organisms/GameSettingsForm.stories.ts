import type { Meta, StoryObj } from '@storybook-vue/nuxt';
import GameSettingsForm from '~/components/organisms/GameSettingsForm.vue';
import { GameRefusalReason } from '~/types';

const meta = {
  title: 'Organisms/GameSettingsForm',
  component: GameSettingsForm,
  tags: ['autodocs'],
  parameters: { layout: 'centered' },
  args: { summary: { videoCount: 42, channelCount: 7 } },
  argTypes: {
    pending: { control: 'boolean' },
    refusal: {
      control: 'select',
      options: [null, ...Object.values(GameRefusalReason)],
    },
  },
} satisfies Meta<typeof GameSettingsForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Guess the channel is disabled, with the reason beside it. */
export const SingleChannelPlaylist: Story = {
  args: { summary: { videoCount: 42, channelCount: 1 } },
};

/** More rounds than videos is refused beside the round count as soon as it is typed. */
export const SmallPlaylist: Story = {
  args: { summary: { videoCount: 3, channelCount: 2 } },
};

export const Creating: Story = { args: { pending: true } };

export const ImportExpired: Story = { args: { refusal: GameRefusalReason.ImportNotFound } };

export const ServerUnavailable: Story = { args: { refusal: GameRefusalReason.Unavailable } };
