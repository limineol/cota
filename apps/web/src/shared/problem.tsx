import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@cota/ui/components/alert";
import { Button } from "@cota/ui/components/button";
import { Empty, EmptyDescription, EmptyTitle } from "@cota/ui/components/empty";
import { CircleAlert } from "@cota/ui/components/icons";
import { Predicate } from "effect";
import { Show } from "solid-js";

/** What a failed read says: the problem's own sentence, or that the hub did not answer. */
export const problemOf = (error: unknown) => {
  if (
    Predicate.hasProperty(error, "detail") &&
    typeof error.detail === "string"
  ) {
    return error.detail;
  }
  if (
    Predicate.hasProperty(error, "title") &&
    typeof error.title === "string"
  ) {
    return error.title;
  }
  return "The hub did not answer. Check that it is running and reachable from this browser.";
};

/** A failed read: an alert above what it concerns, or, `inside` the panel it fills, its empty state. */
export function Problem(props: {
  readonly title: string;
  readonly error: unknown;
  readonly onRetry: () => void;
  readonly inside?: boolean;
}) {
  return (
    <Show
      when={props.inside === true}
      fallback={
        <Alert variant="danger" class="mb-4.5">
          <CircleAlert />
          <AlertTitle>{props.title}</AlertTitle>
          <AlertDescription>{problemOf(props.error)}</AlertDescription>
          <AlertAction>
            <Button variant="outline" size="sm" onClick={() => props.onRetry()}>
              Try again
            </Button>
          </AlertAction>
        </Alert>
      }
    >
      <Empty role="alert">
        <EmptyTitle>{props.title}</EmptyTitle>
        <EmptyDescription>{problemOf(props.error)}</EmptyDescription>
        <Button
          variant="outline"
          size="sm"
          onClick={() => props.onRetry()}
          class="mt-2"
        >
          Try again
        </Button>
      </Empty>
    </Show>
  );
}
