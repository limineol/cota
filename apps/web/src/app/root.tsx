import { createRootRoute, Outlet, useLocation } from "@tanstack/solid-router";
import { Match, Switch } from "solid-js";
import { SignIn } from "#screens/sign-in/sign-in.tsx";
import { useMe } from "#shared/sign-in.ts";
import { Shell } from "./shell.tsx";
import { Unanswered } from "./unanswered.tsx";

function Root() {
  const me = useMe();
  const location = useLocation();
  return (
    <Switch>
      <Match when={location().pathname === "/setup"}>
        <Outlet />
      </Match>
      <Match when={me.data === undefined && me.isError}>
        <Unanswered retrying={me.isFetching} onRetry={() => me.refetch()} />
      </Match>
      <Match when={me.data === undefined}>{null}</Match>
      <Match when={me.data === null || me.data?.caller !== "owner"}>
        <SignIn />
      </Match>
      <Match when={true}>
        <Shell>
          <Outlet />
        </Shell>
      </Match>
    </Switch>
  );
}

export const Route = createRootRoute({ component: Root });
