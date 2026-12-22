// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { forwardRef, useImperativeHandle, useRef, type ReactNode } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TerminalAppearanceSettings } from "@amble/plugin/client/terminal-appearance";

type Saved = { terminalAppearance?: TerminalAppearanceSettings };
const host = {
  saved: {} as Saved,
  updateSettings: vi.fn(),
};
const bounds = { minFontSize: 8, maxFontSize: 32 };

// A minimal stand-in for the host's presentation components; the logic under test is the add-on's.
vi.mock("@amble/plugin/client/terminal-appearance", async () => {
  const real = await vi.importActual<typeof import("@amble/plugin/client/terminal-appearance")>(
    "@amble/plugin/client/terminal-appearance",
  );
  const Box = ({ children }: { children?: ReactNode }) => <View>{children}</View>;
  return {
    ...real,
    TerminalAppearanceProvider: Box,
    SettingsCard: Box,
    SettingsSection: ({ title, children }: { title: string; children?: ReactNode }) => (
      <View>
        <Text>{title}</Text>
        {children}
      </View>
    ),
    SettingsDisclosureRow: ({ title, children }: { title: string; children?: ReactNode }) => (
      <View>
        <Text>{title}</Text>
        {children}
      </View>
    ),
    SettingsRow: ({
      label,
      error,
      children,
    }: {
      label: string;
      error?: string;
      children?: ReactNode;
    }) => (
      <View>
        <Text>{label}</Text>
        {error ? <Text accessibilityRole="alert">{error}</Text> : null}
        {children}
      </View>
    ),
    SettingsSearchSelect: ({ testID, value, onChange, error, label }: any) => (
      <View>
        <Text>{label}</Text>
        {error ? <Text accessibilityRole="alert">{error}</Text> : null}
        <TextInput testID={testID} value={value} onChangeText={onChange} />
      </View>
    ),
    Button: ({ children, onPress, disabled }: any) => (
      <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}>
        <Text>{children}</Text>
      </Pressable>
    ),
    FormTextInput: forwardRef(
      ({ initialValue, onChangeText, testID, editable, multiline }: any, ref) => {
        const text = useRef(initialValue ?? "");
        const input = useRef<any>(null);
        useImperativeHandle(ref, () => ({
          getText: () => text.current,
          replaceText: (next: string) => {
            text.current = next;
            if (input.current) input.current.value = next;
          },
        }));
        return (
          <TextInput
            ref={input}
            testID={testID}
            defaultValue={initialValue}
            editable={editable}
            multiline={multiline}
            onChangeText={(next) => {
              text.current = next;
              onChangeText?.(next);
            }}
          />
        );
      },
    ),
    TextFileSelection: ({ label, onStart, onSelect, onError }: any) => (
      <View>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            onStart();
            onSelect("font-size = 20");
          }}
        >
          <Text>{label}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => onError("tooLarge")}>
          <Text>file-too-large</Text>
        </Pressable>
      </View>
    ),
    useTerminalAppearanceHost: () => ({
      t: (key: string, values?: Record<string, unknown>) =>
        values?.line !== undefined ? `${key}:${values.line}` : key,
      settings: host.saved,
      updateSettings: host.updateSettings,
      bounds,
      resolve: (appearance: TerminalAppearanceSettings) => ({
        fontFamily: appearance.fontFamily ?? "mono",
        fontSize: appearance.fontSize ?? 12,
        xtermTheme: { background: "#000000", ...appearance.colors },
      }),
      fontOptions: [],
      sizeOptions: [],
      compact: false,
      styles: { content: {}, actions: {}, input: {}, config: {}, preview: {} },
      settingsStyles: { rowHint: {}, rowTitle: {}, rowValue: {}, rowError: {} },
    }),
  };
});
const { TerminalAppearanceSection } = await import("../client/settings");

const t = (key: string) => `settings.appearance.terminal.${key}`;
const press = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByText(name));
  });
};
const type = async (testID: string, text: string) => {
  await act(async () => {
    fireEvent.change(screen.getByTestId(testID), { target: { value: text } });
  });
};
/** Run the update the screen handed to the host against the settings it currently holds. */
const applied = (): Saved => {
  const update = host.updateSettings.mock.calls.at(-1)![0];
  return typeof update === "function" ? update(host.saved) : update;
};

beforeEach(() => {
  host.saved = {};
  host.updateSettings = vi.fn(async () => {});
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(cleanup);

describe("Terminal Appearance screen", () => {
  it("shows the title, scope, preview and both action buttons", async () => {
    render(<TerminalAppearanceSection />);
    expect(screen.getByText(t("title"))).toBeTruthy();
    expect(screen.getByTestId("terminal-appearance-preview")).toBeTruthy();
    expect(screen.getByText(t("save"))).toBeTruthy();
    expect(screen.getByText(t("reset"))).toBeTruthy();
    expect(screen.getByText(t("inherit"))).toBeTruthy();
    expect(host.updateSettings).not.toHaveBeenCalled();
  });

  it("edits stay a draft until Save, then merge into the saved settings", async () => {
    host.saved = { terminalAppearance: { fontFamily: "Mono", colors: { red: "#ff0000" } } };
    render(<TerminalAppearanceSection />);
    await type("terminal-appearance-fontSize", "15");
    await type("terminal-appearance-background", "#abc");
    expect(host.updateSettings).not.toHaveBeenCalled();
    await press(t("save"));
    expect(host.updateSettings).toHaveBeenCalledTimes(1);
    expect(applied()).toEqual({
      terminalAppearance: {
        fontFamily: "Mono",
        fontSize: 15,
        colors: { red: "#ff0000", background: "#aabbcc" },
      },
    });
    expect(screen.getByText(t("status.saved"))).toBeTruthy();
  });

  it("an invalid value blocks Save and is flagged on its field", async () => {
    render(<TerminalAppearanceSection />);
    await type("terminal-appearance-fontSize", "99");
    await type("terminal-appearance-red", "red");
    await press(t("save"));
    expect(host.updateSettings).not.toHaveBeenCalled();
    expect(screen.getByText(t("status.invalidFields"))).toBeTruthy();
    expect(screen.getAllByText(t("invalidField")).length).toBe(2);
  });

  it("a failed save keeps the edits and reports it", async () => {
    host.updateSettings = vi.fn(async () => {
      throw new Error("denied");
    });
    render(<TerminalAppearanceSection />);
    await type("terminal-appearance-fontSize", "14");
    await press(t("save"));
    expect(screen.getByText(t("status.saveFailed"))).toBeTruthy();
    expect((screen.getByTestId("terminal-appearance-fontSize") as HTMLInputElement).value).toBe(
      "14",
    );
  });

  it("Reset saves an empty appearance without touching other settings", async () => {
    host.saved = { terminalAppearance: { fontSize: 20 } };
    render(<TerminalAppearanceSection />);
    await press(t("reset"));
    expect(host.updateSettings).toHaveBeenCalledWith({ terminalAppearance: {} });
  });

  it("Review shows what an import would change and Apply merges only that", async () => {
    host.saved = { terminalAppearance: { fontFamily: "Mono", colors: { red: "#ff0000" } } };
    render(<TerminalAppearanceSection />);
    await type(
      "terminal-appearance-config",
      "font-size = 18\nbackground = #101010\nkeybind = x\nbad line",
    );
    await press(t("review"));
    const review = screen.getByTestId("terminal-appearance-review");
    expect(review.textContent).toContain(`${t("fields.fontSize")}: 18`);
    expect(review.textContent).toContain(`${t("fields.background")}: #101010`);
    expect(review.textContent).toContain(`${t("unsupported")}:3`);
    expect(review.textContent).toContain(`${t("errors.invalidLine")}:4`);
    // An error in the file means nothing can be applied until it is fixed.
    expect(screen.queryByText(t("applyImport"))).toBeNull();
    await type("terminal-appearance-config", "font-size = 18\nbackground = #101010");
    await press(t("review"));
    await press(t("applyImport"));
    expect(applied()).toEqual({
      terminalAppearance: {
        fontFamily: "Mono",
        fontSize: 18,
        colors: { red: "#ff0000", background: "#101010" },
      },
    });
  });

  it("an import with nothing supported says so and offers no Apply", async () => {
    render(<TerminalAppearanceSection />);
    await type("terminal-appearance-config", "theme = nord");
    await press(t("review"));
    expect(screen.getByText(t("noChanges"))).toBeTruthy();
    expect(screen.queryByText(t("applyImport"))).toBeNull();
  });

  it("choosing a file fills the import box, and text edited afterwards needs a fresh review", async () => {
    render(<TerminalAppearanceSection />);
    await press(t("chooseFile"));
    await press(t("review"));
    expect(screen.getByTestId("terminal-appearance-review").textContent).toContain(
      `${t("fields.fontSize")}: 20`,
    );
    await type("terminal-appearance-config", "font-size = 21");
    expect(screen.queryByTestId("terminal-appearance-review")).toBeNull();
    expect(host.updateSettings).not.toHaveBeenCalled();
  });

  it("a file the host could not read or that is too large is reported", async () => {
    render(<TerminalAppearanceSection />);
    await press("file-too-large");
    expect(screen.getByText(t("status.tooLarge"))).toBeTruthy();
  });

  it("the preview follows the draft before anything is saved", async () => {
    render(<TerminalAppearanceSection />);
    const before = screen.getByTestId("terminal-appearance-preview");
    expect(before).toBeTruthy();
    await type("terminal-appearance-background", "#123456");
    expect(host.updateSettings).not.toHaveBeenCalled();
    const style = getComputedStyle(screen.getByTestId("terminal-appearance-preview"));
    expect(style.backgroundColor.replace(/\s/g, "")).toMatch(/rgb\(18,52,86\)|#123456/);
  });
});
