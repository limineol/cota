import { expect } from "storybook/test";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { TaskStatus } from "./task-status.tsx";

const meta = {
  title: "Components/TaskStatus",
  component: TaskStatus,
  args: { status: "in-progress", label: "In progress" },
} satisfies Meta<typeof TaskStatus>;

export default meta;
type Story = StoryObj<typeof meta>;

export const InProgress: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("img", { name: "In progress" }),
    ).toBeVisible();
  },
};

export const Every: Story = {
  render: () => (
    <div class="flex flex-col gap-2 text-sm text-text">
      <span class="flex items-center gap-2">
        <TaskStatus status="todo" />
        To do
      </span>
      <span class="flex items-center gap-2">
        <TaskStatus status="in-progress" />
        In progress
      </span>
      <span class="flex items-center gap-2">
        <TaskStatus status="done" />
        Done
      </span>
      <span class="flex items-center gap-2">
        <TaskStatus status="dropped" />
        Dropped
      </span>
      <span class="flex items-center gap-3 text-3xl font-semibold">
        <TaskStatus status="in-progress" label="In progress" size="lg" />
        Beside a title
      </span>
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("img")).toHaveLength(1);
  },
};
