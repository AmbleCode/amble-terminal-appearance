// Contains work by Silent Hacks, Apache-2.0 (see ../LICENSE).
// Modified by Amble: bounded input, strict numeric/color/font
// validation, line-based diagnostics, no filesystem access or unrelated settings.
import {
  ANSI_COLOR_KEYS,
  MAX_GHOSTTY_CONFIG_BYTES,
  isTerminalFontFamily,
  normalizeTerminalColor,
  parseTerminalFontSize,
  type TerminalAppearanceSettings,
  type TerminalColorKey,
  type TerminalFontBounds,
} from "@amble/plugin/client/terminal-appearance";

const COLOR_KEYS: Record<string, TerminalColorKey> = {
  background: "background",
  foreground: "foreground",
  "cursor-color": "cursor",
  "cursor-text": "cursorAccent",
  "selection-background": "selectionBackground",
  "selection-foreground": "selectionForeground",
};
export interface GhosttyImportReview {
  patch: TerminalAppearanceSettings;
  applied: { line: number; key: string; value: string }[];
  unsupported: { line: number; key: string }[];
  errors: { line: number; code: "invalidValue" | "invalidLine" | "tooLarge" }[];
}

function utf8Size(text: string): number {
  // No TextEncoder requirement on native; lone surrogates count as replacement bytes.
  let size = 0;
  for (const char of text) {
    const point = char.codePointAt(0)!;
    if (point <= 0x7f) size += 1;
    else if (point <= 0x7ff) size += 2;
    else if (point <= 0xffff) size += 3;
    else size += 4;
    if (size > MAX_GHOSTTY_CONFIG_BYTES) break;
  }
  return size;
}

function stripComment(value: string): string {
  let quote = "";
  for (let index = 0; index < value.length; index++) {
    const char = value[index];
    if (quote) {
      if (char === quote) quote = "";
    } else if (char === '"' || char === "'") quote = char;
    else if (char === "#" && index > 0 && /\s/.test(value[index - 1]))
      return value.slice(0, index).trim();
  }
  return value.trim();
}

function unquote(value: string): string {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  )
    return value.slice(1, -1);
  return value;
}

export function parseGhosttyConfig(text: string, bounds: TerminalFontBounds): GhosttyImportReview {
  const review: GhosttyImportReview = { patch: {}, applied: [], unsupported: [], errors: [] };
  if (text.length > MAX_GHOSTTY_CONFIG_BYTES || utf8Size(text) > MAX_GHOSTTY_CONFIG_BYTES) {
    review.errors.push({ line: 0, code: "tooLarge" });
    return review;
  }
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    const input = raw.trim();
    if (!input || input.startsWith("#")) return;
    const match = /^([a-z][a-z0-9-]*)\s*=\s*(.*)$/.exec(input);
    if (!match) {
      review.errors.push({ line, code: "invalidLine" });
      return;
    }
    const key = match[1];
    let value = match[2].trim();
    // Strip trailing comments without treating a hex value's # as a comment.
    value = stripComment(value);
    if (key !== "font-family") value = unquote(value);
    let valid = false;
    if (key === "font-family") {
      valid = isTerminalFontFamily(value);
      if (valid) review.patch.fontFamily = value;
    } else if (key === "font-size") {
      const size = parseTerminalFontSize(value, bounds);
      valid = size !== undefined;
      if (valid) review.patch.fontSize = size;
    } else if (Object.hasOwn(COLOR_KEYS, key)) {
      const color = normalizeTerminalColor(value);
      valid = color !== undefined;
      if (color) review.patch.colors = { ...review.patch.colors, [COLOR_KEYS[key]]: color };
    } else if (key === "palette") {
      const palette = /^(\d{1,2})\s*=\s*(\S+)$/.exec(value);
      const color = palette && normalizeTerminalColor(palette[2]);
      const slot = palette ? Number(palette[1]) : -1;
      valid = !!color && slot >= 0 && slot < ANSI_COLOR_KEYS.length;
      if (valid && color)
        review.patch.colors = { ...review.patch.colors, [ANSI_COLOR_KEYS[slot]]: color };
    } else {
      // Never echo unknown values (they may contain credentials or file paths).
      review.unsupported.push({ line, key: key.slice(0, 64) });
      return;
    }
    if (valid) review.applied.push({ line, key, value });
    else review.errors.push({ line, code: "invalidValue" });
  });
  return review;
}
