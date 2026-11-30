import type { JSX } from "@solidjs/web";
import { cn } from "#lib/utils.ts";
import { Button } from "./button.tsx";
import { RefreshCw } from "./icons.tsx";

/**
 * When what a screen shows was read, and a button to read it again, which
 * turns while a read is under way.
 */
function Updated(props: {
  children: JSX.Element;
  busy: boolean;
  onRefresh: () => void;
  label?: string;
  class?: string;
}) {
  const label = () => props.label ?? "Refresh now";
  return (
    <div
      data-slot="updated"
      class={cn(
        "flex items-center gap-1 text-sm text-text-3 tabular-nums",
        props.class,
      )}
    >
      <span aria-live="polite">{props.children}</span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={label()}
        title={label()}
        onClick={() => props.onRefresh()}
      >
        <RefreshCw
          class={cn(props.busy && "motion-safe:animate-spin")}
          aria-hidden="true"
        />
      </Button>
    </div>
  );
}

export { Updated };
