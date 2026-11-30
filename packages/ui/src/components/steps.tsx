import type { ComponentProps, JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";
import { Check, CircleAlert } from "./icons.tsx";

/** Numbered steps, joined by a line: what the owner does, in order. */
function Steps(props: ComponentProps<"ol">) {
  const rest = omit(props, "class");
  return (
    <ol
      data-slot="steps"
      class={cn("m-0 flex list-none flex-col p-0", props.class)}
      {...rest}
    />
  );
}

type StepState = "done" | "current" | "ahead" | "refused";

const said: Record<StepState, string> = {
  done: "done",
  current: "now",
  ahead: "to come",
  refused: "refused",
};

function StepMark(props: {
  readonly number: number;
  readonly state: StepState;
}) {
  return (
    <span
      data-state={props.state}
      class="grid size-6 shrink-0 place-items-center rounded-control border text-sm tabular-nums data-[state=ahead]:border-border-strong data-[state=ahead]:text-text-3 data-[state=current]:border-text data-[state=current]:font-medium data-[state=current]:text-text data-[state=done]:border-text data-[state=done]:bg-text data-[state=done]:text-on-text data-[state=refused]:border-danger data-[state=refused]:text-danger"
    >
      {props.state === "done" ? (
        <Check aria-hidden="true" class="size-3.5" />
      ) : props.state === "refused" ? (
        <CircleAlert aria-hidden="true" class="size-3.5" />
      ) : (
        <span aria-hidden="true">{props.number}</span>
      )}
    </span>
  );
}

/**
 * One step: its mark (its number, a tick once done, an alert when what it
 * asked for was refused), its title, and what helps with it.
 */
function Step(
  props: Omit<ComponentProps<"li">, "title"> & {
    readonly number: number;
    readonly state: StepState;
    readonly title: JSX.Element;
  },
) {
  const rest = omit(props, "number", "state", "title", "class", "children");
  return (
    <li
      data-slot="step"
      data-state={props.state}
      aria-current={props.state === "current" ? "step" : undefined}
      class={cn(
        "group/step grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-4",
        props.class,
      )}
      {...rest}
    >
      <div class="flex flex-col items-center">
        <StepMark number={props.number} state={props.state} />
        <span class="mt-1.5 w-px flex-1 bg-border group-last/step:hidden" />
      </div>
      <div class="flex min-w-0 flex-col gap-2 pb-7 group-last/step:pb-0">
        <p class="m-0 pt-0.5 text-base font-medium text-text group-data-[state=ahead]/step:text-text-2">
          <span class="sr-only">
            Step {props.number}, {said[props.state]}:{" "}
          </span>
          {props.title}
        </p>
        {props.children}
      </div>
    </li>
  );
}

export { Step, type StepState, Steps };
