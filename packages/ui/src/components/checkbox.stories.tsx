import { createSignal } from "solid-js";
import { expect } from "storybook/test";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { Checkbox } from "./checkbox.tsx";

function Labelled(props: { initial?: boolean; disabled?: boolean }) {
  const [checked, setChecked] = createSignal(() => props.initial ?? false);
  return (
    <label class="flex items-center gap-2 text-sm">
      <Checkbox
        checked={checked()}
        onCheckedChange={setChecked}
        disabled={props.disabled ?? false}
      />
      Only sessions with errors
    </label>
  );
}

const meta = {
  title: "Components/Checkbox",
  component: Labelled,
} satisfies Meta<typeof Labelled>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unticked: Story = {
  play: async ({ canvas, userEvent }) => {
    const box = canvas.getByRole("checkbox", {
      name: "Only sessions with errors",
    });
    await expect(box).not.toBeChecked();
    await userEvent.click(canvas.getByText("Only sessions with errors"));
    await expect(box).toBeChecked();
    await userEvent.keyboard(" ");
    await expect(box).not.toBeChecked();
  },
};

export const Ticked: Story = { args: { initial: true } };

export const Disabled: Story = { args: { initial: true, disabled: true } };
