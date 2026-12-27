import { createFileRoute } from "@tanstack/solid-router";
import { PullRequests } from "./pull-requests.tsx";
import { validateSearch } from "./search.ts";

export const Route = createFileRoute("/pull-requests")({
  validateSearch,
  component: PullRequests,
});
