import { expect, within } from "storybook/test";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { ActivityBadge, ActivityCount } from "./activity.tsx";
import { Check, GitPullRequest } from "./icons.tsx";
import { ListPanel, ListPanelFoot } from "./list-panel.tsx";
import {
  LinkChip,
  ReadyFlag,
  TaskGroup,
  TaskGroupHead,
  TaskList,
  TaskNumber,
  TaskRow,
  TaskRowLine,
  TaskRowNote,
  TaskRows,
  TaskTitle,
} from "./task-list.tsx";
import { TaskStatus } from "./task-status.tsx";
import { TodoMeter } from "./todo-meter.tsx";

const meta = { title: "Components/TaskList" } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Grouped: Story = {
  render: () => (
    <ListPanel aria-label="Tasks">
      <TaskList>
        <TaskGroup aria-labelledby="in-progress">
          <TaskGroupHead headingId="in-progress" count="2">
            <TaskStatus status="in-progress" />
            In progress
          </TaskGroupHead>
          <TaskRows>
            <TaskRow
              aside={
                <>
                  <ActivityCount
                    activity="asked"
                    count={1}
                    label="1 asked you"
                  />
                  <TodoMeter ticked={2} all={3} label="Todos ticked" />
                  <span class="w-16 text-right">6m ago</span>
                </>
              }
            >
              <TaskRowLine>
                <TaskStatus status="in-progress" label="In progress" />
                <TaskNumber>#12</TaskNumber>
                <TaskTitle href="#12">Retry failed webhooks</TaskTitle>
                <LinkChip href="#pr" icon={<GitPullRequest />}>
                  api#88
                </LinkChip>
              </TaskRowLine>
              <TaskRowNote class="@2xl/panel:hidden">
                In progress · todos 2 of 3 · 6m ago
              </TaskRowNote>
            </TaskRow>
            <TaskRow under>
              <TaskRowLine>
                <TaskTitle href="#session">
                  Retry the webhook sender on connection resets
                </TaskTitle>
              </TaskRowLine>
              <TaskRowNote>
                Claude Code · Desk
                <ActivityBadge activity="asked">Asked you</ActivityBadge>
              </TaskRowNote>
            </TaskRow>
            <TaskRow>
              <TaskRowLine>
                <TaskStatus status="in-progress" label="In progress" />
                <TaskNumber>#15</TaskNumber>
                <TaskTitle href="#15">Find why search is slow</TaskTitle>
                <ReadyFlag>
                  <Check aria-hidden="true" class="size-3" />
                  Ready to set done
                </ReadyFlag>
              </TaskRowLine>
            </TaskRow>
          </TaskRows>
        </TaskGroup>
        <TaskGroup aria-labelledby="dropped">
          <TaskGroupHead headingId="dropped" count="1">
            <TaskStatus status="dropped" />
            Dropped
          </TaskGroupHead>
          <TaskRows>
            <TaskRow>
              <TaskRowLine>
                <TaskStatus status="dropped" label="Dropped" />
                <TaskNumber>#9</TaskNumber>
                <TaskTitle href="#9" quiet>
                  Drop the legacy export
                </TaskTitle>
              </TaskRowLine>
            </TaskRow>
          </TaskRows>
        </TaskGroup>
      </TaskList>
      <ListPanelFoot>3 tasks, 2 open</ListPanelFoot>
    </ListPanel>
  ),
  play: async ({ canvas }) => {
    const tasks = canvas.getByRole("region", { name: "Tasks" });
    await expect(
      within(tasks)
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual(["In progress", "Dropped"]);
    await expect(within(tasks).getAllByRole("listitem")).toHaveLength(4);
  },
};
