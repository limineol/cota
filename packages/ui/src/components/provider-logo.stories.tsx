import { For } from "solid-js";
import { expect } from "storybook/test";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import type { Hue } from "#lib/hue.ts";
import { PoolMark } from "./pool-mark.tsx";
import { type Logo, logos, ProviderLogo } from "./provider-logo.tsx";

const meta = {
  title: "Components/ProviderLogo",
  component: ProviderLogo,
  args: { logo: "claude" },
} satisfies Meta<typeof ProviderLogo>;

export default meta;
type Story = StoryObj<typeof meta>;

const hues: ReadonlyArray<Hue> = [1, 2, 3, 4, 5, 6, 7, 8, "ink", "neutral"];

const sizes = ["sm", "md", "lg"] as const;

const row: ReadonlyArray<{
  readonly hue: Hue;
  readonly name: string;
  readonly logo: Logo | null;
}> = [
  { hue: 1, name: "personal", logo: "claude" },
  { hue: 2, name: "gemini", logo: "antigravity" },
  { hue: "ink", name: "codex", logo: "openai" },
  { hue: 3, name: "work", logo: "claude" },
  { hue: 4, name: "openrouter", logo: null },
  { hue: 5, name: "zai", logo: "zai" },
  { hue: 6, name: "opencode", logo: "opencode" },
  { hue: 7, name: "local", logo: null },
  { hue: 8, name: "tower", logo: "lmstudio" },
];

export const InAPoolMark: Story = {
  render: (args) => (
    <PoolMark hue={1} name="personal" glyph={<ProviderLogo {...args} />} />
  ),
};

/** Every logo in every hue and at every size of the mark, beside the default computer icon, to compare their optical size. */
export const EveryLogo: Story = {
  render: () => (
    <div class="flex flex-col gap-6">
      <For each={sizes}>
        {(size) => (
          <table class="text-base">
            <caption class="text-left text-sm text-text-2">{size}</caption>
            <tbody>
              <For each={[...logos, null]}>
                {(logo) => (
                  <tr>
                    <th scope="row" class="pr-4 text-left font-normal">
                      {logo ?? "default"}
                    </th>
                    <For each={hues}>
                      {(hue) => (
                        <td class="p-1">
                          <PoolMark
                            hue={hue}
                            name="personal"
                            size={size}
                            glyph={
                              logo === null ? undefined : (
                                <ProviderLogo logo={logo} />
                              )
                            }
                          />
                        </td>
                      )}
                    </For>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        )}
      </For>
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(
      canvasElement.querySelectorAll('[data-slot="provider-logo"]'),
    ).toHaveLength(logos.length * hues.length * sizes.length);
  },
};

/** Logos beside the default computer icon at the size of a switcher's or a legend's mark, as a row of pools reads. */
export const BesideDefaultIcon: Story = {
  render: () => (
    <ul class="flex flex-wrap items-center gap-4 text-base">
      <For each={row}>
        {(pool) => (
          <li class="flex items-center gap-1.5">
            <PoolMark
              hue={pool.hue}
              name={pool.name}
              glyph={
                pool.logo === null ? undefined : (
                  <ProviderLogo logo={pool.logo} />
                )
              }
            />
            {pool.name}
          </li>
        )}
      </For>
    </ul>
  ),
};
