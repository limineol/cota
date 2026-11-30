import { Option, Result } from "effect";
import { pathOf } from "#03-domain/memory.ts";
import type { Variables } from "#03-domain/system.ts";

/** The methods `cota tasks send` sends: every change of the tasks' endpoints. */
export const methods = ["POST", "PATCH", "PUT", "DELETE"] as const;

export type Method = (typeof methods)[number];

const endpoints = [
  /^\/api\/tasks(?:\/[^/]+(?:\/(?:todos|links))?)?$/,
  /^\/api\/todos\/[^/]+$/,
  /^\/api\/task-links\/[^/]+$/,
  /^\/api\/filings\/[^/]+$/,
  /^\/api\/task-changes$/,
];

/** Reads a path of `cota tasks`: a path `cota memory get` takes, of one of the tasks' endpoints. */
export const taskPathOf = (path: string): Result.Result<string, string> =>
  Result.flatMap(pathOf(path), (checked) =>
    endpoints.some((endpoint) => endpoint.test(checked))
      ? Result.succeed(checked)
      : Result.fail(
          `${path} is not a path of the tasks' endpoints: /api/tasks, /api/todos, /api/task-links, /api/filings or /api/task-changes`,
        ),
  );

/** Reads `cota tasks send`'s method, in any case. */
export const methodOf = (given: string): Result.Result<Method, string> => {
  const method = methods.find((each) => each === given.toUpperCase());
  return method === undefined
    ? Result.fail(
        `cota tasks send takes ${methods.slice(0, -1).join(", ")} or ${methods.at(-1)}, not ${given}; cota tasks get reads`,
      )
    : Result.succeed(method);
};

/** The variables a client gives the commands it runs its session id in, the request log's id of it, in the order they are read. */
export const sessionVariables = [
  "CLAUDE_CODE_SESSION_ID",
  "CODEX_SESSION_ID",
] as const;

/** The session `cota tasks` says a change is made in: the first of `sessionVariables` that is set and not blank. */
export const sessionOf = (variables: Variables): Option.Option<string> => {
  for (const name of sessionVariables) {
    const value = variables[name]?.trim();
    if (value !== undefined && value !== "") return Option.some(value);
  }
  return Option.none();
};
