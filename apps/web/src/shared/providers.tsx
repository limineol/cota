import { ProviderLogo } from "@cota/ui/components/provider-logo";
import type { JSX } from "@solidjs/web";
import { logoOf } from "./logos.ts";

/** A pool mark's glyph for its provider: the provider's logo, or nothing, so that the mark draws the default computer icon. */
export const glyphOf = (provider: string): JSX.Element => {
  const logo = logoOf(provider);
  return logo === null ? undefined : <ProviderLogo logo={logo} />;
};
