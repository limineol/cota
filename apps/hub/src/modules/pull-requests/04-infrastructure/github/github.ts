import { BunHttpClient } from "@effect/platform-bun";
import {
  Array as Arr,
  DateTime,
  Duration,
  Effect,
  Layer,
  Option,
  type Redacted,
  Schema,
} from "effect";
import {
  type Headers,
  HttpClient,
  HttpClientRequest,
  type HttpClientResponse,
} from "effect/http";
import { GitHub } from "#modules/pull-requests/02-application/interfaces/github.ts";
import type { Check } from "#modules/pull-requests/03-domain/checks.ts";
import {
  isMergeUnknown,
  type PullRequest,
} from "#modules/pull-requests/03-domain/pull-request.ts";
import { ReadFailure } from "#modules/pull-requests/03-domain/readings.ts";
import hub from "#package.json" with { type: "json" };
import * as Answers from "./answers.ts";
import { checksQuery, detailsQuery, listQuery, mergeQuery } from "./queries.ts";

export const endpoint = "https://api.github.com/graphql";

const userAgent = `cota/${hub.version}`;

/** How long after it was sent a request is abandoned. */
const longestCall = Duration.seconds(30);

/** The furthest ahead a rate limit's end is believed. */
const longestLimit = Duration.hours(1);

/** The most GitHub's search gives, whatever it counts. */
const mostFound = 1000;

// GitHub gives up on the details of 50 with their checks.
const detailsAtOnce = 20;
const requestsAtOnce = 5;

// GitHub works out whether a pull request merges only once it is asked, and
// answers UNKNOWN until it has.
const mergesAtOnce = 100;
const mergeTries = 3;
const mergeWait = Duration.seconds(2);

const failure = (
  kind: ReadFailure["kind"],
  detail: string,
  retryAt: Option.Option<DateTime.Utc> = Option.none(),
) => new ReadFailure({ kind, detail, retryAt });

const wholeNumber = (value: string | undefined): Option.Option<number> =>
  value !== undefined && /^[0-9]+$/.test(value.trim())
    ? Option.some(Number(value))
    : Option.none();

const limitEndOf = (
  headers: Headers.Headers,
  now: DateTime.Utc,
): Option.Option<DateTime.Utc> => {
  const latest = DateTime.addDuration(now, longestLimit);
  const until = Option.orElse(
    Option.map(
      wholeNumber(headers["retry-after"]),
      (seconds) => DateTime.toEpochMillis(now) + seconds * 1000,
    ),
    () =>
      Option.map(
        wholeNumber(headers["x-ratelimit-reset"]),
        (seconds) => seconds * 1000,
      ),
  );
  return Option.map(until, (millis) =>
    millis >= DateTime.toEpochMillis(latest)
      ? latest
      : DateTime.makeUnsafe(millis),
  );
};

const rateLimited = ({ headers }: HttpClientResponse.HttpClientResponse) =>
  Effect.flatMap(DateTime.now, (now) =>
    Effect.fail(
      failure(
        "rate-limited",
        "GitHub's rate limit is reached.",
        limitEndOf(headers, now),
      ),
    ),
  );

const isLimit = ({ status, headers }: HttpClientResponse.HttpClientResponse) =>
  status === 429 ||
  (status === 403 &&
    (headers["x-ratelimit-remaining"] === "0" ||
      headers["retry-after"] !== undefined));

interface GraphQlError {
  readonly type?: string;
  readonly path?: ReadonlyArray<unknown>;
}

/** Whether an error says only that a pull request asked for by id is gone. */
const isGone = ({ type, path = [] }: GraphQlError) =>
  type === "NOT_FOUND" &&
  ((path.length === 2 && path[0] === "nodes") ||
    (path.length === 1 && path[0] === "node"));

/** Whether an error says only that the token may not read a check of one pull request: a fine-grained one never may. */
const isHiddenCheck = ({ type, path = [] }: GraphQlError) =>
  type === "FORBIDDEN" &&
  path.includes("statusCheckRollup") &&
  (path[0] === "node" || (path[0] === "nodes" && typeof path[1] === "number"));

/** An answer's data, and the errors it has beside it that do not fail a reading. */
interface Answer<A> {
  readonly data: A;
  readonly errors: ReadonlyArray<GraphQlError>;
}

/** Sends one of the adapter's queries and decodes its data, or says why not, as the pull requests spec's table of answers does. */
const querying =
  (http: HttpClient.HttpClient, url: string, token: Redacted.Redacted) =>
  <A>(
    query: string,
    variables: Schema.JsonObject,
    data: Schema.Codec<A, unknown>,
  ): Effect.Effect<Answer<A>, ReadFailure> =>
    Effect.gen(function* () {
      const response = yield* http
        .execute(
          HttpClientRequest.post(url).pipe(
            HttpClientRequest.bearerToken(token),
            HttpClientRequest.acceptJson,
            HttpClientRequest.setHeader("user-agent", userAgent),
            HttpClientRequest.bodyJsonUnsafe({ query, variables }),
          ),
        )
        .pipe(
          Effect.mapError(() =>
            failure("unreachable", "GitHub could not be reached."),
          ),
        );
      const { status } = response;
      if (status === 401) {
        return yield* failure("refused", "GitHub refused the token.");
      }
      if (isLimit(response)) return yield* rateLimited(response);
      if (status < 200 || status > 299) {
        return yield* failure("failed", `GitHub answered ${status}.`);
      }
      const text = yield* response.text.pipe(
        Effect.mapError(() =>
          failure("unreachable", "GitHub's answer broke off."),
        ),
      );
      const unreadable = () =>
        failure("unreadable", "GitHub's answer could not be read.");
      const envelope = yield* Schema.decodeEffect(Answers.Envelope)(text).pipe(
        Effect.mapError(unreadable),
      );
      const errors = envelope.errors ?? [];
      if (errors.some(({ type }) => type === "RATE_LIMITED")) {
        return yield* rateLimited(response);
      }
      if (errors.some(({ type }) => type === "INSUFFICIENT_SCOPES")) {
        return yield* failure(
          "refused",
          "The GitHub token lacks a scope: a classic one needs repo and read:org.",
        );
      }
      if (!errors.every((error) => isGone(error) || isHiddenCheck(error))) {
        return yield* failure("failed", "GitHub answered with an error.");
      }
      return {
        data: yield* Schema.decodeUnknownEffect(data)(envelope.data).pipe(
          Effect.mapError(unreadable),
        ),
        errors,
      };
    }).pipe(
      Effect.timeoutOrElse({
        duration: longestCall,
        orElse: () =>
          Effect.fail(
            failure("unreachable", "GitHub did not answer within 30 seconds."),
          ),
      }),
      Effect.provideService(HttpClient.TracerPropagationEnabled, false),
      Effect.withSpan("GitHub.query"),
    );

/** A pull request with the id GitHub knows it by. */
interface Found {
  readonly id: string;
  readonly pullRequest: PullRequest;
}

export interface Options {
  readonly token: Redacted.Redacted;
  /** Where the queries are sent; replaced only by tests. */
  readonly endpoint?: string | undefined;
}

// A redirect is answered as its status: following it could carry the token to
// another host.
const withoutRedirects = BunHttpClient.layerOptions({ redirect: "manual" });

/** GitHub's GraphQL API, only ever queried. */
export const layer = (options: Options): Layer.Layer<GitHub> =>
  Layer.effect(
    GitHub,
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient;
      const ask = querying(http, options.endpoint ?? endpoint, options.token);

      const listed = Effect.gen(function* () {
        const ids = new Set<string>();
        let after: string | null = null;
        let count = 0;
        do {
          const listing: Answer<typeof Answers.Listed.Type> = yield* ask(
            listQuery,
            { after },
            Answers.Listed,
          );
          const { search }: typeof Answers.Listed.Type = listing.data;
          for (const node of search.nodes) if (node !== null) ids.add(node.id);
          count = search.issueCount;
          after = search.pageInfo.hasNextPage
            ? search.pageInfo.endCursor
            : null;
        } while (after !== null);
        return { ids: [...ids], partial: count > mostFound };
      });

      /** A pull request with every page of its checks; none when it is gone before the last. */
      const whole = Effect.fn("GitHub.whole")(function* (
        node: Answers.PullRequestNode,
        hidesChecks: boolean,
      ) {
        const commit = node.commits.nodes.at(-1)?.commit;
        const checks: Array<Check> = [];
        let hasHiddenChecks = hidesChecks;
        let page = commit && Answers.checksOf(commit);
        checks.push(...(page?.checks ?? []));
        while (commit !== undefined && page?.next != null) {
          const more: Answer<typeof Answers.MoreChecks.Type> = yield* ask(
            checksQuery,
            { id: commit.id, after: page.next },
            Answers.MoreChecks,
          );
          const { node: found } = more.data;
          if (found === null) return Option.none<Found>();
          if (more.errors.some(isHiddenCheck)) hasHiddenChecks = true;
          page = Answers.checksOf(found);
          checks.push(...page.checks);
        }
        return Option.some({
          id: node.id,
          pullRequest: Answers.pullRequestOf(node, { checks, hasHiddenChecks }),
        });
      });

      const detailsOf = Effect.fn("GitHub.detailsOf")(function* (
        ids: ReadonlyArray<string>,
      ) {
        const { data, errors } = yield* ask(
          detailsQuery,
          { ids: [...ids] },
          Answers.Details,
        );
        const hidden = new Set(
          errors.filter(isHiddenCheck).map(({ path }) => path?.[1]),
        );
        const found = yield* Effect.forEach(data.nodes, (node, index) =>
          node === null
            ? Effect.succeed(Option.none<Found>())
            : whole(node, hidden.has(index)),
        );
        return Arr.getSomes(found);
      });

      /** Those given, asked for again while GitHub works out whether they merge, without those gone by then. One it cannot ask for again stays unknown, as the rest of the reading is whole, but for a rate limit, which the next reading has to wait for. */
      const settled = Effect.fn("GitHub.settled")(function* (
        all: ReadonlyArray<Found>,
      ) {
        let held = all;
        for (let tries = 0; tries < mergeTries; tries++) {
          const unknown = held
            .filter(({ pullRequest }) => isMergeUnknown(pullRequest))
            .map(({ id }) => id);
          if (unknown.length === 0) return held;
          yield* Effect.sleep(mergeWait);
          const answers = yield* Effect.forEach(
            Arr.chunksOf(unknown, mergesAtOnce),
            (ids) => ask(mergeQuery, { ids: [...ids] }, Answers.Merges),
            { concurrency: requestsAtOnce },
          ).pipe(
            Effect.asSome,
            Effect.catchIf(
              ({ kind }) => kind !== "rate-limited",
              () => Effect.succeedNone,
            ),
          );
          if (Option.isNone(answers)) return held;
          const merges = new Map(
            answers.value
              .flatMap(({ data }) => data.nodes)
              .filter((node) => node !== null)
              .map((node) => [node.id, node]),
          );
          const asked = new Set(unknown);
          held = held.flatMap((one) => {
            if (!asked.has(one.id)) return [one];
            const merge = merges.get(one.id);
            if (merge === undefined) return [];
            return [
              {
                id: one.id,
                pullRequest: {
                  ...one.pullRequest,
                  mergeable: merge.mergeable,
                  mergeState: merge.mergeStateStatus,
                },
              },
            ];
          });
        }
        return held;
      });

      return GitHub.of({
        pullRequests: Effect.gen(function* () {
          const { ids, partial } = yield* listed;
          const batches = yield* Effect.forEach(
            Arr.chunksOf(ids, detailsAtOnce),
            detailsOf,
            { concurrency: requestsAtOnce },
          );
          const found = yield* settled(batches.flat());
          return {
            pullRequests: found.map(({ pullRequest }) => pullRequest),
            partial,
          };
        }).pipe(Effect.withSpan("GitHub.pullRequests")),
      });
    }),
  ).pipe(Layer.provide(withoutRedirects));
