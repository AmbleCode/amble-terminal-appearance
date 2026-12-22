import {
  TERMINAL_COLOR_KEYS,
  isTerminalFontFamily,
  normalizeTerminalColor,
  parseTerminalFontSize,
  mergeTerminalAppearance,
  type TerminalAppearanceSettings,
  type TerminalFontBounds,
  type TerminalColorKey,
} from "@amble/plugin/client/terminal-appearance";
import { parseGhosttyConfig, type GhosttyImportReview } from "./ghostty-import";

export type AppearanceField = "fontFamily" | "fontSize" | TerminalColorKey;
type Save = (appearance: TerminalAppearanceSettings) => Promise<void>;
export function editTerminalAppearance(
  current: TerminalAppearanceSettings,
  edits: Partial<Record<AppearanceField, string>>,
  bounds: TerminalFontBounds,
) {
  const appearance = { ...current, colors: { ...current.colors } };
  const errors: AppearanceField[] = [];
  for (const [name, raw] of Object.entries(edits)) {
    const field = name as AppearanceField;
    const text = raw.trim();
    if (field === "fontFamily") {
      if (!text) delete appearance.fontFamily;
      else if (isTerminalFontFamily(text)) appearance.fontFamily = text;
      else errors.push(field);
    } else if (field === "fontSize") {
      const size = parseTerminalFontSize(text, bounds);
      if (!text) delete appearance.fontSize;
      else if (size !== undefined) appearance.fontSize = size;
      else errors.push(field);
    } else if (TERMINAL_COLOR_KEYS.includes(field)) {
      const color = normalizeTerminalColor(text);
      if (!text) delete appearance.colors[field];
      else if (color) appearance.colors[field] = color;
      else errors.push(field);
    }
  }
  return { appearance, errors };
}

export function openTerminalAppearanceEditor(bounds: TerminalFontBounds) {
  let state = {
    edits: {} as Partial<Record<AppearanceField, string>>,
    importText: "",
    review: null as GhosttyImportReview | null,
    reviewedText: null as string | null,
    busy: false,
    generation: 0,
    status: null as
      | null
      | "saved"
      | "saveFailed"
      | "reviewChanged"
      | "invalidFields"
      | "fileFailed"
      | "tooLarge",
  };
  const listeners = new Set<() => void>();
  const publish = (patch: Partial<typeof state>) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };
  const save = async (appearance: TerminalAppearanceSettings, persist: Save, clearEdits = true) => {
    if (state.busy) return;
    publish({ busy: true, status: null });
    try {
      await persist(appearance);
      publish({
        edits: clearEdits ? {} : state.edits,
        generation: state.generation + 1,
        status: "saved",
      });
    } catch {
      publish({ status: "saveFailed" });
    } finally {
      publish({ busy: false });
    }
  };
  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setField(field: AppearanceField, value: string) {
      if (!state.busy) publish({ edits: { ...state.edits, [field]: value }, status: null });
    },
    setImportText(text: string) {
      if (!state.busy)
        publish({ importText: text, review: null, reviewedText: null, status: null });
    },
    reportFileError(status: "fileFailed" | "tooLarge") {
      publish({ status });
    },
    review(text: string) {
      if (!state.busy)
        publish({
          importText: text,
          review: parseGhosttyConfig(text, bounds),
          reviewedText: text,
          status: null,
        });
    },
    async applyEdits(current: TerminalAppearanceSettings, persist: Save) {
      const result = editTerminalAppearance(current, state.edits, bounds);
      if (result.errors.length) {
        publish({ status: "invalidFields" });
        return;
      }
      await save(result.appearance, persist);
    },
    async applyImport(text: string, current: TerminalAppearanceSettings, persist: Save) {
      if (state.busy) return;
      if (!state.review || state.reviewedText !== text) {
        publish({ importText: text, review: null, reviewedText: null, status: "reviewChanged" });
        return;
      }
      // Parse actual text again: never submit a remembered last-valid result.
      const review = parseGhosttyConfig(text, bounds);
      if (review.errors.length || !review.applied.length) return;
      await save(mergeTerminalAppearance(current, review.patch), persist, false);
    },
    async reset(persist: Save) {
      await save({}, persist);
    },
  };
}
