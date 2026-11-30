import type { StorybookConfig } from "storybook-solidjs-vite";

const config: StorybookConfig = {
  stories: [
    "../../../packages/ui/src/**/*.stories.tsx",
    "../src/**/*.stories.tsx",
  ],
  addons: ["@storybook/addon-a11y", "@storybook/addon-vitest"],
  framework: "storybook-solidjs-vite",
  staticDirs: ["../public"],
  core: { disableTelemetry: true },
};

export default config;
