import { expect, within } from "storybook/test";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { Check, CirclePlus, Pencil } from "./icons.tsx";
import { Timeline, TimelineItem, TimelineMeta } from "./timeline.tsx";

const meta = { title: "Components/Timeline" } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Changes: Story = {
  render: () => (
    <Timeline aria-label="Changes" class="max-w-xl">
      <TimelineItem icon={<Check />}>
        <p class="m-0">
          <span class="font-medium text-text">agents</span> ticked “Cap the
          retries”
        </p>
        <TimelineMeta>5m ago · on Desk</TimelineMeta>
      </TimelineItem>
      <TimelineItem icon={<Pencil />}>
        <p class="m-0">
          <span class="font-medium text-text">You</span> renamed it “Retry
          failed webhooks”
        </p>
        <TimelineMeta>2h ago</TimelineMeta>
      </TimelineItem>
      <TimelineItem icon={<CirclePlus />}>
        <p class="m-0">
          <span class="font-medium text-text">agents</span> made the task
        </p>
        <TimelineMeta>3h ago · on Desk</TimelineMeta>
      </TimelineItem>
    </Timeline>
  ),
  play: async ({ canvas }) => {
    const changes = canvas.getByRole("list", { name: "Changes" });
    await expect(within(changes).getAllByRole("listitem")).toHaveLength(3);
  },
};
