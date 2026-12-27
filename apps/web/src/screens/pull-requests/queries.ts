import { type Client, useApiQuery } from "#shared/api.ts";

const readPullRequests = (client: Client) => client["pull-requests"].list();

/** The owner's open pull requests, as the hub read them last. */
export const usePullRequests = () =>
  useApiQuery(() => ({
    key: ["pull-requests"],
    call: readPullRequests,
    refetchInterval: 60_000,
  }));

export type PullRequestsAnswer = NonNullable<
  ReturnType<typeof usePullRequests>["data"]
>;
export type PullRequest = PullRequestsAnswer["pullRequests"][number];
