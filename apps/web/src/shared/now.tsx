import type { JSX } from "@solidjs/web";
import {
  type Accessor,
  createContext,
  createSignal,
  onSettled,
  useContext,
} from "solid-js";

const Now = createContext<Accessor<number>>(() => 0);

/** The time, in milliseconds since the epoch, for the countdowns below it; it ticks once a second. */
export function NowProvider(props: { readonly children: JSX.Element }) {
  const [now, setNow] = createSignal(Date.now());
  onSettled(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  });
  return <Now value={now}>{props.children}</Now>;
}

/** The time below the nearest `NowProvider`, read as it ticks. */
export const useNow = () => useContext(Now);
