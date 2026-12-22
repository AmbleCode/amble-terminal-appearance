import type { PluginClientContext } from "@amble/plugin/client";
import { TerminalAppearanceSection } from "./client/settings";

export default function contribute(client: PluginClientContext) {
  const removeSettings = client.addSettingsScreen({
    id: "appearance",
    title: "Terminal Appearance",
    icon: "Terminal",
    Component: TerminalAppearanceSection,
  });
  const removeCommand = client.addCommandCenterItem({
    id: "appearance",
    title: "Terminal Appearance",
    icon: "Terminal",
    keywords: ["font", "colors", "ghostty"],
    context: "global",
    onSelect({ openSettings }) {
      openSettings("appearance");
    },
  });
  return () => {
    removeCommand();
    removeSettings();
  };
}
