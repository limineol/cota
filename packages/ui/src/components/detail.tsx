import type { ComponentProps, JSX } from "@solidjs/web";
import { omit, Show } from "solid-js";
import { cn } from "#lib/utils.ts";

/**
 * A record's page: its parts in `DetailMain`, and its properties beside them
 * in `DetailAside` from the container's `@5xl`, above them below it, so the
 * aside comes first in the document.
 */
function Detail(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="detail"
      class={cn(
        "grid min-w-0 items-start gap-6 @5xl:grid-cols-[minmax(0,1fr)_19rem] @5xl:gap-8",
        props.class,
      )}
      {...rest}
    />
  );
}

function DetailMain(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="detail-main"
      class={cn(
        "flex min-w-0 flex-col gap-6 @5xl:col-start-1 @5xl:row-start-1",
        props.class,
      )}
      {...rest}
    />
  );
}

function DetailAside(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="detail-aside"
      class={cn(
        "flex min-w-0 flex-col gap-3 @5xl:sticky @5xl:top-6 @5xl:col-start-2 @5xl:row-start-1",
        props.class,
      )}
      {...rest}
    />
  );
}

/** A part of the page as a panel: its heading, a figure beside it, what acts on it at its end, and its body. */
function DetailPanel(
  props: ComponentProps<"section"> & {
    heading: JSX.Element;
    headingId: string;
    count?: JSX.Element;
    end?: JSX.Element;
    flush?: boolean | undefined;
  },
) {
  const rest = omit(
    props,
    "class",
    "heading",
    "headingId",
    "count",
    "end",
    "flush",
    "children",
  );
  return (
    <section
      data-slot="detail-panel"
      aria-labelledby={props.headingId}
      class={cn(
        "@container/panel flex min-w-0 flex-col rounded-card border border-border bg-surface",
        props.class,
      )}
      {...rest}
    >
      <div class="flex min-h-11 items-center gap-2.5 px-3.5 pt-1 wide:px-5">
        <h2 id={props.headingId} class="text-base font-semibold text-text">
          {props.heading}
        </h2>
        <Show when={props.count !== undefined}>
          <span class="text-sm text-text-3 tabular-nums">{props.count}</span>
        </Show>
        <Show when={props.end}>
          <span class="ml-auto flex items-center gap-3">{props.end}</span>
        </Show>
      </div>
      <div
        class={cn(
          "min-w-0",
          props.flush
            ? "border-t border-border"
            : "px-3.5 pt-1 pb-4 wide:px-5 wide:pb-5",
        )}
      >
        {props.children}
      </div>
    </section>
  );
}

/** Named values one under another, each name beside its value. */
function Properties(props: ComponentProps<"dl">) {
  const rest = omit(props, "class");
  return (
    <dl
      data-slot="properties"
      class={cn(
        "m-0 grid grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2.5 text-sm",
        props.class,
      )}
      {...rest}
    />
  );
}

function Property(props: { name: JSX.Element; children: JSX.Element }) {
  return (
    <>
      <dt data-slot="property-name" class="min-h-5.5 pt-0.5 text-text-3">
        {props.name}
      </dt>
      <dd
        data-slot="property-value"
        class="m-0 flex min-h-5.5 min-w-0 flex-wrap items-center gap-1.5 text-text"
      >
        {props.children}
      </dd>
    </>
  );
}

export { Detail, DetailAside, DetailMain, DetailPanel, Properties, Property };
