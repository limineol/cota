import { createEffect, createSignal, omit } from "solid-js";
import { Button } from "./button.tsx";
import { Check, Copy } from "./icons.tsx";

const shownFor = 1600;

/**
 * A button that copies `value`, read when it is pressed, and says so for a
 * moment. With `children` it is an outlined button with its words; without,
 * an icon whose name is `label`.
 */
function CopyButton(props: {
  value: () => string;
  label: string;
  copied: string;
  children?: string;
  class?: string;
}) {
  const rest = omit(props, "value", "label", "copied", "children");
  const [copied, setCopied] = createSignal(false);
  createEffect(
    () => copied(),
    (isCopied) => {
      if (!isCopied) return;
      const timer = setTimeout(() => setCopied(false), shownFor);
      return () => clearTimeout(timer);
    },
  );
  const copy = () => {
    navigator.clipboard?.writeText(props.value()).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  };
  const icon = () =>
    copied() ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />;
  return (
    <>
      {props.children === undefined ? (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={props.label}
          title={props.label}
          onClick={copy}
          {...rest}
        >
          {icon()}
        </Button>
      ) : (
        <Button variant="outline" size="sm" onClick={copy} {...rest}>
          {icon()}
          {props.children}
        </Button>
      )}
      <span role="status" class="sr-only">
        {copied() ? props.copied : ""}
      </span>
    </>
  );
}

export { CopyButton };
