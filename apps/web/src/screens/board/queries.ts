import { type Client, useApiQuery } from "#shared/api.ts";

export const boardKey = ["board"];

const readBoard = (client: Client) => client.tasks.board();

/** Every task, the sessions filed under them, and the sessions filed nowhere that wait on the owner. */
export const useBoard = () =>
  useApiQuery(() => ({
    key: [...boardKey, "read"],
    call: readBoard,
    refetchInterval: 60_000,
  }));

export type BoardAnswer = NonNullable<ReturnType<typeof useBoard>["data"]>;
export type BoardTask = BoardAnswer["tasks"][number];
export type BoardSubtask = BoardTask["subtasks"][number];
export type BoardSession = BoardAnswer["sessions"][number];

/** A task's latest changes, its subtasks' among them, newest first. */
export const useHistory = (task: () => number) =>
  useApiQuery(() => {
    const number = task();
    return {
      key: [...boardKey, "history", number],
      call: (client: Client) =>
        client.tasks.history({ query: { task: number, limit: historyShown } }),
      refetchInterval: 60_000,
    };
  });

/** The changes a task's page shows. */
export const historyShown = 100;

export type TaskChange = NonNullable<
  ReturnType<typeof useHistory>["data"]
>["changes"][number];
