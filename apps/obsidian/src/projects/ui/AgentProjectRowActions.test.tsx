const mockConfirmModals: { onConfirm: () => Promise<void> | void; content: unknown }[] = [];

jest.mock("@/components/modals/ConfirmModal", () => ({
  ConfirmModal: jest.fn().mockImplementation((_app, onConfirm, content) => {
    mockConfirmModals.push({ onConfirm, content });
    return { open: jest.fn() };
  }),
}));

jest.mock("@/logger", () => ({ ...jest.requireActual("@/logger"), logError: jest.fn() }));
jest.mock("@/projects/ProjectFileManager", () => ({
  ProjectFileManager: { getInstance: jest.fn() },
}));

import type { ProjectConfig } from "@/aiParams";
import { projectRowActions, revealProjectFolder } from "@/projects/ui/AgentProjectRowActions";
import { ProjectFileManager } from "@/projects/ProjectFileManager";
import { App, Notice } from "obsidian";

const PROJECT = { id: "garden", name: "Garden plans" } as ProjectConfig;

function mockFileManager() {
  const manager = {
    setProjectArchived: jest.fn(async () => {}),
    deleteProject: jest.fn(async () => {}),
  };
  jest.mocked(ProjectFileManager.getInstance).mockReturnValue(manager as never);
  return manager;
}

describe("AgentProjectRowActions", () => {
  beforeEach(() => {
    mockConfirmModals.length = 0;
  });

  describe("revealProjectFolder()", () => {
    it("explains when the project folder is unavailable in the file explorer", () => {
      revealProjectFolder(new App(), PROJECT);
      expect(Notice).toHaveBeenCalledWith(
        `Can't reveal "Garden plans" — its folder isn't visible in the file explorer.`
      );
    });
  });

  describe("projectRowActions()", () => {
    it("archives the chosen project", async () => {
      const manager = mockFileManager();
      await projectRowActions({ app: new App(), project: PROJECT }).archive();
      expect(manager.setProjectArchived).toHaveBeenCalledWith("garden", true);
    });

    it("deletes the project only after confirmation", async () => {
      const manager = mockFileManager();
      projectRowActions({ app: new App(), project: PROJECT }).remove();
      expect(manager.deleteProject).not.toHaveBeenCalled();
      await mockConfirmModals[0].onConfirm();
      expect(manager.deleteProject).toHaveBeenCalledWith("garden");
    });
  });
});
