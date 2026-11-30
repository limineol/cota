import { Select as SelectPrimitive } from "@kobalte/core/select";
import type { ComponentProps, JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { cn } from "#lib/utils.ts";
import { Check, ChevronDown } from "./icons.tsx";

interface SelectOption<T extends string | null> {
  readonly value: T;
  readonly label: string;
  readonly mark?: JSX.Element;
}

const triggers = {
  default:
    "h-8.5 rounded-panel border-border pr-2 pl-3 font-medium hover:border-border-strong data-expanded:border-border-strong",
  field: "h-8 rounded-control border-border-strong pr-1.5 pl-2.5",
};

function Label(props: { option: SelectOption<string | null> }) {
  return (
    <span class="flex min-w-0 items-center gap-1.75">
      {props.option.mark}
      <span class="truncate">{props.option.label}</span>
    </span>
  );
}

/*
 * Kobalte names the trigger by its label and its value together; the value
 * is already the trigger's text, so the trigger is named by its label alone.
 */
function NamedByItsLabel(props: ComponentProps<"button">) {
  return <button {...omit(props, "aria-labelledby")} />;
}

/**
 * One of several options, named by `label`, chosen from a list that opens
 * under it; an option may carry a mark, such as a pool's, before its words.
 * `field` is as tall and as edged as an input, for a row of fields; with a
 * value no option has, it shows `placeholder`; `invalid` edges it in
 * `danger`, as a refused field.
 */
function Select<T extends string | null>(props: {
  label: string;
  value: T;
  options: ReadonlyArray<SelectOption<T>>;
  onValueChange: (value: T) => void;
  placeholder?: string | undefined;
  size?: keyof typeof triggers | undefined;
  invalid?: boolean | undefined;
  class?: string | undefined;
}) {
  const chosen = () =>
    props.options.find((option) => option.value === props.value);
  return (
    <SelectPrimitive<SelectOption<T>>
      class="contents"
      options={[...props.options]}
      optionValue={(option) =>
        option.value === null ? "null" : `=${option.value}`
      }
      optionTextValue="label"
      value={chosen() ?? null}
      onChange={(next) => {
        /* Kobalte sets the selection again whenever the options change, which is no choice of the owner's. */
        if (next !== null && next.value !== props.value) {
          props.onValueChange(next.value);
        }
      }}
      placeholder={
        <span class="truncate text-text-3">{props.placeholder}</span>
      }
      placement="bottom-end"
      sameWidth={false}
      gutter={4}
      overflowPadding={5}
      itemComponent={(item) => (
        <SelectPrimitive.Item
          item={item.item}
          class="grid h-7 cursor-pointer grid-cols-[1rem_1fr] items-center gap-1.5 rounded-control pr-3 pl-1.5 whitespace-nowrap outline-none select-none data-highlighted:bg-surface-2"
        >
          <SelectPrimitive.ItemIndicator class="col-start-1 flex">
            <Check class="size-3.5" />
          </SelectPrimitive.ItemIndicator>
          <span class="col-start-2 min-w-0">
            <Label option={item.item.rawValue} />
          </span>
        </SelectPrimitive.Item>
      )}
    >
      <SelectPrimitive.Trigger
        as={NamedByItsLabel}
        type="button"
        role="combobox"
        data-slot="select"
        data-size={props.size ?? "default"}
        aria-label={props.label}
        aria-invalid={props.invalid ? "true" : undefined}
        class={cn(
          "inline-flex min-w-0 shrink-0 cursor-pointer items-center justify-between gap-2 border bg-surface whitespace-nowrap text-text transition-state outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text aria-invalid:border-danger",
          triggers[props.size ?? "default"],
          props.class,
        )}
      >
        <SelectPrimitive.Value<SelectOption<T>> class="flex min-w-0">
          {(state) => <Label option={state.selectedOption()} />}
        </SelectPrimitive.Value>
        <SelectPrimitive.Icon class="flex shrink-0 text-text-3">
          <ChevronDown class="size-4" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content class="isolate z-50 min-w-(--kb-popper-anchor-width) origin-(--kb-popper-content-transform-origin) rounded-panel border border-border-strong bg-surface p-1 text-base text-text outline-none">
          <SelectPrimitive.Listbox class="max-h-(--kb-popper-content-available-height) overflow-y-auto outline-none" />
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive>
  );
}

export { Select, type SelectOption };
