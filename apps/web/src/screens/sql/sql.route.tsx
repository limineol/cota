import { createFileRoute } from "@tanstack/solid-router";
import { validateSearch } from "./search.ts";
import { Sql } from "./sql.tsx";

export const Route = createFileRoute("/sql")({
  validateSearch,
  component: Sql,
});
