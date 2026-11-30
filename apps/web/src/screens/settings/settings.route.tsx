import { createFileRoute } from "@tanstack/solid-router";
import { Settings } from "./settings.tsx";

export const Route = createFileRoute("/settings")({
  component: Settings,
});
