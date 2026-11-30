import { expect, within } from "storybook/test";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import {
  boardOfSix,
  emptyBoard,
  failedBoard,
  loadingBoard,
  nothingWaiting,
} from "#stories/board.ts";
import { page } from "#stories/page.tsx";

const meta = { title: "Screens/Board" } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const rowTexts = (region: HTMLElement) =>
  within(region)
    .getAllByRole("listitem")
    .map((row) => row.textContent ?? "");

const headings = (region: HTMLElement) =>
  within(region)
    .getAllByRole("heading", { level: 2 })
    .map((heading) => heading.textContent ?? "");

export const WaitingOnYou: Story = {
  ...page("/board", boardOfSix),
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByText("4 tasks open, 2 waiting on you"),
    ).toBeVisible();
    const waiting = canvas.getByRole("region", { name: "Waiting on you" });
    const tasks = headings(waiting);
    await expect(tasks).toHaveLength(2);
    await expect(tasks[0]).toMatch(/#12Retry failed webhooks$/);
    await expect(tasks[1]).toMatch(/#4Resize images off the request path$/);
    const rows = rowTexts(waiting);
    await expect(rows).toHaveLength(3);
    await expect(rows[0]).toMatch(/^Retry the webhook sender.*Asked you/);
    await expect(rows[1]).toMatch(/^Back off when the receiver.*Stalled/);
    await expect(rows[2]).toMatch(/^Resize uploads in a worker.*Asked you/);
    const unfiled = canvas.getByRole("region", { name: "Filed nowhere" });
    const nowhere = rowTexts(unfiled);
    await expect(nowhere).toHaveLength(2);
    await expect(nowhere[0]).toMatch(/staging deploy.*Asked you/);
    await expect(nowhere[1]).toMatch(/Rename the billing tables.*Stalled/);
    await expect(
      within(waiting).getByRole("link", { name: "Retry failed webhooks" }),
    ).toHaveAttribute("href", "/board/12");
  },
};

export const AllTasks: Story = {
  ...page("/board?view=all", boardOfSix),
  play: async ({ canvas }) => {
    const tasks = await canvas.findByRole("region", { name: "Every task" });
    await expect(headings(tasks)).toEqual([
      "In progress",
      "To do",
      "Done",
      "Dropped",
    ]);
    const rows = rowTexts(tasks);
    await expect(rows.map((row) => row.match(/#(\d+)/)?.[1])).toEqual([
      "12",
      "13",
      "15",
      "16",
      "17",
      "4",
      "7",
      "2",
      "9",
    ]);
    await expect(rows[0]).toMatch(/2 of 3 · 1 of 1 in subtasks/);
    await expect(rows[0]).toMatch(/1 asked you, 1 stalled, 1 working/);
    await expect(rows[2]).toMatch(/Ready to set done/);
    await expect(rows[0]).not.toMatch(/Ready to set done/);
    await expect(canvas.getByText("6 tasks, 4 open")).toBeVisible();
  },
};

export const NothingWaiting: Story = {
  ...page("/board", nothingWaiting),
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByText("No task waits on you."),
    ).toBeVisible();
    await expect(
      canvas.queryByRole("table", { name: "Filed nowhere" }),
    ).not.toBeInTheDocument();
  },
};

export const NoTasks: Story = {
  ...page("/board", emptyBoard),
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByText("There are no tasks yet."),
    ).toBeVisible();
  },
};

export const Loading: Story = {
  ...page("/board", loadingBoard),
};

export const Failed: Story = {
  ...page("/board", failedBoard),
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByText("The hub could not read the board."),
    ).toBeVisible();
    await expect(
      canvas.getByRole("button", { name: "Try again" }),
    ).toBeVisible();
  },
};

export const Narrow: Story = {
  ...page("/board?view=all", boardOfSix),
  globals: { viewport: { value: "mobile2" } },
};

export const NarrowWaiting: Story = {
  ...page("/board", boardOfSix),
  globals: { viewport: { value: "mobile2" } },
};
