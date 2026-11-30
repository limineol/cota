import { Button } from "@cota/ui/components/button";
import { Toggles } from "@cota/ui/components/toggles";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@cota/ui/components/tooltip";
import { ChevronsDownUp, ChevronsUpDown } from "@cota/ui/components/icons";
import { Dynamic } from "@solidjs/web";
import { For } from "solid-js";
import { counted } from "#shared/words.ts";
import { type Expansion, type Hideable, hideable } from "./transcript.tsx";

const labels: Record<Hideable, string> = {
  reasoning: "Reasoning",
  tools: "Tool calls",
  context: "Context",
};

const expansions = [
  { label: "Expand all", open: true, Icon: ChevronsUpDown },
  { label: "Collapse all", open: false, Icon: ChevronsDownUp },
] as const;

/** The toggles that choose what a transcript shows, each with how many rows it holds, and the buttons that open or close every row. */
export function TranscriptControls(props: {
  readonly counts: Readonly<Record<Hideable, number>>;
  readonly hidden: ReadonlySet<Hideable>;
  readonly onHiddenChange: (switched: Hideable, hide: boolean) => void;
  readonly onExpansion: (expansion: Expansion) => void;
}) {
  return (
    <div class="flex flex-wrap items-center gap-2">
      <Toggles
        label="What the transcript shows"
        pressed={hideable.filter((each) => !props.hidden.has(each))}
        options={hideable.map((each) => ({
          value: each,
          label: labels[each],
          count: counted(props.counts[each]),
        }))}
        onPressedChange={(each, pressed) =>
          props.onHiddenChange(each, !pressed)
        }
      />
      <div class="flex items-center gap-0.5">
        <For each={expansions}>
          {(expansion) => (
            <Tooltip>
              <TooltipTrigger
                render={(rendered) => (
                  <Button
                    {...rendered}
                    variant="ghost"
                    size="icon-sm"
                    aria-label={expansion.label}
                    onClick={() => props.onExpansion({ open: expansion.open })}
                  />
                )}
              >
                <Dynamic component={expansion.Icon} aria-hidden="true" />
              </TooltipTrigger>
              <TooltipContent>{expansion.label}</TooltipContent>
            </Tooltip>
          )}
        </For>
      </div>
    </div>
  );
}
