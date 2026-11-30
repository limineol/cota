---
status: accepted
scope: apps/web
owner: limineol
last_verified: 2026-11-30
review_by: 2027-02-28
supersedes:
  - ADR-0019
code:
  - apps/web
  - apps/hub/src/api.ts
  - tooling/boundaries.ts
---

# ADR-0031: The dashboard is a static Solid app the hub serves

## Context

ADR-0019 made the dashboard a single-page app the hub serves, written in React 19, its routes and its cache of answers TanStack's, its API called through the API's own definition and its own rules pure. The owner chose to rewrite it in Solid 2.0, released on 2026-11-17, with everything else ADR-0019 decided kept: the screens, the stories that test them, the fixtures typed by the API, and the laws of `src/shared/domain`, none of which name React.

Three things about Solid 2 shape what follows. Its components run once and its reads are fine-grained, so a screen is written with signals, memos and control-flow components rather than renders. Its async values live in its reactive graph: a computation over a promise is pending until it lands, and a change that starts one is held, with every other change made beside it, until it does. And the libraries the React dashboard stood on have Solid 2 lines of very different ages on 2026-11-30: TanStack Router's is 2.0.0-rc.12, TanStack Query's Solid adapter 6.0.0-rc.6, Kobalte 2.0.0 (ADR-0032).

The React dashboard shows a choice at once: picking a filter marks it chosen, and the last answer stays on screen, dimmed, until the new one arrives. Its stories hold that: several fixtures answer the second request never.

## Decision

- **A single-page app, built to static files.** `apps/web` is Solid 2 (`solid-js` and `@solidjs/web`) built by Vite with `@solidjs/vite-plugin`. `bun run web:build` writes `apps/web/dist`; nothing there needs a server of its own, and there is no server rendering: the dashboard is behind a sign-in and has nothing to index.
- **The hub serves it.** The hub answers `/api`, `/pools/…` and `/health` as before, and every other `GET` from the built files: a file when the path names one, `index.html` otherwise, so a reload of `/sessions/abc` works. Files whose names carry a content hash are served to be cached for a year, `index.html` never. A hub with no built files answers 404 there and says so once at start: the API and the relay do not need the dashboard. In development Vite serves the app and proxies `/api` to a running hub.
- **Routes are files, and the URL is the state.** TanStack Router for Solid (`@tanstack/solid-router`), each screen's route a file in the screen's own folder (`<screen>.route.tsx`), listed in `vite.config.ts`. Everything a screen can be asked to show (the pool, the range, filters, the sort, the page, the open tab, the SQL) is a search parameter validated by an Effect Schema, so a link reproduces a screen and back and forward work. What only decorates (a collapsed sidebar, grid or list, the theme) is kept in the browser. Its Solid 2 line is a release candidate, pinned exactly, and moves to 2.0.0 when that is released.
- **The API is called through its own definition.** The client is Effect's `HttpApiClient` over `@cota/hub/api`: every answer is decoded by the Schema the hub encoded it with, and every problem arrives as its typed class (ADR-0011). `fetch` appears in one file. A decoded answer that does not fit is a defect the screen shows as one, never a cast.
- **TanStack Query's core holds what was read, in signals.** A query runs one call of the client; a key is the endpoint and its parameters. `#shared/query.tsx` binds `@tanstack/query-core`'s observers to Solid signals: a query's answer is `undefined` until it first lands, a new key keeps the last answer marked as placeholder data, and nothing a query reads is a pending computation, so a change of what is asked is never held waiting for its answer. Polling is a query's interval (the overview, the errors), paused while the tab is hidden. A 401 from any call returns the owner to the sign-in screen.
- **Effect stays at the edges of the app.** The client, the Schemas of search parameters, and the web's own rules (below) are Effect. Components are plain Solid: no Effect runtime in render, no service in a component's props.
- **The web's own rules are pure, and held like the hub's.** What the browser decides for itself is small: how a span of time, a count of tokens, a cost and a share are written; how a quantity is apportioned to blocks; how a column chart picks its unit. These live in `apps/web/src/shared/domain`, with no Solid and no IO, and have laws in a spec, property tests and mutants (ADR-0004). The dashboard never recomputes what the hub answers: a window's standing and pace are the hub's.
- **Modules follow the screens.** `apps/web/src/app` is the shell (the router, the client, the providers), `src/shared` what screens share, and `src/screens/<screen>` one folder per screen with its route, its components and its stories. A screen imports itself, `#shared` and `@cota/ui`; never another screen. `src/stories` holds what only stories and tests use, the fake client and the page a story renders, and nothing else imports it. `tooling/boundaries.ts` holds these rows, and `apps/web` may import `@cota/hub` only as `@cota/hub/api`.
- **Fixtures are typed by the API.** Stories and tests answer the client from fixtures built with the API's own Schemas, through a fake `HttpClient` layer, so a fixture that the contract no longer allows fails the type check or its decoding. There is no mock server and no service worker.
- **English only.** Copy is written in the components, in the product document's voice. There is no translation layer until a second language is wanted.

## Considered

- **Keeping React** (ADR-0019). The owner's choice is Solid.
- **TanStack Query's Solid adapter (`@tanstack/solid-query` 6.0.0-rc.6).** It reads a query's data through Solid's async computations: a read before the answer waits under a `<Loading>`, a failure goes to an `<Errored>`, and a new key holds the screen, the filter just chosen included, until its answer lands. A spike held that: a button whose label names the key kept its old label while the next answer never came. It is also a release candidate.
- **Solid's own async (`createMemo` over a call, `<Loading>`, `refresh`).** The same hold, and no cache shared between screens, no invalidation after a change, no polling paused while the tab is hidden.
- **Solid Router (`@solidjs/router` 2.0).** Released, but its search parameters are untyped strings; the dashboard's state is its search parameters (ADR-0019's reason against React Router).
- **A Bun server for the dashboard, server rendering, a client generated from `openapi.json`, Mock Service Worker, Effect in components.** As ADR-0019 found.

## Consequences

- `@cota/hub/api` is imported by a browser. The files it reaches (each group's `*.api.ts`, the Schemas of `03-domain` they use, the shared problems and middleware tags) must load without Bun: no `bun:*` or `node:*` import may be reachable from `api.ts`, and no `Bun.*` call may reach the bundle. Vite alone would replace such an import with an empty module and warn, so the build has a plugin that fails on one, and a test in the unit tier builds the dashboard and fails if the bundle names `Bun`. One file is reached that uses Bun where the dashboard never calls it: `shared/03-domain/conversation.ts` hashes with `Bun.CryptoHasher`, and the dashboard declares that one type for the type check until the hub hashes without Bun.
- Solid's JSX is compiled by its own Vite plugin, so a `.tsx` file is never imported by the unit tier, which has none: what a test of it would reach is a plain `.ts` module beside it (`#shared/logos.ts`, say).
- The dashboard and the API change in the same pull request (ADR-0011), and the type check holds them together.
- Two of the dashboard's dependencies are release candidates (`@tanstack/solid-router`, and, through Storybook, `vite-plugin-solid` 3.0.0-next, ADR-0032). Each is pinned exactly and moved to its release in a pull request of its own.
- A hub upgraded without rebuilding the dashboard serves the old one. Release images build both together.
