import { describe, expect, it, vi } from "vitest";
import { editTerminalAppearance, openTerminalAppearanceEditor } from "../client/editor";

const bounds = { minFontSize: 8, maxFontSize: 32 };

describe("editTerminalAppearance", () => {
  it("applies valid edits and keeps untouched settings", () => {
    const current = { fontFamily: "Mono", colors: { red: "#ff0000" } };
    const { appearance, errors } = editTerminalAppearance(
      current,
      { fontSize: "14", background: "#abc" },
      bounds,
    );
    expect(errors).toEqual([]);
    expect(appearance).toEqual({
      fontFamily: "Mono",
      fontSize: 14,
      colors: { red: "#ff0000", background: "#aabbcc" },
    });
  });
  it("never mutates the saved settings", () => {
    const current = { colors: { red: "#ff0000" } };
    editTerminalAppearance(current, { red: "#00ff00", fontSize: "12" }, bounds);
    expect(current).toEqual({ colors: { red: "#ff0000" } });
  });
  it("clears a field when its text is emptied, so it follows the theme again", () => {
    const current = {
      fontFamily: "Mono",
      fontSize: 12,
      colors: { red: "#ff0000", blue: "#0000ff" },
    };
    const { appearance, errors } = editTerminalAppearance(
      current,
      { fontFamily: "  ", fontSize: "", red: "" },
      bounds,
    );
    expect(errors).toEqual([]);
    expect(appearance).toEqual({ colors: { blue: "#0000ff" } });
  });
  it("reports every invalid field and does not apply it", () => {
    const { appearance, errors } = editTerminalAppearance(
      {},
      { fontFamily: "a;b", fontSize: "99", red: "red", green: "#12" },
      bounds,
    );
    expect(errors.sort()).toEqual(["fontFamily", "fontSize", "green", "red"]);
    expect(appearance).toEqual({ colors: {} });
  });
  it("ignores edit names it does not know", () => {
    const { appearance, errors } = editTerminalAppearance(
      {},
      { shell: "/bin/sh", cwd: "/" } as never,
      bounds,
    );
    expect(errors).toEqual([]);
    expect(appearance).toEqual({ colors: {} });
  });
  it("trims input before validating", () => {
    expect(
      editTerminalAppearance({}, { fontSize: " 13 ", cursor: " #FFF " }, bounds).appearance,
    ).toEqual({ fontSize: 13, colors: { cursor: "#ffffff" } });
  });
});

describe("editor state", () => {
  const persist = () => vi.fn(async () => {});

  it("starts empty and notifies subscribers, until they unsubscribe", () => {
    const editor = openTerminalAppearanceEditor(bounds);
    expect(editor.getState()).toMatchObject({
      edits: {},
      importText: "",
      review: null,
      busy: false,
      status: null,
      generation: 0,
    });
    const listener = vi.fn();
    const stop = editor.subscribe(listener);
    editor.setField("red", "#fff");
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    editor.setField("red", "#000");
    expect(listener).toHaveBeenCalledTimes(1);
  });
  it("edits stay drafts until saved, then clear and bump the generation", async () => {
    const editor = openTerminalAppearanceEditor(bounds);
    const save = persist();
    editor.setField("fontSize", "14");
    expect(save).not.toHaveBeenCalled();
    await editor.applyEdits({ fontFamily: "Mono" }, save);
    expect(save).toHaveBeenCalledWith({ fontFamily: "Mono", fontSize: 14, colors: {} });
    expect(editor.getState()).toMatchObject({
      edits: {},
      status: "saved",
      busy: false,
      generation: 1,
    });
  });
  it("invalid fields block the save and keep what was typed", async () => {
    const editor = openTerminalAppearanceEditor(bounds);
    const save = persist();
    editor.setField("fontSize", "huge");
    await editor.applyEdits({}, save);
    expect(save).not.toHaveBeenCalled();
    expect(editor.getState()).toMatchObject({
      status: "invalidFields",
      edits: { fontSize: "huge" },
    });
  });
  it("a failed save keeps the drafts and says so", async () => {
    const editor = openTerminalAppearanceEditor(bounds);
    editor.setField("red", "#f00");
    await editor.applyEdits({}, async () => {
      throw new Error("disk full");
    });
    expect(editor.getState()).toMatchObject({
      status: "saveFailed",
      edits: { red: "#f00" },
      busy: false,
      generation: 0,
    });
    expect(JSON.stringify(editor.getState())).not.toContain("disk full");
  });
  it("ignores input while a save is running and refuses a second save", async () => {
    const editor = openTerminalAppearanceEditor(bounds);
    let release!: () => void;
    const slow = vi.fn(() => new Promise<void>((resolve) => (release = resolve)));
    editor.setField("red", "#f00");
    const first = editor.applyEdits({}, slow);
    expect(editor.getState().busy).toBe(true);
    editor.setField("blue", "#00f");
    editor.setImportText("background = #000");
    editor.review("background = #000");
    await editor.applyEdits({}, slow);
    expect(slow).toHaveBeenCalledTimes(1);
    expect(editor.getState().edits).toEqual({ red: "#f00" });
    release();
    await first;
    expect(editor.getState().busy).toBe(false);
  });
  it("reset saves an empty appearance and clears the drafts", async () => {
    const editor = openTerminalAppearanceEditor(bounds);
    const save = persist();
    editor.setField("red", "#f00");
    await editor.reset(save);
    expect(save).toHaveBeenCalledWith({});
    expect(editor.getState()).toMatchObject({ edits: {}, status: "saved" });
  });
});

describe("reviewed import", () => {
  const text = "font-size = 15\nbackground = #101010";
  const persist = () => vi.fn(async () => {});
  it("applies nothing until the exact reviewed text is applied, then merges over the saved settings", async () => {
    const editor = openTerminalAppearanceEditor(bounds);
    const save = persist();
    editor.review(text);
    expect(editor.getState().review?.applied).toHaveLength(2);
    await editor.applyImport(text, { fontFamily: "Mono", colors: { red: "#f00" } }, save);
    expect(save).toHaveBeenCalledWith({
      fontFamily: "Mono",
      fontSize: 15,
      colors: { red: "#f00", background: "#101010" },
    });
    expect(editor.getState().status).toBe("saved");
  });
  it("keeps typed field edits when an import is applied", async () => {
    const editor = openTerminalAppearanceEditor(bounds);
    editor.setField("blue", "#00f");
    editor.review(text);
    await editor.applyImport(text, {}, persist());
    expect(editor.getState().edits).toEqual({ blue: "#00f" });
  });
  it("refuses to apply text that was edited after review", async () => {
    const editor = openTerminalAppearanceEditor(bounds);
    const save = persist();
    editor.review(text);
    await editor.applyImport(`${text}\nforeground = #ffffff`, {}, save);
    expect(save).not.toHaveBeenCalled();
    expect(editor.getState()).toMatchObject({ status: "reviewChanged", review: null });
  });
  it("refuses to apply before any review", async () => {
    const editor = openTerminalAppearanceEditor(bounds);
    const save = persist();
    await editor.applyImport(text, {}, save);
    expect(save).not.toHaveBeenCalled();
    expect(editor.getState().status).toBe("reviewChanged");
  });
  it("typing in the import box discards the review", () => {
    const editor = openTerminalAppearanceEditor(bounds);
    editor.review(text);
    editor.setImportText(`${text}\n`);
    expect(editor.getState()).toMatchObject({ review: null, reviewedText: null });
  });
  it("never applies a review that has errors or nothing to apply", async () => {
    for (const bad of ["font-size = nope", "keybind = x", "oops"]) {
      const editor = openTerminalAppearanceEditor(bounds);
      const save = persist();
      editor.review(bad);
      await editor.applyImport(bad, {}, save);
      expect(save, bad).not.toHaveBeenCalled();
    }
    const mixed = openTerminalAppearanceEditor(bounds);
    const save = persist();
    mixed.review("font-size = 12\nfont-size = nope");
    await mixed.applyImport("font-size = 12\nfont-size = nope", {}, save);
    expect(save).not.toHaveBeenCalled();
  });
  it("reports a file that could not be read or was too large", () => {
    const editor = openTerminalAppearanceEditor(bounds);
    editor.reportFileError("tooLarge");
    expect(editor.getState().status).toBe("tooLarge");
    editor.reportFileError("fileFailed");
    expect(editor.getState().status).toBe("fileFailed");
  });
  it("a failed import save keeps the review so the person can retry", async () => {
    const editor = openTerminalAppearanceEditor(bounds);
    editor.review(text);
    await editor.applyImport(text, {}, async () => {
      throw new Error("x");
    });
    expect(editor.getState()).toMatchObject({ status: "saveFailed", reviewedText: text });
    expect(editor.getState().review).not.toBeNull();
  });
});
