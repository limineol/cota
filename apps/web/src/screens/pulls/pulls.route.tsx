import { createFileRoute } from "@tanstack/solid-router";
import { Pulls } from "./pulls.tsx";
import { validateSearch } from "./search.ts";

export const Route = createFileRoute("/pulls")({
  validateSearch,
  component: Pulls,
});
