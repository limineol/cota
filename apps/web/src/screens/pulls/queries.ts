import { useQuery } from "#shared/query.tsx";

/** Whose move a pull request waits for, or why it is set aside. */
export type Group = "you" | "fix" | "waiting" | "draft" | "stale";

export interface Pull {
  readonly id: string;
  readonly repo: string;
  readonly number: number;
  readonly title: string;
  readonly url: string;
  readonly group: Group;
  /** The reason for its group, in words. */
  readonly why: string;
  readonly checks: {
    readonly passed: number;
    readonly failing: ReadonlyArray<string>;
    readonly running: number;
  };
  readonly asked: ReadonlyArray<string>;
  readonly askedAt: string | null;
  readonly additions: number;
  readonly deletions: number;
  readonly updatedAt: string;
  /** The open pull request its branch starts from, when it is stacked. */
  readonly on: string | null;
}

export interface PullsAnswer {
  readonly readAt: string;
  readonly pulls: ReadonlyArray<Pull>;
}

/* Prototype: the hub has no such endpoint yet, so this is not in its typed API. */
const readPulls = async (): Promise<PullsAnswer> => {
  const response = await fetch("/api/pull-requests");
  if (!response.ok) throw new Error(`The hub answered ${response.status}`);
  return response.json();
};

export const usePulls = () =>
  useQuery<PullsAnswer, Error>(() => ({
    queryKey: ["pulls"],
    queryFn: readPulls,
    refetchInterval: 60_000,
  }));
