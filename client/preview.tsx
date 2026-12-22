// Contains work by Silent Hacks, Apache-2.0 (see ../LICENSE).
// Modified by Amble: injected resolved appearance, platform font
// selection, wrapping sample content, no terminal process or session lifecycle.
import { Text, View } from "react-native";
import { useMemo } from "react";
import {
  useTerminalAppearanceHost,
  type ResolvedTerminalAppearance,
} from "@amble/plugin/client/terminal-appearance";

export function TerminalAppearancePreview({
  appearance,
}: {
  appearance: ResolvedTerminalAppearance;
}) {
  const { t, styles } = useTerminalAppearanceHost();
  const colors = appearance.xtermTheme;
  const fontFamily = appearance.fontFamily;
  const previewStyle = useMemo(
    () => [styles.preview, { backgroundColor: colors.background }],
    [styles.preview, colors.background],
  );
  const sampleStyles = useMemo(
    () => ({
      text: { fontFamily, fontSize: appearance.fontSize, color: colors.foreground },
      prompt: { color: colors.green },
      path: { color: colors.blue },
      selection: { backgroundColor: colors.selectionBackground, color: colors.selectionForeground },
      error: { color: colors.red },
      cursor: { color: colors.cursorAccent, backgroundColor: colors.cursor },
    }),
    [
      fontFamily,
      appearance.fontSize,
      colors.foreground,
      colors.green,
      colors.blue,
      colors.selectionBackground,
      colors.selectionForeground,
      colors.red,
      colors.cursorAccent,
      colors.cursor,
    ],
  );
  return (
    <View
      testID="terminal-appearance-preview"
      accessibilityLabel={t("settings.appearance.terminal.preview")}
      style={previewStyle}
    >
      <Text style={sampleStyles.text}>
        <Text style={sampleStyles.prompt}>❯ </Text>~/lyre
      </Text>
      <Text style={sampleStyles.text}>
        <Text style={sampleStyles.path}>src/ </Text>
        <Text style={sampleStyles.selection}>README.md</Text>
      </Text>
      <Text style={sampleStyles.text}>
        <Text style={sampleStyles.error}>error: </Text>sample output
      </Text>
      <Text style={sampleStyles.text}>
        ❯ <Text style={sampleStyles.cursor}> </Text>
      </Text>
    </View>
  );
}
