import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@cota/ui/components/alert";
import { Button } from "@cota/ui/components/button";
import { CircleAlert, RotateCw } from "@cota/ui/components/icons";

/** What shows when the hub did not answer who is signed in. */
export function Unanswered(props: {
  readonly retrying: boolean;
  readonly onRetry: () => void;
}) {
  return (
    <main class="grid min-h-dvh place-items-center p-4">
      <Alert variant="danger" class="max-w-md">
        <CircleAlert />
        <AlertTitle>The hub did not answer.</AlertTitle>
        <AlertDescription>
          Check that it is running and reachable from this browser, then try
          again.
        </AlertDescription>
        <AlertAction>
          <Button
            variant="outline"
            size="sm"
            disabled={props.retrying}
            onClick={() => props.onRetry()}
          >
            <RotateCw data-icon="inline-start" /> Try again
          </Button>
        </AlertAction>
      </Alert>
    </main>
  );
}
