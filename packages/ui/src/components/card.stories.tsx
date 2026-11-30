import { expect } from "storybook/test";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { Button } from "./button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./card.tsx";
import { Input } from "./input.tsx";
import { Label } from "./label.tsx";

const meta = {
  title: "Components/Card",
  component: Card,
  decorators: [
    (Story) => (
      <div class="max-w-sm">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithAForm: Story = {
  render: () => (
    <Card>
      <CardHeader>
        <CardTitle>Owner password</CardTitle>
        <CardDescription>
          The one the hub's configuration names.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div class="flex flex-col gap-1.5">
          <Label for="password">Password</Label>
          <Input id="password" type="password" />
        </div>
        <Button>Sign in</Button>
      </CardContent>
    </Card>
  ),
};

export const AsThePageHeading: Story = {
  render: () => (
    <Card>
      <CardHeader>
        <CardTitle render={(props) => <h1 {...props} />}>Cota</CardTitle>
        <CardDescription>
          Sign in to read this hub's pools, quota windows and request log.
        </CardDescription>
      </CardHeader>
    </Card>
  ),
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("heading", { level: 1, name: "Cota" }),
    ).toBeVisible();
  },
};

export const Compact: Story = {
  render: () => (
    <Card size="compact" class="max-w-md">
      <CardTitle>Where the tokens went</CardTitle>
      <CardDescription>
        A compact card is one of several in a section.
      </CardDescription>
    </Card>
  ),
};
