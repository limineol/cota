import type { ComponentProps } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";
import { Mark } from "./mark.tsx";

/**
 * A screen shown before the dashboard, in two columns: the words on the left
 * and a card with the form on the right; one column on a phone, words first.
 */
function Guide(props: ComponentProps<"main">) {
  const rest = omit(props, "class", "children");
  return (
    <main
      data-slot="guide"
      class={cn(
        "grid min-h-dvh place-items-center px-4 py-8 wide:px-8 wide:py-12",
        props.class,
      )}
      {...rest}
    >
      <div class="grid w-full max-w-[56rem] gap-8 wide:grid-cols-[minmax(0,1fr)_22rem] wide:items-center wide:gap-16">
        {props.children}
      </div>
    </main>
  );
}

/** The guide's words: Cota's mark and name, then the title, its lead and what follows. */
function GuideWords(props: ComponentProps<"section">) {
  const rest = omit(props, "class", "children");
  return (
    <section
      data-slot="guide-words"
      class={cn("flex min-w-0 flex-col", props.class)}
      {...rest}
    >
      <div class="mb-8 flex items-center gap-2.5 wide:mb-10">
        <Mark />
        <span class="text-base font-semibold text-text">Cota</span>
      </div>
      {props.children}
    </section>
  );
}

function GuideTitle(props: ComponentProps<"h1">) {
  const rest = omit(props, "class");
  return (
    <h1
      data-slot="guide-title"
      class={cn(
        "m-0 text-3xl font-semibold tracking-tight text-balance text-text",
        props.class,
      )}
      {...rest}
    />
  );
}

function GuideLead(props: ComponentProps<"p">) {
  const rest = omit(props, "class");
  return (
    <p
      data-slot="guide-lead"
      class={cn("m-0 mt-2 mb-8 text-lg text-pretty text-text-2", props.class)}
      {...rest}
    />
  );
}

export { Guide, GuideLead, GuideTitle, GuideWords };
