import type { ComponentProps } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";
import { Check, CircleAlert } from "./icons.tsx";

/**
 * A rule a field's value must meet, under the field: a quiet dot until it
 * is met, then a tick. `refused` when the form was sent while it was not
 * met: in `danger`, announced, and the value was not sent.
 */
function FieldRule(
  props: ComponentProps<"p"> & { met: boolean; refused?: boolean },
) {
  const rest = omit(props, "met", "refused", "class", "children");
  const refused = () => (props.refused ?? false) && !props.met;
  return (
    <p
      data-slot="field-rule"
      data-met={props.met ? "" : undefined}
      data-refused={refused() ? "" : undefined}
      role={refused() ? "alert" : undefined}
      class={cn(
        "m-0 mt-1 flex items-start gap-1.5 text-sm text-pretty text-text-3 data-met:text-text-2 data-refused:text-danger",
        props.class,
      )}
      {...rest}
    >
      <span
        aria-hidden="true"
        class="grid h-4 w-3.5 shrink-0 place-items-center"
      >
        {props.met ? (
          <Check class="size-3.5" />
        ) : props.refused ? (
          <CircleAlert class="size-3.5" />
        ) : (
          <span class="size-2 rounded-block bg-border-strong" />
        )}
      </span>
      <span>
        {props.children}
        <span class="sr-only">{props.met ? ": met" : ": not met yet"}</span>
      </span>
    </p>
  );
}

export { FieldRule };
