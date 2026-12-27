import { Schema } from "effect";
import {
  HttpApiEndpoint,
  HttpApiGroup,
  HttpApiMiddleware,
} from "effect/http-api";
import { Group, Reason } from "#modules/pull-requests/03-domain/move.ts";
import { FailureKind } from "#modules/pull-requests/03-domain/readings.ts";
import {
  CallerMiddleware,
  mayCall,
} from "#shared/01-presentation/caller.middleware.ts";
import { JsonBody } from "#shared/01-presentation/json-body.middleware.ts";

const Time = Schema.DateTimeUtcFromString;

export const PullRequest = Schema.Struct({
  repository: Schema.String,
  number: Schema.Int,
  title: Schema.String,
  url: Schema.String,
  base: Schema.String,
  group: Group,
  reason: Reason,
  checks: Schema.Literals(["failed", "running", "passed", "none", "unknown"]),
  failedChecks: Schema.Array(Schema.String),
  reviewers: Schema.Array(Schema.String),
  reviewAskedAt: Schema.NullOr(Time),
  changesRequestedBy: Schema.Array(Schema.String),
  additions: Schema.Int,
  deletions: Schema.Int,
  updatedAt: Time,
  stackedOn: Schema.NullOr(Schema.Int),
}).annotate({ identifier: "PullRequest" });

export const PullRequests = Schema.Struct({
  configured: Schema.Boolean,
  readAt: Schema.NullOr(Time),
  failure: Schema.NullOr(
    Schema.Struct({ kind: FailureKind, detail: Schema.String, at: Time }),
  ),
  partial: Schema.Boolean,
  pullRequests: Schema.Array(PullRequest),
}).annotate({ identifier: "PullRequests" });

const list = HttpApiEndpoint.get("list", "/pull-requests", {
  success: PullRequests,
}).annotateMerge(mayCall("reader"));

/** The owner's open pull requests, by whose move it is (`docs/specs/pull-requests/spec.md`). */
export const group = HttpApiGroup.make("pull-requests")
  .add(list)
  .middleware(CallerMiddleware)
  .middleware(JsonBody)
  .middleware(HttpApiMiddleware.ProblemDetails)
  .prefix("/api");
