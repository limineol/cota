import type { ComponentProps } from "@solidjs/web";
import { createEffect, createSignal, omit } from "solid-js";
import { cn } from "#lib/utils.ts";
import { Button } from "./button.tsx";
import { Check, Copy } from "./icons.tsx";

const shownFor = 1600;

/** An id in mono, as it is typed and copied, with a button that copies it; `label` names what it is. */
function Identifier(
  props: ComponentProps<"div"> & { value: string; label: string },
) {
  const rest = omit(props, "value", "label", "class");
  const [copied, setCopied] = createSignal(false);
  createEffect(
    () => copied(),
    (isCopied) => {
      if (!isCopied) return;
      const timer = setTimeout(() => setCopied(false), shownFor);
      return () => clearTimeout(timer);
    },
  );
  const copy = () => {
    navigator.clipboard?.writeText(props.value).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  };
  return (
    <div
      data-slot="identifier"
      class={cn("flex min-w-0 items-center gap-1 text-text-3", props.class)}
      {...rest}
    >
      <code class="min-w-0 font-mono text-sm wrap-anywhere">{props.value}</code>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Copy the ${props.label}`}
        title={`Copy the ${props.label}`}
        onClick={copy}
      >
        {copied() ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      </Button>
      <span role="status" class="sr-only">
        {copied() ? `The ${props.label} is copied.` : ""}
      </span>
    </div>
  );
}

export { Identifier };
