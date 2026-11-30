import type { JSX } from "@solidjs/web";
import {
  createMemoryHistory,
  type ParsedLocation,
  RouterProvider,
} from "@tanstack/solid-router";
import type { Decorator, StoryObj } from "storybook-solidjs-vite";
import { QueryClientProvider } from "#shared/query.tsx";
import { makeQueryClient } from "#app/query-client.ts";
import { makeRouter } from "#app/router.tsx";
import { ApiCaller } from "#shared/api.ts";
import { type Passkeys, PasskeysOfTheBrowser } from "#shared/passkeys.ts";
import { type Fixture, fakeCaller } from "./fake-api.ts";
import { standIn } from "./passkeys.ts";

/** The providers of a story's API, made afresh for each story drawn: a caller answering from fixtures, a cache of its own, and the stand-in passkeys. */
const apiOf = (
  fixtures: ReadonlyArray<Fixture>,
  passkeys: Passkeys = standIn(),
) => {
  const caller = fakeCaller(fixtures);
  const queryClient = makeQueryClient({ retry: false });
  return (props: { readonly children: JSX.Element }) => (
    <ApiCaller value={caller}>
      <PasskeysOfTheBrowser value={passkeys}>
        <QueryClientProvider client={queryClient}>
          {props.children}
        </QueryClientProvider>
      </PasskeysOfTheBrowser>
    </ApiCaller>
  );
};

let shown: { readonly location: () => ParsedLocation } | null = null;

/** Where the page story drawn last has gone, as its router holds it. */
export const locationShown = (): ParsedLocation => {
  if (shown === null) throw new Error("No page story has been drawn.");
  return shown.location();
};

/** A story of the whole app at a path, whose API answers from fixtures, in a browser that `passkeys` stands in for. */
export const page = (
  path: string,
  fixtures: ReadonlyArray<Fixture>,
  passkeys?: Passkeys,
): StoryObj => ({
  tags: ["page"],
  render: () => {
    const Api = apiOf(fixtures, passkeys);
    const router = makeRouter(createMemoryHistory({ initialEntries: [path] }));
    shown = { location: () => router.state.location };
    return (
      <Api>
        <RouterProvider router={router} />
      </Api>
    );
  },
});

/** A decorator for a story of something that calls the API, which answers from fixtures. */
export const withApi =
  (fixtures: ReadonlyArray<Fixture>, passkeys?: Passkeys): Decorator =>
  (Story) => {
    const Api = apiOf(fixtures, passkeys);
    return (
      <Api>
        <Story />
      </Api>
    );
  };
