import type { ComponentProps } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

/** A request's role in words: the main conversation in ink, the others quieter. */
function RequestRole(props: ComponentProps<"span"> & { main: boolean }) {
  const rest = omit(props, "class", "main");
  return (
    <span
      data-slot="request-role"
      class={cn(props.main ? "text-text" : "text-text-3", props.class)}
      {...rest}
    />
  );
}

/** How a request ended, in words: red only for an error; `quiet` for a note on an answer, and `unseen` for an answer, said to assistive technology only, so the eye finds what did not answer. */
function RequestEnded(
  props: ComponentProps<"span"> & {
    tone?: "danger" | "quiet" | "unseen" | undefined;
  },
) {
  const rest = omit(props, "class", "tone");
  return (
    <span
      data-slot="request-ended"
      class={cn(
        "whitespace-nowrap text-text-2",
        props.tone === "danger" && "text-danger",
        props.tone === "quiet" && "text-text-3",
        props.tone === "unseen" && "sr-only",
        props.class,
      )}
      {...rest}
    />
  );
}

export { RequestEnded, RequestRole };
