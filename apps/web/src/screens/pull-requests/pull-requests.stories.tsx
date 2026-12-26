import { expect, waitFor, within } from "storybook/test";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { page } from "#stories/page.tsx";
import {
  everyGroup,
  failedSince,
  hubFailed,
  loadingPullRequests,
  longTitle,
  neverRead,
  noneOpen,
  notSetUp,
  partOfMany,
  worded,
} from "#stories/pull-requests.ts";

const meta = { title: "Screens/Pull requests" } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const rowsOf = (region: HTMLElement) =>
  within(region)
    .getAllByRole("listitem")
    .map((row) => row.textContent ?? "");

const tooltip = () =>
  document.querySelector<HTMLElement>("[data-slot=tooltip-content]");

export const ByWhoseMove: Story = {
  ...page("/pull-requests", everyGroup),
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByText("10 open, 2 waiting on you, read 5m ago"),
    ).toBeVisible();
    const panel = canvas.getByRole("region", { name: "Pull requests" });
    await expect(
      within(panel)
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual(["Your move", "Needs fixing", "Waiting on others"]);
    const yours = rowsOf(canvas.getByRole("region", { name: "Your move" }));
    await expect(yours[0]).toMatch(/api #88Ready to merge/);
    await expect(yours[1]).toMatch(/api #89Nobody is asked to review/);
    await expect(
      rowsOf(canvas.getByRole("region", { name: "Waiting on others" }))[1],
    ).toMatch(/mail #12Waiting for a reviewana, bo and 2 more, 5h 0m ago/);
    await expect(canvas.getByRole("link", { name: "api #88" })).toHaveAttribute(
      "href",
      "https://github.com/acme/api/pull/88",
    );
    await expect(
      canvas.getByRole("link", { name: /Needs fixing 2/ }),
    ).toHaveTextContent("Quietest for 3d 0h");
  },
};

const reasonsShown: NonNullable<Story["play"]> = async ({ canvas }) => {
  const yours = await canvas.findByRole("region", { name: "Your move" });
  await expect(rowsOf(yours)[0]).toMatch(/api #101Ready if its checks passed/);
  await expect(rowsOf(yours)[0]).toMatch(/Checks not readable with this token/);
  await expect(rowsOf(yours)[1]).toMatch(/api #102Behind main/);
  const fixes = rowsOf(canvas.getByRole("region", { name: "Needs fixing" }));
  await expect(fixes[0]).toMatch(
    /Conflicts with billing-grid-with-filters-totals-and-a-sticky-head/,
  );
  await expect(fixes[1]).toMatch(
    /end-to-end \/ browsers \(webkit, phone, shard 3 of 8\) failed/,
  );
  await expect(fixes[2]).toMatch(/web #1053 checks failed/);
  await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
    window.innerWidth,
  );
};

export const ReasonsByName: Story = {
  ...page("/pull-requests", worded),
  play: reasonsShown,
};

export const NarrowReasonsByName: Story = {
  ...page("/pull-requests", worded),
  globals: { viewport: { value: "mobile2" } },
  play: reasonsShown,
};

export const CutOffTitles: Story = {
  ...page("/pull-requests", everyGroup),
  play: async ({ canvas, userEvent }) => {
    const short = await canvas.findByRole("link", {
      name: "Cache the search facets",
    });
    await userEvent.hover(short);
    await new Promise((resolve) => setTimeout(resolve, 500));
    await expect(tooltip()).toBeNull();
    await userEvent.hover(canvas.getByRole("link", { name: longTitle }));
    await waitFor(() => expect(tooltip()).toHaveTextContent(longTitle));
    await userEvent.hover(canvas.getByText(/^ana, bo and 2 more/));
    await waitFor(() =>
      expect(tooltip()).toHaveTextContent("ana, bo, chidi, mail-team"),
    );
  },
};

export const OneOwner: Story = {
  ...page("/pull-requests", everyGroup),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Owner" }));
    await userEvent.click(
      await within(document.body).findByRole("menuitemcheckbox", {
        name: /orchard/,
      }),
    );
    await userEvent.keyboard("{Escape}");
    await expect(
      await canvas.findByText("2 open, 0 waiting on you, read 5m ago"),
    ).toBeVisible();
  },
};

export const OwnerWithNoneLeft: Story = {
  ...page("/pull-requests?owner=gone", everyGroup),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: /Owner/ }));
    await userEvent.click(
      await within(document.body).findByRole("menuitemcheckbox", {
        name: /gone/,
      }),
    );
    await userEvent.keyboard("{Escape}");
    await expect(
      await canvas.findByText("10 open, 2 waiting on you, read 5m ago"),
    ).toBeVisible();
  },
};

export const DraftsWithAStack: Story = {
  ...page("/pull-requests?view=drafts", everyGroup),
  play: async ({ canvas }) => {
    const drafts = await canvas.findByRole("region", { name: "Drafts" });
    const rows = within(drafts).getAllByRole("listitem");
    await expect(rows.map((row) => row.hasAttribute("data-under"))).toEqual([
      false,
      true,
    ]);
    await expect(rows[1]).toHaveTextContent("Failed: test");
  },
};

export const Stale: Story = {
  ...page("/pull-requests?view=stale", everyGroup),
  play: async ({ canvas }) => {
    await expect(
      rowsOf(
        await canvas.findByRole("region", { name: "Untouched for 14 days" }),
      ),
    ).toHaveLength(1);
  },
};

export const Empty: Story = {
  ...page("/pull-requests", noneOpen),
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByText("No pull request here."),
    ).toBeVisible();
  },
};

export const Loading: Story = {
  ...page("/pull-requests", loadingPullRequests),
};

export const MoreThanGitHubGives: Story = {
  ...page("/pull-requests", partOfMany),
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByText(/more open than GitHub gives/),
    ).toBeVisible();
  },
};

export const FailedOverAGoodReading: Story = {
  ...page("/pull-requests", failedSince),
  play: async ({ canvas }) => {
    const alert = await canvas.findByRole("alert");
    await expect(alert).toHaveTextContent("The hub could not read GitHub.");
    await expect(alert).toHaveTextContent("GitHub answered 502.");
    await expect(canvas.getByRole("link", { name: "api #88" })).toBeVisible();
  },
};

export const NeverRead: Story = {
  ...page("/pull-requests", neverRead),
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "GitHub answered 502.",
    );
  },
};

export const HubFailed: Story = {
  ...page("/pull-requests", hubFailed),
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByText("The hub could not read the pull requests."),
    ).toBeVisible();
  },
};

export const NotConfigured: Story = {
  ...page("/pull-requests", notSetUp),
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByText("The hub has no GitHub token."),
    ).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Owner" })).toBeNull();
  },
};

export const Narrow: Story = {
  ...page("/pull-requests", everyGroup),
  globals: { viewport: { value: "mobile2" } },
  play: async ({ canvas }) => {
    await canvas.findByRole("link", { name: "api #88" });
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      window.innerWidth,
    );
  },
};
