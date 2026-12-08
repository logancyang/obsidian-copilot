import type { App, EventRef } from "obsidian";

export interface FakeWorkspaceApp {
  app: App;
  setLeaves: (leavesByViewType: Record<string, number>) => void;
  layoutListenerCount: () => number;
}

export function makeFakeWorkspaceApp(): FakeWorkspaceApp {
  let leavesByViewType: Record<string, number> = {};
  const listenersByRef = new Map<EventRef, () => void>();
  const setLeaves = (next: Record<string, number>): void => {
    leavesByViewType = next;
    for (const listener of listenersByRef.values()) listener();
  };
  const app = {
    workspace: {
      getLeavesOfType: (viewType: string): object[] =>
        Array.from({ length: leavesByViewType[viewType] ?? 0 }, () => ({})),
      on: (_event: string, listener: () => void) => {
        const ref = {} as EventRef;
        listenersByRef.set(ref, listener);
        return ref;
      },
      offref: (ref: EventRef) => {
        listenersByRef.delete(ref);
      },
      detachLeavesOfType: (viewType: string) => setLeaves({ ...leavesByViewType, [viewType]: 0 }),
    },
  } as unknown as App;
  return {
    app,
    setLeaves,
    layoutListenerCount: () => listenersByRef.size,
  };
}
