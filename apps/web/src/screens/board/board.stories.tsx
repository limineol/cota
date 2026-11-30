import { expect, within } from "storybook/test";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import {
  boardOfSix,
  emptyBoard,
  failedBoard,
  loadingBoard,
  nothingWaiting,
} from "#stories/board.ts";
import { locationShown, page } from "#stories/page.tsx";

const meta = { title: "Screens/Board" } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const rowTexts = (table: HTMLElement) =>
  within(table)
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.textContent ?? "");

export const WaitingOnYou: Story = {
  ...page("/board", boardOfSix),
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByText("4 tasks open, 2 waiting on you"),
    ).toBeVisible();
    const waiting = canvas.getByRole("table", { name: "Waiting on you" });
    const rows = rowTexts(waiting);
    await expect(rows).toHaveLength(5);
    await expect(rows[0]).toMatch(/^#12Retry failed webhooks/);
    await expect(rows[1]).toMatch(/Asked you.*Retry the webhook sender/);
    await expect(rows[2]).toMatch(/Stalled.*Back off when the receiver/);
    await expect(rows[3]).toMatch(/^#4Resize images/);
    await expect(rows[4]).toMatch(/Asked you.*Resize uploads in a worker/);
    const unfiled = canvas.getByRole("table", { name: "Filed nowhere" });
    const nowhere = rowTexts(unfiled);
    await expect(nowhere).toHaveLength(2);
    await expect(nowhere[0]).toMatch(/Asked you.*staging deploy/);
    await expect(nowhere[1]).toMatch(/Stalled.*Rename the billing tables/);
    await expect(
      within(waiting).getByRole("link", { name: "Retry failed webhooks" }),
    ).toHaveAttribute("href", "/board/12");
  },
};

export const AllTasks: Story = {
  ...page("/board?view=all", boardOfSix),
  play: async ({ canvas }) => {
    const tasks = await canvas.findByRole("table", { name: "Tasks" });
    const rows = rowTexts(tasks);
    await expect(rows.map((row) => row.match(/^#(\d+)/)?.[1])).toEqual([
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

export const DoneInPlace: Story = {
  ...page("/board?view=all", boardOfSix),
  play: async ({ canvas, userEvent }) => {
    await canvas.findByRole("table", { name: "Tasks" });
    await userEvent.click(
      canvas.getByRole("switch", { name: "Done and dropped in place" }),
    );
    await expect(locationShown().search).toEqual({
      view: "all",
      closed: "in-place",
    });
    const rows = rowTexts(canvas.getByRole("table", { name: "Tasks" }));
    await expect(rows.map((row) => row.match(/^#(\d+)/)?.[1])).toEqual([
      "2",
      "12",
      "13",
      "15",
      "16",
      "17",
      "4",
      "7",
      "9",
    ]);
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
