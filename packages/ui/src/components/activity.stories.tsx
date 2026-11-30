import { expect } from "storybook/test";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { ActivityBadge, ActivityCount } from "./activity.tsx";

const meta = {
  title: "Components/Activity",
  component: ActivityBadge,
  args: { activity: "asked", children: "Asked you" },
} satisfies Meta<typeof ActivityBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AskedYou: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Asked you")).toBeVisible();
  },
};

export const Every: Story = {
  render: () => (
    <div class="flex flex-wrap items-center gap-2">
      <ActivityBadge activity="asked">Asked you</ActivityBadge>
      <ActivityBadge activity="stalled">Stalled</ActivityBadge>
      <ActivityBadge activity="your-turn">Your turn</ActivityBadge>
      <ActivityBadge activity="working">Working</ActivityBadge>
      <ActivityBadge activity="idle">Idle</ActivityBadge>
    </div>
  ),
};

export const Counted: Story = {
  render: () => (
    <span class="flex items-center gap-3">
      <ActivityCount activity="asked" count={1} label="1 asked you" />
      <ActivityCount activity="stalled" count={2} label="2 stalled" />
      <ActivityCount activity="working" count={1} label="1 working" />
    </span>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByText("2 stalled")).toBeInTheDocument();
  },
};
