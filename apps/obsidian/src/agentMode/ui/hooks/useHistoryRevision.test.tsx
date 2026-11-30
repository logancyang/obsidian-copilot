import { act, renderHook } from "@testing-library/react";
import { useHistoryRevision } from "@/agentMode/ui/hooks/useHistoryRevision";

function makeFakeManager() {
  let revision = 0;
  const listeners = new Set<() => void>();
  const manager = {
    getHistoryRevision: () => revision,
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
  };
  const notify = (): void => {
    for (const l of listeners) l();
  };
  return {
    manager,
    saveHistory: () => {
      revision++;
      notify();
    },
    notifyWithoutHistoryChange: notify,
  };
}

describe("useHistoryRevision", () => {
  describe("useHistoryRevision()", () => {
    it("returns the manager's history revision and the new one after the manager saves a chat's history", () => {
      const fake = makeFakeManager();
      const { result } = renderHook(() => useHistoryRevision(fake.manager));
      expect(result.current).toBe(0);

      act(() => fake.saveHistory());

      expect(result.current).toBe(1);
    });

    it("does not re-render when the manager notifies without a history change", () => {
      const fake = makeFakeManager();
      let renders = 0;
      renderHook(() => {
        renders++;
        return useHistoryRevision(fake.manager);
      });
      const rendersBefore = renders;

      act(() => fake.notifyWithoutHistoryChange());

      expect(renders).toBe(rendersBefore);
    });
  });
});
