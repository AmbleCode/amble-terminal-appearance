import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Text, View } from "react-native";
import {
  Button,
  FormTextInput,
  SettingsCard,
  SettingsRow,
  SettingsSection,
  SettingsDisclosureRow,
  SettingsSearchSelect,
  TextFileSelection,
  useTerminalAppearanceHost,
  TerminalAppearanceProvider,
  TERMINAL_COLOR_KEYS,
  MAX_GHOSTTY_CONFIG_BYTES,
  mergeTerminalAppearance,
  type TerminalAppearanceSettings,
  type TerminalColorKey,
  type SettingsInputHandle as EditingTextInputHandle,
} from "@amble/plugin/client/terminal-appearance";
import {
  editTerminalAppearance,
  openTerminalAppearanceEditor,
  type AppearanceField,
} from "./editor";
import { TerminalAppearancePreview } from "./preview";

type ReadField = () => { text: string; initial: string };
const EMPTY_APPEARANCE: TerminalAppearanceSettings = {};
function AppearanceInput({
  field,
  label,
  initialValue,
  error,
  disabled,
  onChange,
  register,
}: {
  field: AppearanceField;
  label: string;
  initialValue: string;
  error?: string;
  disabled: boolean;
  onChange(field: AppearanceField, value: string): void;
  register(field: AppearanceField, reader: ReadField | null): void;
}) {
  const [initial] = useState(initialValue);
  const { compact, styles } = useTerminalAppearanceHost();
  const registerInput = useCallback(
    (handle: EditingTextInputHandle | null) =>
      register(field, handle ? () => ({ text: handle.getText(), initial }) : null),
    [field, initial, register],
  );
  const changeText = useCallback((text: string) => onChange(field, text), [field, onChange]);
  return (
    <SettingsRow label={label} error={error} stackOnCompact>
      <FormTextInput
        size={compact ? "md" : "sm"}
        ref={registerInput}
        initialValue={initial}
        onChangeText={changeText}
        accessibilityLabel={label}
        editable={!disabled}
        style={styles.input}
        autoCapitalize="none"
        autoCorrect={false}
        testID={`terminal-appearance-${field}`}
      />
    </SettingsRow>
  );
}

export function TerminalAppearanceSection() {
  return (
    <TerminalAppearanceProvider>
      <TerminalAppearanceControls />
    </TerminalAppearanceProvider>
  );
}

function TerminalAppearanceControls() {
  const {
    t,
    settings,
    updateSettings,
    bounds,
    resolve,
    fontOptions,
    sizeOptions,
    compact,
    styles,
    settingsStyles,
  } = useTerminalAppearanceHost();
  const [model] = useState(() => openTerminalAppearanceEditor(bounds));
  const state = useSyncExternalStore(model.subscribe, model.getState, model.getState);
  const fields = useRef(new Map<AppearanceField, ReadField>());
  const importInput = useRef<EditingTextInputHandle>(null);
  const fileTextAtStart = useRef("");
  const current = settings.terminalAppearance ?? EMPTY_APPEARANCE;
  const draft = editTerminalAppearance(current, state.edits, bounds);
  const configStyle = useMemo(() => [styles.input, styles.config], [styles.input, styles.config]);
  const fontSetters = useMemo(
    () => ({
      fontFamily: (value: string) => model.setField("fontFamily", value),
      fontSize: (value: string) => model.setField("fontSize", value),
    }),
    [model],
  );
  const registerField = useCallback((name: AppearanceField, read: ReadField | null) => {
    if (read) fields.current.set(name, read);
    else fields.current.delete(name);
  }, []);
  const persist = useCallback(
    (terminalAppearance: TerminalAppearanceSettings) => updateSettings({ terminalAppearance }),
    [updateSettings],
  );
  const persistEdits = useCallback(() => {
    const edits = { ...model.getState().edits };
    return updateSettings((saved) => ({
      terminalAppearance: editTerminalAppearance(saved.terminalAppearance ?? {}, edits, bounds)
        .appearance,
    }));
  }, [model, updateSettings, bounds]);
  const label = (field: AppearanceField) => t(`settings.appearance.terminal.fields.${field}`);
  const fontPicker = (field: "fontFamily" | "fontSize") => (
    <SettingsSearchSelect
      testID={`terminal-appearance-${field}`}
      searchPlaceholder={t(
        field === "fontFamily"
          ? "settings.appearance.fonts.searchPlaceholder"
          : "settings.appearance.fonts.searchSizePlaceholder",
      )}
      customValuePrefix={t("settings.appearance.fonts.useCustomFont")}
      fontPreview={field === "fontFamily"}
      label={label(field)}
      value={state.edits[field] ?? String(current[field] ?? "")}
      options={field === "fontFamily" ? fontOptions : sizeOptions}
      disabled={state.busy}
      error={
        draft.errors.includes(field)
          ? t("settings.appearance.terminal.invalidField", { ...bounds })
          : undefined
      }
      onChange={fontSetters[field]}
    />
  );
  const fieldInput = (field: TerminalColorKey) => (
    <AppearanceInput
      key={`${state.generation}:${field}`}
      field={field}
      label={label(field)}
      disabled={state.busy}
      initialValue={state.edits[field] ?? current.colors?.[field] ?? ""}
      error={
        draft.errors.includes(field)
          ? t("settings.appearance.terminal.invalidField", { ...bounds })
          : undefined
      }
      register={registerField}
      onChange={model.setField}
    />
  );
  const flushFields = useCallback(() => {
    for (const [field, read] of fields.current) {
      const { text, initial } = read();
      if (text !== (model.getState().edits[field] ?? initial)) model.setField(field, text);
    }
  }, [model]);
  const readImport = useCallback(
    () => importInput.current?.getText() ?? state.importText,
    [state.importText],
  );
  const review = state.review;
  const reviewFields = review
    ? {
        ...(review.patch.fontFamily !== undefined ? { fontFamily: review.patch.fontFamily } : {}),
        ...(review.patch.fontSize !== undefined ? { fontSize: String(review.patch.fontSize) } : {}),
        ...review.patch.colors,
      }
    : {};
  const saveEdits = useCallback(() => {
    flushFields();
    void model.applyEdits(current, persistEdits);
  }, [flushFields, model, current, persistEdits]);
  const reset = useCallback(() => {
    void model.reset(persist);
  }, [model, persist]);
  const startFile = useCallback(() => {
    fileTextAtStart.current = readImport();
    model.setImportText(readImport());
  }, [readImport, model]);
  const selectFile = useCallback(
    (text: string) => {
      if (readImport() !== fileTextAtStart.current) return;
      importInput.current?.replaceText(text);
      model.setImportText(text);
    },
    [readImport, model],
  );
  const reviewImport = useCallback(() => model.review(readImport()), [model, readImport]);
  const applyImport = useCallback(() => {
    if (!review) return;
    const patch = review.patch;
    void model.applyImport(readImport(), current, () =>
      updateSettings((saved) => ({
        terminalAppearance: mergeTerminalAppearance(saved.terminalAppearance ?? {}, patch),
      })),
    );
  }, [review, model, readImport, current, updateSettings]);
  return (
    <SettingsSection
      title={t("settings.appearance.terminal.title")}
      info={t("settings.appearance.terminal.scope")}
      testID="settings-appearance-terminal"
    >
      <View style={styles.content}>
        <SettingsCard>
          {fontPicker("fontFamily")}
          {fontPicker("fontSize")}
        </SettingsCard>
        <Text style={settingsStyles.rowHint}>
          {t("settings.appearance.terminal.inherit", { ...bounds })}
        </Text>
        <TerminalAppearancePreview appearance={resolve(draft.appearance)} />
        <SettingsDisclosureRow
          title={t("settings.appearance.terminal.colors")}
          testID="terminal-appearance-colors"
        >
          <SettingsCard>{TERMINAL_COLOR_KEYS.map(fieldInput)}</SettingsCard>
        </SettingsDisclosureRow>
        <View style={styles.actions}>
          <Button size="sm" disabled={state.busy} onPress={saveEdits}>
            {t("settings.appearance.terminal.save")}
          </Button>
          <Button variant="outline" size="sm" disabled={state.busy} onPress={reset}>
            {t("settings.appearance.terminal.reset")}
          </Button>
        </View>
        <SettingsDisclosureRow
          title={t("settings.appearance.terminal.importTitle")}
          testID="terminal-appearance-import"
        >
          <View style={styles.content}>
            <TextFileSelection
              label={t("settings.appearance.terminal.chooseFile")}
              nativeHint={t("settings.appearance.terminal.pasteOnDevice")}
              maxBytes={MAX_GHOSTTY_CONFIG_BYTES}
              disabled={state.busy}
              onStart={startFile}
              onSelect={selectFile}
              onError={model.reportFileError}
            />
            <FormTextInput
              size={compact ? "md" : "sm"}
              ref={importInput}
              initialValue={state.importText}
              onChangeText={model.setImportText}
              editable={!state.busy}
              multiline
              accessibilityLabel={t("settings.appearance.terminal.configText")}
              style={configStyle}
              autoCapitalize="none"
              autoCorrect={false}
              testID="terminal-appearance-config"
            />
            <Button variant="outline" size="sm" disabled={state.busy} onPress={reviewImport}>
              {t("settings.appearance.terminal.review")}
            </Button>
            {review ? (
              <View testID="terminal-appearance-review" style={styles.content}>
                <Text style={settingsStyles.rowTitle}>
                  {t("settings.appearance.terminal.changes")}
                </Text>
                {Object.entries(reviewFields).map(([field, value]) => (
                  <Text key={field} style={settingsStyles.rowValue}>
                    {label(field as AppearanceField)}: {value}
                  </Text>
                ))}
                {!review.applied.length ? (
                  <Text style={settingsStyles.rowHint}>
                    {t("settings.appearance.terminal.noChanges")}
                  </Text>
                ) : null}
                {review.unsupported.map(({ line, key }) => (
                  <Text key={line} style={settingsStyles.rowHint}>
                    {t("settings.appearance.terminal.unsupported", { line, key })}
                  </Text>
                ))}
                {review.errors.map(({ line, code }) => (
                  <Text key={line} accessibilityRole="alert" style={settingsStyles.rowError}>
                    {t(`settings.appearance.terminal.errors.${code}`, { line, ...bounds })}
                  </Text>
                ))}
                {review.applied.length > 0 && !review.errors.length ? (
                  <>
                    <TerminalAppearancePreview
                      appearance={resolve({
                        ...current,
                        ...review.patch,
                        colors: { ...current.colors, ...review.patch.colors },
                      })}
                    />
                    <Button size="sm" disabled={state.busy} onPress={applyImport}>
                      {t("settings.appearance.terminal.applyImport")}
                    </Button>
                  </>
                ) : null}
              </View>
            ) : null}
          </View>
        </SettingsDisclosureRow>
        {state.status ? (
          <Text
            accessibilityRole={state.status === "saved" ? undefined : "alert"}
            style={state.status === "saved" ? settingsStyles.rowHint : settingsStyles.rowError}
          >
            {t(`settings.appearance.terminal.status.${state.status}`)}
          </Text>
        ) : null}
      </View>
    </SettingsSection>
  );
}
