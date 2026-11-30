import type { Logo } from "@cota/ui/components/provider-logo";

/** The providers with a logo, as the hub names a pool's provider: from the configuration, or from its protocol. */
const logos: ReadonlyMap<string, Logo> = new Map([
  ["anthropic", "claude"],
  ["chatgpt", "openai"],
  ["openai", "openai"],
  ["zai", "zai"],
  ["opencode", "opencode"],
  ["opencode-go", "opencode"],
  ["lmstudio", "lmstudio"],
]);

/** The logo a pool's mark draws for its provider, or `null` for a provider with none, whose pools keep their initial. */
export const logoOf = (provider: string): Logo | null =>
  logos.get(provider) ?? null;
