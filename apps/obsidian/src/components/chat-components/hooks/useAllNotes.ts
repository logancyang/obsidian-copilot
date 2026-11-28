import { useMemo } from "react";
import { useAtomValue } from "jotai";
import type { NoteRef } from "@copilot/protocol/messageContext";
import { notesAtom } from "@/state/vaultDataAtoms";
import { settingsStore, useSettingsValue } from "@/settings/model";
import { isSuggestedVaultPath } from "./noteSuggestionPaths";

export function useAllNotes(): NoteRef[] {
  const allNotes = useAtomValue(notesAtom, { store: settingsStore });
  const { copilotFolder } = useSettingsValue();

  return useMemo(
    () => allNotes.filter((note) => isSuggestedVaultPath(note.path, { copilotFolder })),
    [allNotes, copilotFolder]
  );
}
