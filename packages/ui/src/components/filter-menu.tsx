import { DropdownMenu as Menu } from "@kobalte/core/dropdown-menu";
import type { JSX } from "@solidjs/web";
import { For } from "solid-js";
import { cn } from "#lib/utils.ts";
import { Check, CirclePlus } from "./icons.tsx";
import { MagnitudeBar } from "./magnitude-bar.tsx";

const namedAtMost = 2;

/**
 * One dimension's values to filter by, in a menu under a small button named
 * by `label`. With nothing `chosen` the button is dashed, with a plus; once
 * values are chosen it is solid and carries them after a rule, up to two
 * names and then their number. The menu stays open while values are ticked,
 * so several can be chosen at once; `note` heads the values.
 */
function FilterMenu(props: {
  label: string;
  chosen?: ReadonlyArray<string> | undefined;
  note?: string | undefined;
  class?: string | undefined;
  children: JSX.Element;
}) {
  const chosen = () => props.chosen ?? [];
  const some = () => chosen().length > 0;
  return (
    <Menu placement="bottom-start" gutter={4} modal={false}>
      <Menu.Trigger
        data-slot="filter-menu"
        data-chosen={some() ? "" : undefined}
        class={cn(
          "inline-flex h-7 max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-control border border-dashed border-border-strong bg-surface px-2.5 text-sm font-medium whitespace-nowrap text-text-2 transition-state outline-none select-none hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text data-chosen:border-solid data-chosen:pr-1 data-chosen:text-text data-expanded:bg-surface-2",
          props.class,
        )}
      >
        <CirclePlus class="size-3.5 shrink-0 text-text-3" />
        {props.label}
        {some() ? (
          <>
            <span aria-hidden="true" class="h-3.5 w-px bg-border-strong" />
            {chosen().length <= namedAtMost ? (
              <For each={chosen()}>
                {(name) => (
                  <>
                    {" "}
                    <FilterMenuChosen>{name}</FilterMenuChosen>
                  </>
                )}
              </For>
            ) : (
              <>
                {" "}
                <FilterMenuChosen>{`${chosen().length} chosen`}</FilterMenuChosen>
              </>
            )}
          </>
        ) : null}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content class="isolate z-50 max-h-(--kb-popper-content-available-height) w-max max-w-80 min-w-60 origin-(--kb-popper-content-transform-origin) overflow-y-auto rounded-panel border border-border-strong bg-surface p-1 text-base text-text outline-none data-expanded:animate-in data-expanded:fade-in-0 data-closed:animate-out data-closed:fade-out-0">
          {props.note === undefined ? (
            props.children
          ) : (
            <Menu.Group>
              <Menu.GroupLabel class="px-2 pt-1 pb-1.5 text-xs text-text-3">
                {props.note}
              </Menu.GroupLabel>
              {props.children}
            </Menu.Group>
          )}
        </Menu.Content>
      </Menu.Portal>
    </Menu>
  );
}

function FilterMenuChosen(props: { children: JSX.Element }) {
  return (
    <span class="max-w-32 truncate rounded-block bg-surface-3 px-1.5 leading-5 font-normal text-text">
      {props.children}
    </span>
  );
}

/**
 * A value, ticked while it is chosen; `mark` goes before it and `count`
 * after, and under them a hairline as long as `fraction` of the largest
 * value's count.
 */
function FilterMenuItem(props: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  mark?: JSX.Element;
  count?: JSX.Element;
  fraction?: number | undefined;
  class?: string | undefined;
  children: JSX.Element;
}) {
  return (
    <Menu.CheckboxItem
      data-slot="filter-menu-item"
      checked={props.checked}
      onChange={(next: boolean) => props.onCheckedChange(next)}
      class={cn(
        "group/item grid cursor-pointer grid-cols-[0.875rem_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 rounded-control py-1.25 pr-2 pl-2 whitespace-nowrap outline-none select-none data-highlighted:bg-surface-2",
        props.class,
      )}
    >
      <span class="col-start-1 flex size-3.5 items-center justify-center rounded-block border border-text-3 text-on-text transition-state group-data-checked/item:border-text group-data-checked/item:bg-text">
        <Menu.ItemIndicator as="span" class="flex">
          <Check class="size-3" stroke-width={3} />
        </Menu.ItemIndicator>
      </span>
      <span class="col-start-2 flex min-w-0 items-center gap-1.5">
        {props.mark}
        <span class="truncate">{props.children}</span>
      </span>
      {props.count === undefined ? null : (
        <span class="text-xs text-text-3 tabular-nums">{props.count}</span>
      )}
      {props.fraction === undefined ? null : (
        <MagnitudeBar
          fraction={props.fraction ?? 0}
          class="col-start-2 col-end-4 h-px"
        />
      )}
    </Menu.CheckboxItem>
  );
}

/** A line in place of the values, while they load or when there are none. */
function FilterMenuNote(props: {
  class?: string | undefined;
  children: JSX.Element;
}) {
  return (
    <Menu.Item
      data-slot="filter-menu-note"
      disabled
      class={cn("px-2 py-1 text-sm text-text-3", props.class)}
    >
      {props.children}
    </Menu.Item>
  );
}

export { FilterMenu, FilterMenuItem, FilterMenuNote };
