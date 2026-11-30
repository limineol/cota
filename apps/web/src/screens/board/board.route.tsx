import { createFileRoute } from "@tanstack/solid-router";
import { Board } from "./board.tsx";
import { validateSearch } from "./search.ts";

export const Route = createFileRoute("/board")({
  validateSearch,
  component: Board,
});
