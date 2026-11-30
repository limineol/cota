import { Dynamic, type JSX } from "@solidjs/web";
import { omit } from "solid-js";

/**
 * What a component hands the element it is drawn as: its classes, its
 * children and whatever else it sets on it, to be spread onto that element.
 * No ref goes through it: the element drawn keeps its own.
 */
export type Rendered<E extends HTMLElement = HTMLElement> = Omit<
  JSX.HTMLAttributes<E>,
  "ref"
> & {
  readonly class?: string;
  readonly children?: JSX.Element;
};

/**
 * The element a component is drawn as, given its props: a link of the
 * router, say, as `render={(props) => <Link {...props} to="/sessions" />}`.
 */
export type Render<E extends HTMLElement = HTMLElement> = (
  props: Rendered<E>,
) => JSX.Element;

/** Draws `props` as the element `render` gives, or as `tag` without one. */
export function Rendering<E extends HTMLElement = HTMLElement>(
  props: Rendered<E> & {
    readonly render?: Render<E> | undefined;
    readonly tag: string;
  },
) {
  const rest = omit(props, "render", "tag");
  return <Dynamic component={props.render ?? props.tag} {...rest} />;
}
