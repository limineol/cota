import { type Client, useApiQuery } from "#shared/api.ts";

const listPools = (client: Client) => client.pools.list();

/** The pools of the configuration, for their hues and marks. */
export const usePoolList = () =>
  useApiQuery(() => ({
    key: ["session", "pools"],
    call: listPools,
    refetchInterval: 5 * 60_000,
  }));

/** A session: its row, its requests, its segments and its last segment's transcript. */
export const useSession = (session: () => string) =>
  useApiQuery(() => {
    const asked = session();
    return {
      key: ["session", "detail", asked],
      call: (client: Client) =>
        client.sessions.session({ params: { session: asked } }),
    };
  });

export type SessionAnswer = NonNullable<ReturnType<typeof useSession>["data"]>;
export type RequestSummary = SessionAnswer["requests"][number];
export type Segment = SessionAnswer["segments"][number];

/** A request as the inspector reads it, for an earlier segment's tip; read only once asked for. */
export const useRequest = (id: () => string, enabled: () => boolean) =>
  useApiQuery(() => {
    const asked = id();
    return {
      key: ["session", "request", asked],
      call: (client: Client) =>
        client.requests.request({ params: { id: asked } }),
      enabled: enabled(),
    };
  });
