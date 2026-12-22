import { existsSync, readFileSync, realpathSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ANSI_COLOR_KEYS, TERMINAL_COLOR_KEYS } from "@amble/plugin/client/terminal-appearance";
import { terminalAppearanceResources } from "@/i18n/resources/terminal-appearance";

const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-([a-z]+)\.(\d+))?$/;
// Orders two versions of the form 1.2.3 or 1.2.3-preview.4; a release sorts after its previews.
function compareVersions(a: string, b: string): number {
  const [x, y] = [a, b].map((value) => {
    const match = VERSION.exec(value);
    if (!match) throw new Error(`Not a valid version: ${value}`);
    return match;
  });
  for (let i = 1; i <= 3; i += 1) {
    if (Number(x![i]) !== Number(y![i])) return Number(x![i]) - Number(y![i]);
  }
  if (!x![4] && !y![4]) return 0;
  if (!x![4]) return 1;
  if (!y![4]) return -1;
  return x![4] === y![4] ? Number(x![5]) - Number(y![5]) : x![4] < y![4] ? -1 : 1;
}

vi.mock("../client/settings", () => ({ TerminalAppearanceSection: () => null }));

const root = path.resolve(import.meta.dirname, "..");
// node_modules is a link to the host app workspace, whose parent holds packages/.
const hostApp = path.dirname(realpathSync(path.join(root, "node_modules")));
const read = (name: string) => readFileSync(path.join(root, name), "utf8");
const json = (name: string) => JSON.parse(read(name));
const manifest = json("amble-plugin.json");
const pkg = json("package.json");

function clientSources(): string[] {
  return readdirSync(path.join(root, "client"))
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => `client/${file}`);
}

describe("manifest", () => {
  it("identifies the add-on and the capability it needs from the host", () => {
    expect(manifest).toMatchObject({ id: "terminal-appearance", name: "Terminal Appearance" });
    expect(manifest.requirements.capabilities).toEqual(["terminal-appearance-v1"]);
    expect(manifest.requirements.paseo).toMatch(/^>=\d+\.\d+\.\d+ <\d+\.\d+\.\d+$/);
    expect(manifest.requirements.lyre).toMatch(/\|\| \d+\.\d+\.\d+-test$/);
  });
  it("ships its icon and the demo image it describes", () => {
    expect(existsSync(path.join(root, manifest.icon))).toBe(true);
    for (const image of manifest.demo.images) {
      expect(existsSync(path.join(root, image.src)), image.src).toBe(true);
      expect(image.alt.length).toBeGreaterThan(10);
      expect(image.caption.length).toBeGreaterThan(10);
    }
    expect(manifest.demo.steps.length).toBeGreaterThanOrEqual(3);
    expect(manifest.demo.agentUses).toEqual([]);
  });
  it("declares no server entry and no agent tools", () => {
    expect(existsSync(path.join(root, "index.server.ts"))).toBe(false);
    expect(JSON.stringify(manifest)).not.toMatch(/"(tools|permissions|server)"/);
  });
  it("the host's plugin catalog offers a version no newer than this package, with its licence and tag", () => {
    const catalog = JSON.parse(
      readFileSync(
        path.join(
          hostApp,
          "packages/server/src/features/plugin-inventory/curated-plugins/built-addons.json",
        ),
        "utf8",
      ),
    ) as Record<string, any>[];
    const entry = catalog.find((item) => item.id === manifest.id)!;
    expect(entry).toBeDefined();
    // A repository releases before the host catalog adopts the new version.
    expect(entry.version).toMatch(VERSION);
    expect(compareVersions(entry.version, pkg.version)).toBeLessThanOrEqual(0);
    expect(entry.license).toBe(pkg.license);
    expect(entry.releaseTag).toBe(`${manifest.id}-v${entry.version}`);
  });
});

describe("package", () => {
  it("ships the entry, client code, notices and licence", () => {
    for (const entry of [
      "amble-plugin.json",
      "index.client.tsx",
      "client",
      "README.md",
      "OVERVIEW.md",
      "LICENSE",
      "THIRD_PARTY_NOTICES.md",
      "assets",
    ]) {
      expect(pkg.files, entry).toContain(entry);
      expect(existsSync(path.join(root, entry)), entry).toBe(true);
    }
    expect(pkg.license).toBe("Apache-2.0");
    expect(read("LICENSE")).toMatch(/Apache License/);
  });
  it("has no dependencies, install scripts or server code", () => {
    expect(pkg.dependencies).toBeUndefined();
    expect(
      pkg.scripts.postinstall ?? pkg.scripts.install ?? pkg.scripts.preinstall,
    ).toBeUndefined();
    expect(pkg.scripts.test).toMatch(/vitest/);
  });
  it("source files that adapt paseo-plus keep their attribution", () => {
    for (const file of ["client/ghostty-import.ts", "client/preview.tsx"])
      expect(read(file)).toMatch(/Contains work by Silent Hacks, Apache-2\.0/);
    expect(read("THIRD_PARTY_NOTICES.md")).toMatch(/SilentHacks\/paseo-plus/);
    expect(read("THIRD_PARTY_NOTICES.md")).toMatch(/fa27c2d53e13bd599730e398f94697095f4983ef/);
  });
});

describe("no hidden capability", () => {
  it("the client code never reaches the file system, network, processes or storage", () => {
    for (const file of ["index.client.tsx", ...clientSources()]) {
      expect(read(file), file).not.toMatch(
        /node:|from "fs"|child_process|\bfetch\(|XMLHttpRequest|WebSocket|localStorage|AsyncStorage|\beval\(|new Function|dangerouslySetInnerHTML/,
      );
    }
  });
  it("imports host functionality only through the terminal-appearance bridge, react and react-native", () => {
    const allowed =
      /^(react|react-native|@amble\/plugin\/client\/terminal-appearance|@amble\/plugin\/client|\.\/.*)$/;
    for (const file of ["index.client.tsx", ...clientSources()]) {
      for (const match of read(file).matchAll(/from "([^"]+)"/g))
        expect(match[1], `${file}: ${match[1]}`).toMatch(allowed);
    }
  });
});

describe("host integration", () => {
  it("every name imported from the bridge is declared by the SDK the host publishes", () => {
    const declared = new Set(
      [
        ...readFileSync(
          path.join(hostApp, "packages/plugin/src/client/terminal-appearance.ts"),
          "utf8",
        ).matchAll(/export (?:declare )?(?:function|const|interface|type) (\w+)/g),
      ].map((m) => m[1]),
    );
    declared.add("SettingsInputHandle");
    const used = new Set<string>();
    for (const file of ["index.client.tsx", ...clientSources()]) {
      for (const match of read(file).matchAll(
        /import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+"@amble\/plugin\/client\/terminal-appearance"/g,
      )) {
        for (const name of match[1].split(",")) {
          const clean = name
            .trim()
            .replace(/^type\s+/, "")
            .split(/\s+as\s+/)[0]
            .trim();
          if (clean) used.add(clean);
        }
      }
    }
    expect(used.size).toBeGreaterThan(10);
    expect([...used].filter((name) => !declared.has(name))).toEqual([]);
  });
  it("every text key the add-on asks the host for exists in the host's English resources", () => {
    const lookup = (key: string) =>
      key.split(".").reduce<any>((value, part) => value?.[part], terminalAppearanceResources);
    const keys = new Set<string>();
    for (const file of clientSources()) {
      for (const match of read(file).matchAll(/\bt\("(settings\.appearance\.[\w.]+)"/g))
        keys.add(match[1]);
    }
    const dynamic = [
      ...["fontFamily", "fontSize", ...TERMINAL_COLOR_KEYS].map(
        (field) => `settings.appearance.terminal.fields.${field}`,
      ),
      ...["invalidValue", "invalidLine", "tooLarge"].map(
        (code) => `settings.appearance.terminal.errors.${code}`,
      ),
      ...["saved", "saveFailed", "reviewChanged", "invalidFields", "fileFailed", "tooLarge"].map(
        (status) => `settings.appearance.terminal.status.${status}`,
      ),
    ];
    expect(keys.size).toBeGreaterThan(10);
    // fonts.useCustomFont belongs to the host's shared font group, not the terminal resource file.
    const own = [...keys, ...dynamic].filter(
      (key) => !key.startsWith("settings.appearance.fonts."),
    );
    expect(own.filter((key) => typeof lookup(key) !== "string")).toEqual([]);
  });
  it("covers all sixteen ANSI colours plus background, foreground, cursor and selection colours", () => {
    expect(ANSI_COLOR_KEYS).toHaveLength(16);
    expect(TERMINAL_COLOR_KEYS).toHaveLength(22);
    expect(new Set(TERMINAL_COLOR_KEYS).size).toBe(22);
  });
});

describe("client entry", () => {
  it("registers one settings screen and one command that opens it, and removes both in reverse", async () => {
    const { default: contribute } = await import("../index.client");
    const order: string[] = [];
    let screen: any;
    let command: any;
    const cleanup = contribute({
      addSettingsScreen: (value: unknown) => ((screen = value), () => order.push("settings")),
      addCommandCenterItem: (value: unknown) => ((command = value), () => order.push("command")),
    } as never);
    expect(screen).toMatchObject({ id: "appearance", title: "Terminal Appearance" });
    expect(command).toMatchObject({ id: "appearance", context: "global" });
    expect(command.keywords).toEqual(expect.arrayContaining(["font", "colors", "ghostty"]));
    const openSettings = vi.fn();
    command.onSelect({ openSettings });
    expect(openSettings).toHaveBeenCalledWith("appearance");
    cleanup();
    expect(order).toEqual(["command", "settings"]);
  });
});
