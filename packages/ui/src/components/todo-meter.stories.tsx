import { expect } from "storybook/test";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { TodoMeter } from "./todo-meter.tsx";

const meta = {
  title: "Components/TodoMeter",
  component: TodoMeter,
  args: { ticked: 2, all: 3, label: "Todos ticked" },
} satisfies Meta<typeof TodoMeter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Some: Story = {
  play: async ({ canvas }) => {
    const meter = canvas.getByRole("meter", { name: "Todos ticked" });
    await expect(meter).toHaveAttribute("aria-valuetext", "2 of 3");
  },
};

export const All: Story = { args: { ticked: 4, all: 4 } };

export const Many: Story = {
  args: { ticked: 13, all: 40 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("13/40")).toBeVisible();
  },
};

export const Large: Story = { args: { size: "md" } };
