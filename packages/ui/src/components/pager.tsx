import type { ComponentProps } from "@solidjs/web";
import { omit, Show } from "solid-js";
import { type Render, Rendering } from "#lib/render.tsx";
import { cn } from "#lib/utils.ts";
import { Button, buttonVariants } from "./button.tsx";

/** The pages of a list, in its panel's foot: which rows are shown on the left, the way to the pages beside it on the right. */
function Pager(props: ComponentProps<"nav">) {
  const rest = omit(props, "class");
  return (
    <nav
      data-slot="pager"
      class={cn(
        "flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2",
        props.class,
      )}
      {...rest}
    />
  );
}

function PagerCount(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="pager-count"
      class={cn("text-sm text-text-3 tabular-nums", props.class)}
      {...rest}
    />
  );
}

/** The previous and next pages' buttons, with the page shown between them. */
function PagerControls(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="pager-controls"
      class={cn("flex items-center gap-2.5", props.class)}
      {...rest}
    />
  );
}

/** The way to a neighbouring page: a link given by `render`, or a disabled button when there is no such page. */
function PagerStep(
  props: ComponentProps<"a"> & {
    render?: Render<HTMLAnchorElement> | undefined;
    readonly disabled?: boolean | undefined;
  },
) {
  const rest = omit(props, "render", "disabled", "class", "children");
  return (
    <Show
      when={!props.disabled}
      fallback={
        <Button
          variant="outline"
          size="sm"
          disabled
          // oxlint-disable-next-line shadcn/require-static-classes -- the rule takes Solid's props.class for a built class; it is the caller's class, forwarded
          class={props.class}
        >
          {props.children}
        </Button>
      }
    >
      <Rendering
        tag="a"
        render={props.render}
        class={cn(
          buttonVariants({ variant: "outline", size: "sm" }),
          props.class,
        )}
        {...rest}
      >
        {props.children}
      </Rendering>
    </Show>
  );
}

function PagerPage(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="pager-page"
      class={cn("text-sm text-text-2 tabular-nums", props.class)}
      {...rest}
    />
  );
}

/** Why the list stops where it does, on the last page that can be shown. */
function PagerNote(props: ComponentProps<"p">) {
  const rest = omit(props, "class");
  return (
    <p
      data-slot="pager-note"
      class={cn("w-full text-sm text-pretty text-text-3", props.class)}
      {...rest}
    />
  );
}

export { Pager, PagerControls, PagerCount, PagerNote, PagerPage, PagerStep };
