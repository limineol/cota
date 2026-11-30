import {
  type DialogContentProps,
  type DialogRootProps,
  type DialogTitleProps,
  type DialogTriggerProps,
  Dialog as SheetPrimitive,
} from "@kobalte/core/dialog";
import type { PolymorphicProps } from "@kobalte/core/polymorphic";
import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { type Render, Rendering } from "#lib/render.tsx";
import { cn } from "#lib/utils.ts";

function Sheet(props: DialogRootProps) {
  return <SheetPrimitive {...props} />;
}

function SheetTrigger(
  props: Omit<JSX.ButtonHTMLAttributes<HTMLElement>, keyof DialogTriggerProps> &
    DialogTriggerProps<HTMLElement> & { render?: Render | undefined },
) {
  const rest = omit(props, "render");
  return (
    <SheetPrimitive.Trigger
      as={Rendering}
      tag="button"
      render={props.render}
      type={props.render === undefined ? "button" : undefined}
      data-slot="sheet-trigger"
      {...rest}
    />
  );
}

/** A panel that slides in from the left over a scrim, holding focus until it closes. */
function SheetContent(
  props: PolymorphicProps<"div", DialogContentProps<"div">>,
) {
  const rest = omit(props, "class");
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay
        data-slot="sheet-overlay"
        class="fixed inset-0 z-40 bg-bg/70 data-expanded:animate-in data-expanded:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
      />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        class={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[min(280px,84vw)] flex-col border-r border-border-strong bg-rail text-text-2 outline-none data-expanded:animate-in data-expanded:slide-in-from-left data-closed:animate-out data-closed:slide-out-to-left",
          props.class,
        )}
        {...rest}
      />
    </SheetPrimitive.Portal>
  );
}

function SheetTitle(props: PolymorphicProps<"h2", DialogTitleProps<"h2">>) {
  const rest = omit(props, "class");
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      class={cn("text-base font-medium text-text", props.class)}
      {...rest}
    />
  );
}

export { Sheet, SheetContent, SheetTitle, SheetTrigger };
