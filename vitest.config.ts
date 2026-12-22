import { realpathSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "vitest/config";

// The host app workspace. node_modules is a link to its node_modules (see .github/workflows/test.yml),
// so its parent is the app, and the plugin SDK source sits in packages/plugin/src. The SDK is not built
// in a fresh checkout, so the tests load that TypeScript source under every name an add-on may use.
const app = path.dirname(realpathSync(path.resolve("node_modules")));
const sdk = path.join(app, "packages/plugin/src");
const sdkAliases = [
  { find: /^@(?:amble|getpaseo|lyre)\/plugin$/, replacement: path.join(sdk, "index.ts") },
  { find: /^@(?:amble|getpaseo|lyre)\/plugin\/(server|client)$/, replacement: `${sdk}/$1/index.ts` },
  { find: /^@(?:amble|getpaseo|lyre)\/plugin\/(.+)$/, replacement: `${sdk}/$1.ts` },
];
const reactNativeWeb = path.join(app, "node_modules/react-native-web/dist/index.js");
// The Terminal Appearance helpers (colour, font and merge rules) are supplied by the host app at run
// time, so the tests load the host's own implementation rather than a copy.
const hostApp = path.join(app, "packages/app/src");
const appearance = path.join(hostApp, "features/workspaces/terminal-appearance/index.ts");

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@(?:amble|getpaseo|lyre)\/plugin\/client\/terminal-appearance$/, replacement: appearance },
      ...sdkAliases,
      { find: /^@\//, replacement: `${hostApp}/` },
      // The screen is tested in jsdom through React Native for Web, as the host's own browser tests do.
      { find: /^react-native$/, replacement: reactNativeWeb },
    ],
  },
  test: { include: ["tests/**/*.test.{ts,tsx}"], testTimeout: 60_000 },
});
