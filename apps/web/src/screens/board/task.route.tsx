import { createFileRoute } from "@tanstack/solid-router";
import { Task } from "./task.tsx";

export const Route = createFileRoute("/board/$task")({
  component: Task,
});
