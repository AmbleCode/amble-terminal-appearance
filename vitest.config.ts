import { realpathSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "vitest/config";

// The Terminal Appearance helpers (colour, font and merge rules) are supplied by the host app at run
// time, so the tests load the host's own implementation rather than a copy. node_modules is a link
// to the host's app/node_modules (see .github/workflows/test.yml).
const app = realpathSync(path.resolve("node_modules/@getpaseo/app/src"));
const reactNativeWeb = realpathSync(path.resolve("node_modules/react-native-web/dist/index.js"));
const appearance = path.join(app, "features/workspaces/terminal-appearance/index.ts");

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@lyre\/plugin\/client\/terminal-appearance$/, replacement: appearance },
      { find: /^@\//, replacement: `${app}/` },
      // The screen is tested in jsdom through React Native for Web, as the host's own browser tests do.
      { find: /^react-native$/, replacement: reactNativeWeb },
    ],
  },
  test: { include: ["tests/**/*.test.{ts,tsx}"], testTimeout: 60_000 },
});
