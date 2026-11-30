import { JsonView } from "@cota/ui/components/json-view";
import type { Schema } from "effect";
import { createMemo } from "solid-js";
import { ClampedCode } from "#shared/transcript/text.tsx";

const parsed = (text: string): Schema.Json | undefined => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/** A text a provider wrote: set out as JSON when it is a JSON object or array, as it came otherwise. */
export function Written(props: { readonly text: string }) {
  const value = createMemo(() => parsed(props.text));
  return (
    <>
      {(() => {
        const json = value();
        return typeof json === "object" && json !== null ? (
          <JsonView value={json} />
        ) : (
          <ClampedCode text={props.text} />
        );
      })()}
    </>
  );
}
