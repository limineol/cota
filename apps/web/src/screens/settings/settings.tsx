import {
  Page,
  PageDescription,
  PageHeader,
  PageTitle,
} from "@cota/ui/components/page";
import { Tabs, TabsItem } from "@cota/ui/components/tabs";
import { Link, Outlet, useLocation } from "@tanstack/solid-router";
import { For } from "solid-js";

const parts = [
  { to: "/settings/names", label: "Display names" },
  { to: "/settings/sign-ins", label: "Sign-ins" },
  { to: "/settings/quota-logins", label: "Quota logins" },
  { to: "/settings/routes", label: "Routes" },
] as const;

/** Settings: its header, its four parts as tabs kept in the path, and the part open. */
export function Settings() {
  const location = useLocation();
  return (
    <Page class="@container">
      <PageHeader>
        <div>
          <PageTitle>Settings</PageTitle>
          <PageDescription>
            What the hub store keeps: display names, the owner's sign-ins, the
            pools' quota logins and the routes.
          </PageDescription>
        </div>
      </PageHeader>
      <Tabs aria-label="Settings" class="mb-5">
        <For each={parts}>
          {(part) => (
            <TabsItem
              current={location().pathname === part.to}
              render={(props) => <Link {...props} to={part.to} />}
            >
              {part.label}
            </TabsItem>
          )}
        </For>
      </Tabs>
      <Outlet />
    </Page>
  );
}
