import React, { createContext, useContext, useMemo } from "react";
import type { NoteRef } from "@copilot/protocol/messageContext";

interface ActiveFileContextType {
  currentActiveFile: NoteRef | null;
}

const ActiveFileContext = createContext<ActiveFileContextType | undefined>(undefined);

export function useActiveFile(): NoteRef | null {
  const context = useContext(ActiveFileContext);
  if (context === undefined) {
    return null;
  }
  return context.currentActiveFile;
}

interface ActiveFileProviderProps {
  currentActiveFile: NoteRef | null;
  children: React.ReactNode;
}

export function ActiveFileProvider({ currentActiveFile, children }: ActiveFileProviderProps) {
  const value = useMemo(() => ({ currentActiveFile }), [currentActiveFile]);
  return <ActiveFileContext.Provider value={value}>{children}</ActiveFileContext.Provider>;
}
