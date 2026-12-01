import { useMemo } from "react";
import { useAtomValue } from "jotai";
import { foldersAtom } from "@/state/vaultDataAtoms";
import { settingsStore, useSettingsValue } from "@/settings/model";
import { isSuggestedVaultPath } from "./noteSuggestionPaths";

export function useAllFolders(): string[] {
  const allFolders = useAtomValue(foldersAtom, { store: settingsStore });
  const { copilotFolder } = useSettingsValue();

  return useMemo(
    () => allFolders.filter((path) => isSuggestedVaultPath(path, { copilotFolder })),
    [allFolders, copilotFolder]
  );
}
