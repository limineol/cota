import { expect } from "storybook/test";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { Skeleton } from "./skeleton.tsx";

const meta = {
  title: "Components/Skeleton",
  component: Skeleton,
} satisfies Meta<typeof Skeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ALine: Story = {
  args: { class: "w-80" },
  play: async ({ canvasElement }) => {
    const held = canvasElement.querySelector("[data-slot=skeleton]");
    await expect(held).toHaveAttribute("aria-hidden", "true");
  },
};

export const AFigure: Story = {
  render: () => (
    <div class="flex w-44 flex-col gap-2">
      <Skeleton class="w-20" />
      <Skeleton class="h-6 w-28" />
      <Skeleton class="w-full" />
    </div>
  ),
};
