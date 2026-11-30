import {
  FilterMenu,
  FilterMenuItem,
  FilterMenuNote,
} from "@cota/ui/components/filter-menu";
import type { JSX } from "@solidjs/web";
import { createMemo, For, Show } from "solid-js";
import { counted, plural } from "#shared/words.ts";

/** A value of a dimension and how many requests have it, as the facets count them. */
export interface Counted<T extends string = string> {
  readonly value: T;
  readonly requests: number;
}

/** Counts are of requests: the words a dimension's menu heads its values with. */
export const countedIn = "Counted in requests";

/**
 * A dimension's filter button and its menu of values, each with its count and
 * its share of the largest; a value chosen but no longer counted is listed
 * with none, so it can still be unticked.
 */
export function ValuesFilter<T extends string>(props: {
  readonly label: string;
  readonly values: ReadonlyArray<Counted<T>> | undefined;
  readonly failed: boolean;
  readonly chosen: ReadonlyArray<T>;
  readonly nameOf: (value: T) => string;
  readonly markOf?: ((value: T) => JSX.Element) | undefined;
  readonly onToggle: (value: T, on: boolean) => void;
  readonly note?: string;
}) {
  const listed = createMemo(() => {
    const values = props.values;
    return values === undefined
      ? undefined
      : [
          ...values,
          ...props.chosen
            .filter((value) => !values.some((each) => each.value === value))
            .map((value) => ({ value, requests: 0 })),
        ];
  });
  const peak = () =>
    Math.max(1, ...(listed() ?? []).map((each) => each.requests));
  return (
    <FilterMenu
      label={props.label}
      chosen={props.chosen.map((value) => props.nameOf(value))}
      note={props.note}
    >
      <Show
        when={listed()}
        fallback={
          <FilterMenuNote>
            {props.failed
              ? "The hub could not read the values"
              : "Reading the values…"}
          </FilterMenuNote>
        }
      >
        {(shown) => (
          <For
            each={shown()}
            fallback={<FilterMenuNote>None in range</FilterMenuNote>}
          >
            {(each) => (
              <FilterMenuItem
                checked={props.chosen.includes(each.value)}
                onCheckedChange={(on) => props.onToggle(each.value, on)}
                mark={props.markOf?.(each.value)}
                count={
                  <span title={plural(each.requests, "request")}>
                    {counted(each.requests)}
                  </span>
                }
                fraction={each.requests / peak()}
              >
                <span title={each.value}>{props.nameOf(each.value)}</span>
              </FilterMenuItem>
            )}
          </For>
        )}
      </Show>
    </FilterMenu>
  );
}
