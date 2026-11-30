import type { JSX } from "@solidjs/web";
import {
  MutationObserver,
  type MutationObserverOptions,
  type MutationObserverResult,
  notifyManager,
  type QueryClient,
  type QueryKey,
  QueryObserver,
  type QueryObserverOptions,
  type QueryObserverResult,
} from "@tanstack/query-core";
import {
  createContext,
  createMemo,
  createRenderEffect,
  createSignal,
  onSettled,
  useContext,
} from "solid-js";

/*
 * TanStack Query's core, bound to Solid's signals. Answers live in plain
 * signals rather than in Solid's async computations, so a change of what is
 * asked never holds the screen waiting: the last answer stays, marked as
 * placeholder data, and the screen decides what to draw while the next one
 * is on its way, as the dashboard always has.
 */

const QueryClientContext = createContext<QueryClient>();

export function QueryClientProvider(props: {
  readonly client: QueryClient;
  readonly children: JSX.Element;
}) {
  return (
    <QueryClientContext value={props.client}>
      {props.children}
    </QueryClientContext>
  );
}

export const useQueryClient = () => useContext(QueryClientContext);

/** A query's state, read as it changes: each field is read from the latest result. */
export interface Query<A, E> {
  readonly data: A | undefined;
  readonly error: E | null;
  readonly isPending: boolean;
  readonly isError: boolean;
  readonly isSuccess: boolean;
  readonly isFetching: boolean;
  readonly isPlaceholderData: boolean;
  readonly refetch: () => Promise<unknown>;
}

export const useQuery = <A, E>(
  options: () => QueryObserverOptions<A, E, A, A, QueryKey>,
): Query<A, E> => {
  const client = useQueryClient();
  const defaulted = createMemo(() => client.defaultQueryOptions(options()));
  let observer: QueryObserver<A, E, A, A, QueryKey> | undefined;
  const observerOf = (asked: ReturnType<typeof defaulted>) => {
    observer ??= new QueryObserver<A, E, A, A, QueryKey>(client, asked);
    return observer;
  };
  const [result, setResult] = createSignal<QueryObserverResult<A, E>>(() =>
    observerOf(defaulted()).getOptimisticResult(defaulted()),
  );
  createRenderEffect(defaulted, (asked) => {
    observerOf(asked).setOptions(asked);
  });
  onSettled(() => {
    const observer = observerOf(defaulted());
    return observer.subscribe(
      notifyManager.batchCalls(() => setResult(observer.getCurrentResult())),
    );
  });
  return {
    get data() {
      return result().data;
    },
    get error() {
      return result().error;
    },
    get isPending() {
      return result().isPending;
    },
    get isError() {
      return result().isError;
    },
    get isSuccess() {
      return result().isSuccess;
    },
    get isFetching() {
      return result().isFetching;
    },
    get isPlaceholderData() {
      return result().isPlaceholderData;
    },
    refetch: () => observerOf(defaulted()).refetch(),
  };
};

/** A mutation's state, read as it changes, and the calls that start and forget it. */
export interface Mutation<A, E, V> {
  readonly data: A | undefined;
  readonly error: E | null;
  readonly variables: V | undefined;
  readonly isIdle: boolean;
  readonly isPending: boolean;
  readonly isError: boolean;
  readonly isSuccess: boolean;
  readonly mutate: (
    variables: V,
    options?: {
      readonly onSuccess?: (answer: A) => void;
      readonly onError?: (error: E) => void;
    },
  ) => void;
  readonly mutateAsync: (variables: V) => Promise<A>;
  readonly reset: () => void;
}

export const useMutation = <A, E, V>(
  options: MutationObserverOptions<A, E, V>,
): Mutation<A, E, V> => {
  const observer = new MutationObserver<A, E, V>(useQueryClient(), options);
  const [result, setResult] = createSignal<MutationObserverResult<A, E, V>>(
    observer.getCurrentResult(),
  );
  onSettled(() =>
    observer.subscribe(
      notifyManager.batchCalls(() => setResult(observer.getCurrentResult())),
    ),
  );
  return {
    get data() {
      return result().data;
    },
    get error() {
      return result().error;
    },
    get variables() {
      return result().variables;
    },
    get isIdle() {
      return result().isIdle;
    },
    get isPending() {
      return result().isPending;
    },
    get isError() {
      return result().isError;
    },
    get isSuccess() {
      return result().isSuccess;
    },
    mutate: (variables, callbacks) => {
      observer.mutate(variables, callbacks).catch(() => {});
    },
    mutateAsync: (variables) => observer.mutate(variables),
    reset: () => observer.reset(),
  };
};

/** How many queries are being read now, as the shell's progress mark shows. */
export const useIsFetching = () => {
  const client = useQueryClient();
  const [fetching, setFetching] = createSignal(client.isFetching());
  onSettled(() =>
    client
      .getQueryCache()
      .subscribe(
        notifyManager.batchCalls(() => setFetching(client.isFetching())),
      ),
  );
  return fetching;
};
