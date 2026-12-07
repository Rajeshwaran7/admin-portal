import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '@/shared/components/ui/button';

const meta: Meta<typeof Button> = {
  title: 'UI/Button',
  component: Button,
  args: {
    children: 'Save Changes',
  },
};

export default meta;
type Story = StoryObj<typeof Button>;

export const Primary: Story = {
  args: { variant: 'default' },
};

export const Destructive: Story = {
  args: { variant: 'destructive', children: 'Delete Account' },
};

export const Loading: Story = {
  args: { isLoading: true, children: 'Saving...' },
};
