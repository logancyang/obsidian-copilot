import type { ProjectConfig } from "@/aiParams";
import {
  updateCachedProjectRecords,
  useActiveProjects,
  useArchivedProjects,
  useProjectNamesById,
  useProjects,
} from "@/projects/state";
import type { ProjectFileRecord } from "@/projects/type";
import { act, renderHook } from "@testing-library/react";

function record(id: string, archivedAt?: number): ProjectFileRecord {
  const project: ProjectConfig = {
    id,
    name: id,
    systemPrompt: "",
    contextSource: {},
    created: 0,
    UsageTimestamps: 0,
    archivedAt,
  };
  return { project, filePath: `projects/${id}/project.md`, folderName: id };
}

function named(id: string, name: string, archivedAt?: number): ProjectFileRecord {
  const base = record(id, archivedAt);
  return { ...base, project: { ...base.project, name } };
}

describe("state", () => {
  beforeEach(() => {
    act(() => updateCachedProjectRecords([]));
  });

  describe("useActiveProjects()", () => {
    it("lists the projects that are not archived, leaving out archived ones", () => {
      act(() => updateCachedProjectRecords([record("a"), record("b", 5_000), record("c")]));

      const { result } = renderHook(() => useActiveProjects());

      expect(result.current.map((project) => project.id)).toEqual(["a", "c"]);
    });

    it("returns the same empty array while nothing is active", () => {
      act(() => updateCachedProjectRecords([record("a", 5_000)]));
      const { result } = renderHook(() => useActiveProjects());
      const first = result.current;

      act(() => updateCachedProjectRecords([record("a", 5_000), record("b", 6_000)]));

      expect(result.current).toEqual([]);
      expect(result.current).toBe(first);
    });
  });

  describe("useArchivedProjects()", () => {
    it("lists only archived projects and follows an unarchive", () => {
      act(() => updateCachedProjectRecords([record("a"), record("b", 5_000)]));
      const { result } = renderHook(() => useArchivedProjects());
      expect(result.current.map((project) => project.id)).toEqual(["b"]);

      act(() => updateCachedProjectRecords([record("a"), record("b")]));

      expect(result.current).toEqual([]);
    });
  });

  describe("useProjectsLoaded()", () => {
    it(`reports the projects as loaded only once the projects folder has been read, even when it holds none (https://github.com/Brevilabs/obsidian-copilot-private/issues/1138)`, () => {
      jest.isolateModules(() => {
        /* eslint-disable @typescript-eslint/no-require-imports */
        const fresh = require("@/projects/state") as typeof import("@/projects/state");
        const testing =
          require("@testing-library/react/pure") as typeof import("@testing-library/react");
        /* eslint-enable @typescript-eslint/no-require-imports */
        const { result, unmount } = testing.renderHook(() => fresh.useProjectsLoaded());
        expect(result.current).toBe(false);

        testing.act(() => fresh.updateCachedProjectRecords([]));

        expect(result.current).toBe(true);
        unmount();
      });
    });
  });

  describe("useProjects()", () => {
    it("lists archived and active projects together", () => {
      act(() => updateCachedProjectRecords([record("a"), record("b", 5_000)]));

      const { result } = renderHook(() => useProjects());

      expect(result.current.map((project) => project.id)).toEqual(["a", "b"]);
    });
  });

  describe("useProjectNamesById()", () => {
    it("names every project by its id, archived ones included, and follows a rename (https://github.com/Brevilabs/obsidian-copilot-private/issues/1134)", () => {
      act(() =>
        updateCachedProjectRecords([named("a", "Fall launch"), named("b", "Old trip", 5_000)])
      );
      const { result } = renderHook(() => useProjectNamesById());
      expect(result.current).toEqual({ a: "Fall launch", b: "Old trip" });

      act(() => updateCachedProjectRecords([named("a", "Launch")]));

      expect(result.current).toEqual({ a: "Launch" });
    });

    it("returns the same empty record while there are no projects", () => {
      const { result } = renderHook(() => useProjectNamesById());
      const first = result.current;

      act(() => updateCachedProjectRecords([]));

      expect(result.current).toEqual({});
      expect(result.current).toBe(first);
    });
  });
});
