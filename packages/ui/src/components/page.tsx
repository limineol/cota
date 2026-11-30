import { type ComponentProps, Dynamic } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

/** A screen's content, centred at most 1600px wide, with gutters of 32px or 16px on a phone. */
function Page(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="page"
      class={cn(
        "mx-auto w-full max-w-[1600px] px-4 pt-6 pb-24 wide:px-8 wide:pt-9",
        props.class,
      )}
      {...rest}
    />
  );
}

function PageTitle(props: ComponentProps<"h1">) {
  const rest = omit(props, "class");
  return (
    <h1
      data-slot="page-title"
      class={cn(
        "text-3xl font-semibold tracking-tight text-balance text-text",
        props.class,
      )}
      {...rest}
    />
  );
}

/** The title and its description on the left, the screen's actions on the right. */
function PageHeader(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="page-header"
      class={cn(
        "mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3",
        props.class,
      )}
      {...rest}
    />
  );
}

function PageDescription(props: ComponentProps<"p">) {
  const rest = omit(props, "class");
  return (
    <p
      data-slot="page-description"
      class={cn("mt-1.5 text-base text-text-2 tabular-nums", props.class)}
      {...rest}
    />
  );
}

/**
 * A part of a screen after the first, set off by a rule. While `stale`, what
 * it shows is dimmed, after a moment, until a new answer replaces it.
 */
function Section(
  props: ComponentProps<"section"> & { stale?: boolean | undefined },
) {
  const rest = omit(props, "class", "stale");
  return (
    <section
      data-slot="section"
      data-stale={props.stale ? "" : undefined}
      aria-busy={props.stale ? "true" : undefined}
      class={cn(
        "mt-10 transition-state delay-150 data-stale:opacity-55 wide:mt-14",
        props.class,
      )}
      {...rest}
    />
  );
}

function SectionHeader(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="section-header"
      class={cn(
        "mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 border-t border-border pt-5",
        props.class,
      )}
      {...rest}
    />
  );
}

function SectionTitle(props: ComponentProps<"h2">) {
  const rest = omit(props, "class");
  return (
    <h2
      data-slot="section-title"
      class={cn("text-xl font-semibold tracking-tight text-text", props.class)}
      {...rest}
    />
  );
}

function SectionDescription(props: ComponentProps<"p">) {
  const rest = omit(props, "class");
  return (
    <p
      data-slot="section-description"
      class={cn("mt-0.75 text-sm text-text-3 tabular-nums", props.class)}
      {...rest}
    />
  );
}

/** The heading of a panel inside a section; `level` 2 where the panel is the page's own part, as a tab's is. */
function Subheading(
  props: ComponentProps<"h3"> & { level?: 2 | 3 | undefined },
) {
  const rest = omit(props, "class", "level");
  return (
    <Dynamic
      component={props.level === 2 ? "h2" : "h3"}
      data-slot="subheading"
      class={cn("text-base font-semibold text-text", props.class)}
      {...rest}
    />
  );
}

export {
  Page,
  PageDescription,
  PageHeader,
  PageTitle,
  Section,
  SectionDescription,
  SectionHeader,
  SectionTitle,
  Subheading,
};
