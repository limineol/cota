import type { ComponentProps } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

/**
 * A short line under a field about what became of it: quiet for what
 * happened (saving, saved, removed), `danger` for why it was refused, which
 * is announced as an alert. The field keeps what was typed beside it.
 */
function FieldNote(props: ComponentProps<"p"> & { tone?: "quiet" | "danger" }) {
  const rest = omit(props, "tone", "class");
  return (
    <p
      data-slot="field-note"
      data-tone={props.tone ?? "quiet"}
      role={props.tone === "danger" ? "alert" : "status"}
      class={cn(
        "m-0 mt-1 text-sm text-pretty text-text-3 data-[tone=danger]:text-danger",
        props.class,
      )}
      {...rest}
    />
  );
}

export { FieldNote };
