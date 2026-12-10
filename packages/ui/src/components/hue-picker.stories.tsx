import { createSignal } from "solid-js";
import { expect, within } from "storybook/test";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import type { Hue } from "#lib/hue.ts";
import { type HueChoice, HuePicker, HueSwatch } from "./hue-picker.tsx";

const choices: ReadonlyArray<HueChoice> = [
  { value: 1, label: "Orange" },
  { value: 2, label: "Blue" },
  { value: 3, label: "Green" },
  { value: 4, label: "Purple" },
  { value: 5, label: "Teal" },
  { value: 6, label: "Rose" },
  { value: 7, label: "Indigo" },
  { value: 8, label: "Forest" },
  { value: "ink", label: "Ink" },
  { value: "neutral", label: "Neutral" },
];

const meta = {
  title: "Components/HuePicker",
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const PickAndReset: Story = {
  render: () => {
    const [chosen, setChosen] = createSignal<Hue | null>(null);
    return (
      <HuePicker
        label="Colour of personal"
        value={chosen() ?? 1}
        chosen={chosen() !== null}
        choices={choices}
        onValueChange={(hue) => setChosen(hue)}
        onReset={() => setChosen(null)}
      />
    );
  },
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole("button", { name: /^Colour of personal/ });
    await expect(trigger).toHaveTextContent("Orange");
    await userEvent.click(trigger);

    const group = await within(document.body).findByRole("group", {
      name: "Colour of personal",
    });
    await expect(within(document.body).getByText("Automatic")).toBeVisible();
    await userEvent.click(within(group).getByRole("button", { name: "Ink" }));
    await expect(trigger).toHaveTextContent("Ink");

    await userEvent.click(trigger);
    const reset = await within(document.body).findByRole("button", {
      name: "Reset to automatic",
    });
    await userEvent.click(reset);
    await expect(trigger).toHaveTextContent("Orange");
  },
};

export const ReadOnlySwatch: Story = {
  render: () => (
    <div class="flex flex-wrap items-center gap-4">
      {choices.map((choice) => (
        <HueSwatch hue={choice.value} label={choice.label} />
      ))}
    </div>
  ),
};
