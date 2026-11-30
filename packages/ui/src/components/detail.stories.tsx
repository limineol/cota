import { expect } from "storybook/test";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { ActivityBadge } from "./activity.tsx";
import {
  Detail,
  DetailAside,
  DetailMain,
  DetailPanel,
  Properties,
  Property,
} from "./detail.tsx";
import { TaskStatus } from "./task-status.tsx";
import { TodoMeter } from "./todo-meter.tsx";

const meta = { title: "Components/Detail" } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithProperties: Story = {
  render: () => (
    <div class="@container">
      <Detail>
        <DetailAside>
          <DetailPanel heading="Properties" headingId="properties">
            <Properties>
              <Property name="Status">
                <TaskStatus status="in-progress" />
                In progress
              </Property>
              <Property name="Todos">
                <TodoMeter ticked={3} all={4} label="Todos ticked" />
              </Property>
              <Property name="Sessions">
                <ActivityBadge activity="asked">1 asked you</ActivityBadge>
                <ActivityBadge activity="working">1 working</ActivityBadge>
              </Property>
            </Properties>
          </DetailPanel>
        </DetailAside>
        <DetailMain>
          <DetailPanel heading="Notes" headingId="notes">
            <p class="m-0 text-lg text-text">
              The sender drops events on ECONNRESET.
            </p>
          </DetailPanel>
          <DetailPanel
            heading="Todos"
            headingId="todos"
            count="3 of 4 ticked"
            end={<TodoMeter ticked={3} all={4} label="Ticked" size="md" />}
          >
            <p class="m-0 text-sm text-text-3">The list goes here.</p>
          </DetailPanel>
        </DetailMain>
      </Detail>
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("region", { name: "Properties" }),
    ).toBeVisible();
    await expect(canvas.getByText("Status")).toBeVisible();
  },
};
