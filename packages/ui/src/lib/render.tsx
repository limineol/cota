import { Dynamic, type JSX } from "@solidjs/web";
import { omit } from "solid-js";

/**
 * What a component hands the element it is drawn as: its classes, its
 * children and whatever else it sets on it, to be spread onto that element.
 */
export type Rendered = JSX.HTMLAttributes<HTMLElement> & {
  readonly class?: string;
  readonly children?: JSX.Element;
};

/**
 * The element a component is drawn as, given its props: a link of the
 * router, say, as `render={(props) => <Link {...props} to="/sessions" />}`.
 */
export type Render = (props: Rendered) => JSX.Element;

/** Draws `props` as the element `render` gives, or as `tag` without one. */
export function Rendering(
  props: Rendered & {
    readonly render?: Render | undefined;
    readonly tag: string;
  },
) {
  const rest = omit(props, "render", "tag");
  return <Dynamic component={props.render ?? props.tag} {...rest} />;
}
