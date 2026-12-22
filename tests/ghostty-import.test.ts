// The first describe block adapts the cases of ghostty-config.test.ts from SilentHacks/paseo-plus
// (commit fa27c2d53e13bd599730e398f94697095f4983ef, Apache-2.0, Copyright Silent Hacks), the source
// of client/ghostty-import.ts, to this add-on's reviewed-import result. See THIRD_PARTY_NOTICES.md.
// Upstream's cursor-style, cursor-blink and scrollback keys are deliberately unsupported here.
import { describe, expect, it } from "vitest";
import { parseGhosttyConfig } from "../client/ghostty-import";

const bounds = { minFontSize: 8, maxFontSize: 32 };
const parse = (text: string) => parseGhosttyConfig(text, bounds);

describe("inherited from paseo-plus ghostty-config tests", () => {
  it("parses font, colors, and palette entries from a typical config", () => {
    const result = parse(
      [
        "# my ghostty config",
        "font-family = SF Mono",
        "font-size = 14",
        "background = #0d1117",
        "foreground = #e6edf3",
        "cursor-color = #58a6ff",
        "cursor-text = #0d1117",
        "selection-background = #264f78",
        "palette = 0=#0d1117",
        "palette = 9=#ff7b72",
      ].join("\n"),
    );
    expect(result.patch).toEqual({
      fontFamily: "SF Mono",
      fontSize: 14,
      colors: {
        background: "#0d1117",
        foreground: "#e6edf3",
        cursor: "#58a6ff",
        cursorAccent: "#0d1117",
        selectionBackground: "#264f78",
        black: "#0d1117",
        brightRed: "#ff7b72",
      },
    });
    expect(result.applied.map((entry) => entry.key)).toContain("palette");
    expect(result.unsupported).toEqual([]);
    expect(result.errors).toEqual([]);
  });

  it("expands short hex values", () => {
    const result = parse("background = #abc\nforeground = abcdef");
    expect(result.patch.colors?.background).toBe("#aabbcc");
    // Upstream also drops an alpha channel; this add-on rejects eight-digit colors instead of guessing.
    expect(parse("foreground = #aabbccdd").errors).toEqual([{ line: 1, code: "invalidValue" }]);
  });

  it("reports keys it cannot render instead of dropping them", () => {
    const result = parse(
      [
        "keybind = cmd+t=new_tab",
        "theme = tokyonight",
        "macos-option-as-alt = true",
        "background-opacity = 0.9",
        "scrollback-limit = 50000",
        "cursor-style = underline",
      ].join("\n"),
    );
    expect(result.applied).toEqual([]);
    expect(result.unsupported.map((entry) => entry.key)).toEqual([
      "keybind",
      "theme",
      "macos-option-as-alt",
      "background-opacity",
      "scrollback-limit",
      "cursor-style",
    ]);
  });

  it("rejects a palette slot it cannot render", () => {
    const result = parse("palette = 250=#ff0000");
    expect(result.applied).toEqual([]);
    expect(result.errors).toEqual([{ line: 1, code: "invalidValue" }]);
  });

  it("omits unset fields so applying the patch never clobbers untouched settings", () => {
    const result = parse("font-family = JetBrains Mono");
    expect(result.patch).toEqual({ fontFamily: "JetBrains Mono" });
  });

  it("ignores comments and blank lines, and reports malformed entries with their line", () => {
    const result = parse(
      ["", "# comment", "font-size = not-a-number", "= value", "font-size = 13"].join("\n"),
    );
    expect(result.patch.fontSize).toBe(13);
    expect(result.errors).toEqual([
      { line: 3, code: "invalidValue" },
      { line: 4, code: "invalidLine" },
    ]);
  });
});

describe("limits and safety", () => {
  it("refuses an input over 64 KiB without parsing any of it", () => {
    const big = `background = #000000\n${"# padding\n".repeat(7000)}`;
    expect(big.length).toBeGreaterThan(64 * 1024);
    const result = parse(big);
    expect(result.errors).toEqual([{ line: 0, code: "tooLarge" }]);
    expect(result.applied).toEqual([]);
    expect(result.patch).toEqual({});
  });
  it("counts bytes, not characters, against the limit", () => {
    const wide = "é".repeat(40 * 1024); // 40K characters, 80K bytes
    expect(wide.length).toBeLessThan(64 * 1024);
    expect(parse(`# ${wide}`).errors).toEqual([{ line: 0, code: "tooLarge" }]);
    const narrow = `#${"a".repeat(60 * 1024)}`;
    expect(parse(narrow).errors).toEqual([]);
  });
  it("never echoes the value of an unsupported key and truncates long key names", () => {
    const result = parse(`ssh-key-path = /home/me/.ssh/id_ed25519\n${"k".repeat(100)} = x`);
    expect(JSON.stringify(result)).not.toContain("id_ed25519");
    expect(result.unsupported[0]).toEqual({ line: 1, key: "ssh-key-path" });
    expect(result.unsupported[1].key).toHaveLength(64);
  });
  it("does not accept a font family that could carry CSS or a path", () => {
    for (const family of [
      "Evil; background: url(x)",
      "a{b}",
      "https://x/y",
      "../font",
      "Mono\u0000",
      "inherit",
      "12px",
      "A (B)",
    ]) {
      const result = parse(`font-family = ${family}`);
      expect(result.patch.fontFamily, family).toBeUndefined();
      expect(result.errors, family).toEqual([{ line: 1, code: "invalidValue" }]);
    }
  });
  it("accepts quoted families and fallback lists, keeping the quotes", () => {
    expect(parse('font-family = "Fira Code", monospace').patch.fontFamily).toBe(
      '"Fira Code", monospace',
    );
    expect(parse("font-family = 'Cascadia Mono'").patch.fontFamily).toBe("'Cascadia Mono'");
  });
  it("enforces the host's font-size bounds and plain decimals", () => {
    for (const [value, ok] of [
      ["8", true],
      ["32", true],
      ["7.9", false],
      ["32.1", false],
      ["12.5", true],
      ["1e1", false],
      ["-12", false],
      ["", false],
      ["0x10", false],
    ] as const)
      expect(parse(`font-size = ${value}`).patch.fontSize !== undefined, value).toBe(ok);
  });
  it("only fills palette slots 0 to 15", () => {
    const lines = Array.from({ length: 20 }, (_, slot) => `palette = ${slot}=#00000${slot % 10}`);
    const result = parse(lines.join("\n"));
    expect(Object.keys(result.patch.colors ?? {})).toHaveLength(16);
    expect(result.errors.map((error) => error.line)).toEqual([17, 18, 19, 20]);
    expect(parse("palette = 3").errors).toEqual([{ line: 1, code: "invalidValue" }]);
    expect(parse("palette = x=#fff").errors).toEqual([{ line: 1, code: "invalidValue" }]);
  });
});

describe("syntax", () => {
  it("reads CRLF files and reports the right line numbers", () => {
    const result = parse("# a\r\nfont-size = 11\r\nnope\r\n");
    expect(result.patch.fontSize).toBe(11);
    expect(result.errors).toEqual([{ line: 3, code: "invalidLine" }]);
  });
  it("strips trailing comments but keeps a hex value's hash", () => {
    expect(parse("background = #123456 # dark").patch.colors?.background).toBe("#123456");
    expect(parse('font-family = "A # B"  # note').patch.fontFamily).toBe('"A # B"');
    expect(parse("font-size = 12 #size").patch.fontSize).toBe(12);
  });
  it("unquotes color values and rejects an unterminated quote", () => {
    expect(parse('background = "#abcdef"').patch.colors?.background).toBe("#abcdef");
    expect(parse('background = "#abcdef').errors).toEqual([{ line: 1, code: "invalidValue" }]);
  });
  it("lets a later line replace an earlier one and records both as applied", () => {
    const result = parse("font-size = 10\nfont-size = 12");
    expect(result.patch.fontSize).toBe(12);
    expect(result.applied.map((entry) => entry.line)).toEqual([1, 2]);
  });
  it("is case sensitive about keys, like Ghostty", () => {
    const result = parse("Font-Size = 12");
    expect(result.errors).toEqual([{ line: 1, code: "invalidLine" }]);
  });
  it("handles an empty input", () => {
    expect(parse("")).toEqual({ patch: {}, applied: [], unsupported: [], errors: [] });
  });
});
