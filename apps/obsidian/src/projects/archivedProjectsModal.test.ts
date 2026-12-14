import type { ProjectConfig } from "@/aiParams";
import { ReactModal } from "@/components/modals/ReactModal";
import { ArchivedProjectsModal } from "@/projects/archivedProjectsModal";
import { act, fireEvent, within } from "@testing-library/react";
import { App, Notice } from "obsidian";

jest.mock("@/logger", () => ({ logInfo: jest.fn(), logWarn: jest.fn(), logError: jest.fn() }));
let mockArchived: ProjectConfig[] = [];
jest.mock("@/projects/state", () => ({ useArchivedProjects: () => mockArchived }));
const mockSetProjectArchived = jest.fn(async (_id: string, _archived: boolean) => {});
jest.mock("@/projects/ProjectFileManager", () => ({
  ProjectFileManager: {
    getInstance: () => ({
      setProjectArchived: (id: string, archived: boolean) => mockSetProjectArchived(id, archived),
    }),
  },
}));

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1137";

function project(id: string, name: string, archivedAt: number): ProjectConfig {
  return { id, name, archivedAt } as ProjectConfig;
}

const SPRING = project("spring", "Spring campaign", 3);
const WEBSITE = project("website", "Website redesign", 2);

async function openModal(onClosed = jest.fn()): Promise<ArchivedProjectsModal> {
  const modal = new ArchivedProjectsModal(new App(), onClosed);
  modal.contentEl.empty = () => modal.contentEl.replaceChildren();
  document.body.appendChild(modal.containerEl);
  await act(async () => {
    ReactModal.prototype.onOpen.call(modal);
  });
  return modal;
}

describe("archivedProjectsModal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockArchived = [];
  });

  afterEach(() => document.body.replaceChildren());

  describe("ArchivedProjectsModal", () => {
    describe("constructor()", () => {
      it(`titles the native dialog Archived projects (${ISSUE})`, () => {
        const modal = new ArchivedProjectsModal(new App(), jest.fn());

        expect(modal.titleEl.textContent).toBe("Archived projects");
      });
    });

    describe("onOpen()", () => {
      it(`lists the vault's archived projects and unarchives the one chosen (${ISSUE})`, async () => {
        mockArchived = [SPRING, WEBSITE];
        const modal = await openModal();

        expect(within(modal.contentEl).getAllByRole("listitem")).toHaveLength(2);
        await act(async () => {
          fireEvent.click(within(modal.contentEl).getAllByRole("button", { name: "Unarchive" })[0]);
        });

        expect(mockSetProjectArchived).toHaveBeenCalledWith("spring", false);
        await act(async () => {
          ReactModal.prototype.onClose.call(modal);
        });
      });

      it(`says so in a notice when a project can't be unarchived (${ISSUE})`, async () => {
        mockSetProjectArchived.mockRejectedValueOnce(new Error("disk full"));
        mockArchived = [SPRING];
        const modal = await openModal();

        await act(async () => {
          fireEvent.click(within(modal.contentEl).getByRole("button", { name: "Unarchive" }));
        });

        expect(Notice).toHaveBeenCalledWith('Failed to unarchive project "Spring campaign".');
        await act(async () => {
          ReactModal.prototype.onClose.call(modal);
        });
      });
    });

    describe("onClose()", () => {
      it(`empties the dialog and then tells the caller it closed (${ISSUE})`, async () => {
        let childrenWhenClosed: number | undefined;
        const modal: ArchivedProjectsModal = await openModal(
          jest.fn(() => (childrenWhenClosed = modal.contentEl.childElementCount))
        );

        await act(async () => {
          ArchivedProjectsModal.prototype.onClose.call(modal);
        });

        expect(childrenWhenClosed).toBe(0);
      });
    });
  });
});
