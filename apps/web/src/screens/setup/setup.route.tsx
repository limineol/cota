import { createFileRoute } from "@tanstack/solid-router";
import { Setup } from "./setup.tsx";

export const Route = createFileRoute("/setup")({ component: Setup });
