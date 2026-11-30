import { createSignal } from "solid-js";
import { expect } from "storybook/test";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { FieldRule } from "./field-rule.tsx";
import { Input } from "./input.tsx";
import { Label } from "./label.tsx";

const meta = {
  title: "Components/FieldRule",
  component: FieldRule,
} satisfies Meta<typeof FieldRule>;

export default meta;
type Story = StoryObj<typeof meta>;

function Password(props: { initial: string }) {
  const [value, setValue] = createSignal(() => props.initial);
  return (
    <div class="flex max-w-80 flex-col gap-1.5">
      <Label for="new-password">New password</Label>
      <Input
        id="new-password"
        type="password"
        value={value()}
        aria-describedby="new-password-rule"
        onInput={(event) => setValue(event.currentTarget.value)}
      />
      <FieldRule id="new-password-rule" met={[...value()].length >= 12}>
        12 characters or more
      </FieldRule>
    </div>
  );
}

export const NotMetYet: Story = {
  args: { met: false },
  render: () => <Password initial="" />,
  play: async ({ canvas, userEvent }) => {
    const field = canvas.getByLabelText("New password");
    await expect(field).toHaveAccessibleDescription(
      /^12 characters or more\s?: not met yet$/,
    );
    await userEvent.type(field, "correct horse battery");
    await expect(field).toHaveAccessibleDescription(
      /^12 characters or more\s?: met$/,
    );
  },
};

export const Met: Story = {
  args: { met: true },
  render: () => <Password initial="correct horse battery" />,
};

export const Refused: Story = {
  args: { met: false },
  render: () => (
    <div class="flex max-w-80 flex-col gap-1.5">
      <Label for="short">New password</Label>
      <Input
        id="short"
        type="password"
        aria-invalid="true"
        defaultValue="horse"
      />
      <FieldRule met={false} refused>
        12 characters or more: this one is 5, so it was not sent.
      </FieldRule>
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      /this one is 5, so it was not sent/,
    );
  },
};
