import { type ComponentProps, Dynamic, type JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";

/** Groups of named values side by side from the container's `@3xl`, one under another below it. */
function Fields(props: ComponentProps<"div">) {
  const rest = omit(props, "class");
  return (
    <div
      data-slot="fields"
      class={cn(
        "grid items-start gap-x-10 gap-y-7 @3xl:grid-cols-2",
        props.class,
      )}
      {...rest}
    />
  );
}

/** Values that belong together, under their heading; `level` 2 where the group is the page's own part. */
function FieldGroup(
  props: ComponentProps<"section"> & { title: JSX.Element; level?: 2 | 3 },
) {
  const rest = omit(props, "title", "level", "class", "children");
  return (
    <section
      data-slot="field-group"
      class={cn("flex min-w-0 flex-col gap-2", props.class)}
      {...rest}
    >
      <Dynamic
        component={props.level === 2 ? "h2" : "h3"}
        class="text-base font-semibold text-text"
      >
        {props.title}
      </Dynamic>
      <dl class="m-0 grid grid-cols-[minmax(7rem,38%)_minmax(0,1fr)] gap-x-4 gap-y-1.5 border-t border-border pt-2.5 text-sm">
        {props.children}
      </dl>
    </section>
  );
}

/** One value: its name in words, the value in mono as it was recorded. */
function Field(props: { name: JSX.Element; children: JSX.Element }) {
  return (
    <>
      <dt data-slot="field-name" class="min-w-0 break-words text-text-3">
        {props.name}
      </dt>
      <dd
        data-slot="field-value"
        class="m-0 min-w-0 font-mono break-all text-text"
      >
        {props.children}
      </dd>
    </>
  );
}

/** What a field or a group says when nothing was recorded, in words rather than mono. */
function FieldNone(props: ComponentProps<"span">) {
  const rest = omit(props, "class");
  return (
    <span
      data-slot="field-none"
      class={cn("font-sans text-text-3", props.class)}
      {...rest}
    />
  );
}

export { Field, FieldGroup, FieldNone, Fields };
