import type { JSX } from "@solidjs/web";
import { createUniqueId, onSettled } from "solid-js";
import { cn } from "#lib/utils.ts";
import { Button } from "./button.tsx";

/**
 * A question asked once, in place, before something that cannot be taken
 * back: what it does and what it costs, the danger button that does it and
 * a quiet one that does not. It takes the focus on its way in, on the
 * button that does nothing, and Escape is that button.
 */
function Confirm(props: {
  question: JSX.Element;
  confirm: string;
  cancel?: string;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  class?: string;
}) {
  const label = createUniqueId();
  let keep: HTMLButtonElement | undefined;
  onSettled(() => {
    keep?.focus();
  });
  return (
    <fieldset
      data-slot="confirm"
      aria-labelledby={label}
      class={cn(
        "m-0 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 text-sm text-text-2",
        props.class,
      )}
      onKeyDown={(event) => {
        if (event.key === "Escape") props.onCancel();
      }}
    >
      <p id={label} class="m-0 min-w-0 text-pretty">
        {props.question}
      </p>
      <span class="flex shrink-0 items-center gap-1.5">
        <Button
          variant="danger"
          size="sm"
          disabled={props.pending ?? false}
          onClick={() => props.onConfirm()}
        >
          {props.confirm}
        </Button>
        <Button
          ref={keep}
          variant="ghost"
          size="sm"
          disabled={props.pending ?? false}
          onClick={() => props.onCancel()}
        >
          {props.cancel ?? "Cancel"}
        </Button>
      </span>
    </fieldset>
  );
}

export { Confirm };
