import { expect, within } from "storybook/test";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { boardOfSix, failedBoard, loadingBoard } from "#stories/board.ts";
import { answer, asked, at, once } from "#stories/fake-api.ts";
import { page } from "#stories/page.tsx";

const meta = { title: "Screens/Task" } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const ATask: Story = {
  ...page("/board/12", boardOfSix),
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByRole("heading", { name: "Retry failed webhooks" }),
    ).toBeVisible();
    await expect(canvas.getByText("2 of 3 ticked")).toBeVisible();
    await expect(canvas.getByRole("link", { name: "api#88" })).toHaveAttribute(
      "href",
      "https://github.com/acme/api/pull/88",
    );
    const sessions = canvas.getByRole("table", { name: "Sessions" });
    await expect(within(sessions).getAllByRole("row")).toHaveLength(4);
    await expect(
      await canvas.findByText(/ticked “Cap the retries”/),
    ).toBeVisible();
    await expect(
      canvas.getByText(
        /renamed it “Retry failed webhooks”, from “Webhook retries”/,
      ),
    ).toBeVisible();
    await expect(
      canvas.queryByRole("button", { name: "Set done" }),
    ).not.toBeInTheDocument();
  },
};

export const OffersDone: Story = {
  ...page("/board/15", [
    asked(
      at(
        once(
          answer("tasks", "edit", {
            number: 15,
            task: null,
            title: "Find why search is slow",
            notes: "",
            status: "done",
            rank: "c",
            todos: [],
            links: [],
            sessions: [],
            subtasks: [],
          }),
        ),
        "/api/tasks/15",
      ),
      (body) =>
        typeof body === "object" &&
        body !== null &&
        "status" in body &&
        body.status === "done",
    ),
    ...boardOfSix,
  ]),
  play: async ({ canvas, userEvent }) => {
    const done = await canvas.findByRole("button", { name: "Set done" });
    await expect(
      canvas.getByText("Every todo is ticked and every subtask closed."),
    ).toBeVisible();
    await userEvent.click(done);
  },
};

export const ASubtask: Story = {
  ...page("/board/13", boardOfSix),
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByRole("link", { name: "#12 Retry failed webhooks" }),
    ).toHaveAttribute("href", "/board/12");
  },
};

export const NoSuchTask: Story = {
  ...page("/board/99", boardOfSix),
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByText("There is no such task."),
    ).toBeVisible();
  },
};

export const Loading: Story = {
  ...page("/board/12", loadingBoard),
};

export const Failed: Story = {
  ...page("/board/12", failedBoard),
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByText("The hub could not read this task."),
    ).toBeVisible();
  },
};

export const Narrow: Story = {
  ...page("/board/12", boardOfSix),
  globals: { viewport: { value: "mobile2" } },
};
