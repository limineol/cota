import type { ComponentProps } from "@solidjs/web";
import { cva, type VariantProps } from "class-variance-authority";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

/**
 * One quota window: a head of its name, how much is used and when it resets,
 * then its block meter, and in `detail` a foot of its pace and reset time.
 */
function QuotaWindow(
  props: ComponentProps<"div"> & { size?: "card" | "detail" },
) {
  const rest = omit(props, "class", "size");
  return (
    <div
      data-slot="quota-window"
      data-size={props.size ?? "card"}
      class={cn(
        "group/window min-w-0 [&>[data-slot=block-meter]]:mt-1.75 data-[size=detail]:[&>[data-slot=block-meter]]:mt-2",
        props.class,
      )}
      {...rest}
    />
  );
}

function QuotaWindowHead(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="quota-window-head"
      class={cn(
        "flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm whitespace-nowrap tabular-nums group-data-[size=detail]/window:text-base",
        props.class,
      )}
      {...rest}
    />
  );
}

function QuotaWindowLabel(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="quota-window-label"
      class={cn(
        "font-medium text-text-2 group-data-[size=detail]/window:font-semibold group-data-[size=detail]/window:text-text",
        props.class,
      )}
      {...rest}
    />
  );
}

function QuotaWindowUsed(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="quota-window-used"
      class={cn(
        "font-semibold text-text group-data-[size=detail]/window:text-[15px]",
        props.class,
      )}
      {...rest}
    />
  );
}

function QuotaWindowReset(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="quota-window-reset"
      class={cn(
        "ml-auto text-text-3 group-data-[size=detail]/window:font-medium group-data-[size=detail]/window:text-text-2",
        props.class,
      )}
      {...rest}
    />
  );
}

function QuotaWindowFoot(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="quota-window-foot"
      class={cn(
        "mt-2.25 flex flex-wrap gap-x-3.5 gap-y-1 text-sm text-text-2 tabular-nums",
        props.class,
      )}
      {...rest}
    />
  );
}

const paceVariants = cva("font-medium", {
  variants: {
    tone: {
      ok: "text-ok",
      warn: "text-warn",
      danger: "text-danger",
    },
  },
});

/** A window's pace in words, in green while it lasts, amber ahead of pace and red when full or emptying soon. */
function Pace(
  props: ComponentProps<"span"> & Required<VariantProps<typeof paceVariants>>,
) {
  const rest = omit(props, "class", "tone");
  return (
    <span
      data-slot="pace"
      class={cn(paceVariants({ tone: props.tone }), props.class)}
      {...rest}
    />
  );
}

export {
  Pace,
  QuotaWindow,
  QuotaWindowFoot,
  QuotaWindowHead,
  QuotaWindowLabel,
  QuotaWindowReset,
  QuotaWindowUsed,
};
