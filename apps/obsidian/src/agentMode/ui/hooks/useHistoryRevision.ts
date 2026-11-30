import { useCallback, useSyncExternalStore } from "react";

interface HistoryRevisionSource {
  subscribe(listener: () => void): () => void;
  getHistoryRevision(): number;
}

export function useHistoryRevision(manager: HistoryRevisionSource): number {
  const subscribe = useCallback((listener: () => void) => manager.subscribe(listener), [manager]);
  const getRevision = useCallback(() => manager.getHistoryRevision(), [manager]);
  return useSyncExternalStore(subscribe, getRevision);
}
