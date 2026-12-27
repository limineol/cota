import { expect, screen, waitFor } from "storybook/test";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import {
  ChecksDot,
  DiffSize,
  PullRequestLink,
  WholeText,
} from "./pull-request.tsx";
import { TaskTitle } from "./task-list.tsx";

const meta = { title: "Components/PullRequest" } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const tooltip = () =>
  document.querySelector<HTMLElement>("[data-slot=tooltip-content]");

export const Checks: Story = {
  render: () => (
    <div class="flex items-center gap-4">
      <ChecksDot state="passed" label="Checks passed" />
      <ChecksDot state="running" label="Checks running" />
      <ChecksDot state="failed" label="Failed: build, lint" />
      <ChecksDot state="none" label="No checks" />
      <ChecksDot state="unknown" label="Checks not readable with this token" />
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await waitFor(() => expect(tooltip()).toHaveTextContent("Checks passed"));
    await userEvent.hover(canvas.getByText("Failed: build, lint"));
    await waitFor(() =>
      expect(tooltip()).toHaveTextContent("Failed: build, lint"),
    );
    await userEvent.hover(
      canvas.getByText("Checks not readable with this token"),
    );
    await waitFor(() =>
      expect(tooltip()).toHaveTextContent(
        "Checks not readable with this token",
      ),
    );
  },
};

export const LinkAndSize: Story = {
  render: () => (
    <div class="flex items-center gap-4">
      <PullRequestLink href="https://github.com/acme/api/pull/88">
        api #88
      </PullRequestLink>
      <DiffSize added="1,204" removed="37" />
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "api #88" })).toHaveAttribute(
      "href",
      "https://github.com/acme/api/pull/88",
    );
    await expect(canvas.getByText("+1,204")).toBeVisible();
    await expect(canvas.getByText("−37")).toBeVisible();
  },
};

const long = "Retry the webhook sender when the receiver resets the connection";
const short = "Fix a typo";

export const CutOff: Story = {
  render: () => (
    <div class="flex w-48 flex-col gap-2">
      {[long, short].map((text) => (
        <WholeText
          whole={text}
          render={(props) => (
            <TaskTitle {...props} href="#title">
              {text}
            </TaskTitle>
          )}
        />
      ))}
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await expect(canvas.getByRole("link", { name: long })).toHaveFocus();
    await waitFor(() => expect(tooltip()).toHaveTextContent(long));
    await userEvent.tab();
    await waitFor(() => expect(tooltip()).toBeNull());
    await userEvent.hover(canvas.getByRole("link", { name: short }));
    await new Promise((resolve) => setTimeout(resolve, 500));
    await expect(screen.queryAllByText(short)).toHaveLength(1);
    await userEvent.hover(canvas.getByRole("link", { name: long }));
    await waitFor(() => expect(tooltip()).toHaveTextContent(long));
  },
};
