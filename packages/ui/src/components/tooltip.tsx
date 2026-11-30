import type { PolymorphicProps } from "@kobalte/core/polymorphic";
import {
  type TooltipContentProps,
  Tooltip as TooltipPrimitive,
  type TooltipRootProps,
  type TooltipTriggerProps as TriggerProps,
} from "@kobalte/core/tooltip";
import type { JSX } from "@solidjs/web";
import { createContext, omit, useContext } from "solid-js";
import { type Render, Rendering } from "#lib/render.tsx";
import { cn } from "#lib/utils.ts";

type Placement = NonNullable<TooltipRootProps["placement"]>;
type Side = "top" | "right" | "bottom" | "left";
type Place = { readonly placement: Placement; readonly gutter: number };

/*
 * Kobalte takes the placement on the root, which is made before the content
 * that names it, so the content hands the root an accessor in `of`, which the
 * popper reads each time the tooltip opens.
 */
const TooltipPlacement = createContext<{ of: () => Place }>();

function Tooltip(props: Omit<TooltipRootProps, "placement" | "gutter">) {
  const place = { of: (): Place => ({ placement: "top", gutter: 6 }) };
  return (
    <TooltipPlacement value={place}>
      <TooltipPrimitive
        openDelay={600}
        closeDelay={0}
        {...props}
        placement={place.of().placement}
        gutter={place.of().gutter}
      />
    </TooltipPlacement>
  );
}

type TooltipTriggerProps = Omit<
  JSX.ButtonHTMLAttributes<HTMLElement>,
  keyof TriggerProps
> &
  TriggerProps<HTMLElement> & { render?: Render | undefined };

function TooltipTrigger(props: TooltipTriggerProps) {
  const rest = omit(props, "render");
  return (
    <TooltipPrimitive.Trigger
      as={Rendering}
      tag="button"
      render={props.render}
      type={props.render === undefined ? "button" : undefined}
      data-slot="tooltip-trigger"
      onFocus={(event: FocusEvent) => {
        /* Kobalte opens on any focus; as Base UI did, a tooltip opens on focus only from the keyboard. */
        if (!document.activeElement?.matches(":focus-visible")) {
          event.preventDefault();
        }
      }}
      {...rest}
    />
  );
}

function TooltipContent(
  props: PolymorphicProps<"div", TooltipContentProps<"div">> & {
    side?: Side;
    sideOffset?: number;
    align?: "start" | "center" | "end";
  },
) {
  const rest = omit(props, "class", "side", "sideOffset", "align", "children");
  useContext(TooltipPlacement).of = () => {
    const side = props.side ?? "top";
    const align = props.align ?? "center";
    return {
      placement: align === "center" ? side : (`${side}-${align}` as const),
      gutter: props.sideOffset ?? 6,
    };
  };
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        class={cn(
          "isolate z-50 w-fit max-w-xs origin-(--kb-tooltip-content-transform-origin) rounded-control border border-border-strong bg-surface-3 px-2 py-1 text-sm font-medium text-text transition-state",
          props.class,
        )}
        {...rest}
      >
        {props.children}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip, TooltipContent, TooltipTrigger, type TooltipTriggerProps };
