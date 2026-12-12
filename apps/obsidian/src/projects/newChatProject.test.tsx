import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { GLOBAL_SCOPE } from "@/agentMode/session/scope";
import type { ProjectConfig } from "@/aiParams";
import { useNewChatProject } from "@/projects/newChatProject";
import { getSettings, resetSettings, setSettings } from "@/settings/model";
import { act, renderHook } from "@testing-library/react";
import { Notice } from "obsidian";

let mockActiveProjects: ProjectConfig[] = [];
let mockProjectsLoaded = true;
let mockArchivedProjects: ProjectConfig[] = [];
/* eslint-disable @eslint-react/hooks-extra/no-unnecessary-use-prefix */
jest.mock("@/projects/state", () => ({
  useActiveProjects: () => mockActiveProjects,
  useProjectsLoaded: () => mockProjectsLoaded,
  useArchivedProjects: () => mockArchivedProjects,
}));
/* eslint-enable @eslint-react/hooks-extra/no-unnecessary-use-prefix */
jest.mock("@/logger", () => ({ logInfo: jest.fn(), logWarn: jest.fn(), logError: jest.fn() }));

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1137";

function project(id: string, name: string, created: number): ProjectConfig {
  return { id, name, created } as ProjectConfig;
}

const FALL_LAUNCH = project("fall-launch", "Fall launch", 1);
const KYOTO = project("kyoto", "Trip to Kyoto", 2);

interface Chat {
  sessionId: string;
  chatInputId: string;
  isLanding: boolean;
}

function fakeManager(projects: Record<string, string>) {
  let resolveMove: ((session: { internalId: string }) => void) | undefined;
  let rejectMove: ((error: Error) => void) | undefined;
  const replaceSessionInPlace = jest.fn(
    (_id: string, _backendId: undefined, _options: { projectId: string }) =>
      new Promise<{ internalId: string }>((resolve, reject) => {
        resolveMove = resolve;
        rejectMove = reject;
      })
  );
  const manager = {
    getSession: (id: string) => (id in projects ? { projectId: projects[id] } : undefined),
    replaceSessionInPlace,
  } as unknown as AgentSessionManager;
  return {
    manager,
    replaceSessionInPlace,
    finishMove: (internalId: string) => act(async () => resolveMove?.({ internalId })),
    failMove: () => act(async () => rejectMove?.(new Error("could not start"))),
  };
}

function renderNewChatProject(projects: Record<string, string>, chat: Chat) {
  const fake = fakeManager(projects);
  const hook = renderHook((props: Chat) => useNewChatProject(fake.manager, props), {
    initialProps: chat,
  });
  return { ...fake, ...hook };
}

const LANDING: Chat = { sessionId: "s1", chatInputId: "input-1", isLanding: true };

describe("newChatProject", () => {
  beforeEach(() => {
    resetSettings();
    mockActiveProjects = [FALL_LAUNCH, KYOTO];
    mockProjectsLoaded = true;
    mockArchivedProjects = [];
    jest.clearAllMocks();
  });

  describe("useNewChatProject()", () => {
    it(`starts a new chat in the project of the last chat started, which settings keep across reloads (${ISSUE})`, () => {
      setSettings((cur) => ({ agentMode: { ...cur.agentMode, lastProject: "kyoto" } }));

      const { result, replaceSessionInPlace } = renderNewChatProject({ s1: GLOBAL_SCOPE }, LANDING);

      expect(replaceSessionInPlace).toHaveBeenCalledWith("s1", undefined, { projectId: "kyoto" });
      expect(result.current.projectId).toBe("kyoto");
    });

    it(`offers the active projects in the order they were created, whichever was used last (${ISSUE})`, () => {
      mockActiveProjects = [KYOTO, FALL_LAUNCH];

      const { result } = renderNewChatProject({ s1: GLOBAL_SCOPE }, LANDING);

      expect(result.current.projects).toEqual([FALL_LAUNCH, KYOTO]);
    });

    it(`says whether the projects folder has been read yet, so a saved filter is not judged against an empty list at startup (https://github.com/Brevilabs/obsidian-copilot-private/issues/1138)`, () => {
      mockProjectsLoaded = false;
      const { result, rerender } = renderNewChatProject({ s1: GLOBAL_SCOPE }, LANDING);
      expect(result.current.projectsLoaded).toBe(false);

      mockProjectsLoaded = true;
      rerender(LANDING);

      expect(result.current.projectsLoaded).toBe(true);
    });

    it(`offers the archived projects, which the picker's View archived opens (${ISSUE})`, () => {
      const spring = project("spring", "Spring campaign", 3);
      mockArchivedProjects = [spring];

      const { result } = renderNewChatProject({ s1: GLOBAL_SCOPE }, LANDING);

      expect(result.current.archivedProjects).toEqual([spring]);
    });

    it(`starts a new chat with no project when no chat was started in one (${ISSUE})`, () => {
      const { result, replaceSessionInPlace } = renderNewChatProject(
        { s1: "fall-launch" },
        LANDING
      );

      expect(replaceSessionInPlace).toHaveBeenCalledWith("s1", undefined, {
        projectId: GLOBAL_SCOPE,
      });
      expect(result.current.projectId).toBe(GLOBAL_SCOPE);
    });

    it(`moves the new chat to the project the user picks, then to No project, keeping the pick for that new chat (${ISSUE})`, async () => {
      const { result, rerender, replaceSessionInPlace, finishMove } = renderNewChatProject(
        { s1: GLOBAL_SCOPE, s2: "fall-launch", s3: GLOBAL_SCOPE },
        LANDING
      );
      expect(replaceSessionInPlace).not.toHaveBeenCalled();

      act(() => result.current.pick("fall-launch"));
      expect(replaceSessionInPlace).toHaveBeenLastCalledWith("s1", undefined, {
        projectId: "fall-launch",
      });
      expect(result.current.projectId).toBe("fall-launch");
      await finishMove("s2");
      expect(replaceSessionInPlace).toHaveBeenCalledTimes(1);
      rerender({ ...LANDING, sessionId: "s2" });
      expect(replaceSessionInPlace).toHaveBeenCalledTimes(1);

      act(() => result.current.pick(null));
      expect(replaceSessionInPlace).toHaveBeenLastCalledWith("s2", undefined, {
        projectId: GLOBAL_SCOPE,
      });
      await finishMove("s3");
      rerender({ ...LANDING, sessionId: "s3" });

      expect(result.current.projectId).toBe(GLOBAL_SCOPE);
      expect(replaceSessionInPlace).toHaveBeenCalledTimes(2);
    });

    it(`still moves the new chat to a picked project after something else, such as a teammate change, replaced the chat a move made (${ISSUE})`, async () => {
      setSettings((cur) => ({ agentMode: { ...cur.agentMode, lastProject: "fall-launch" } }));
      const { result, rerender, replaceSessionInPlace, finishMove } = renderNewChatProject(
        { s1: GLOBAL_SCOPE, s2: "fall-launch", s3: "fall-launch" },
        LANDING
      );
      await finishMove("s2");
      rerender({ ...LANDING, sessionId: "s3" });

      act(() => result.current.pick("kyoto"));

      expect(replaceSessionInPlace).toHaveBeenLastCalledWith("s3", undefined, {
        projectId: "kyoto",
      });
      expect(result.current.projectId).toBe("kyoto");
    });

    it(`moves a new chat whose project is archived or deleted back to No project (${ISSUE})`, () => {
      setSettings((cur) => ({ agentMode: { ...cur.agentMode, lastProject: "fall-launch" } }));
      const { result, rerender, replaceSessionInPlace } = renderNewChatProject(
        { s1: "fall-launch" },
        LANDING
      );
      expect(result.current.projectId).toBe("fall-launch");
      expect(replaceSessionInPlace).not.toHaveBeenCalled();

      mockActiveProjects = [KYOTO];
      rerender(LANDING);

      expect(replaceSessionInPlace).toHaveBeenCalledWith("s1", undefined, {
        projectId: GLOBAL_SCOPE,
      });
    });

    it(`leaves a chat that has messages in its own project (${ISSUE})`, () => {
      setSettings((cur) => ({ agentMode: { ...cur.agentMode, lastProject: "kyoto" } }));

      const { result, replaceSessionInPlace } = renderNewChatProject(
        { s1: "fall-launch" },
        { ...LANDING, isLanding: false }
      );

      expect(replaceSessionInPlace).not.toHaveBeenCalled();
      expect(result.current.projectId).toBe("fall-launch");
    });

    it(`remembers the project a chat started in when its first message is sent, and forgets it for a chat started with no project (${ISSUE})`, () => {
      const { rerender } = renderNewChatProject(
        { s1: "fall-launch", s2: GLOBAL_SCOPE },
        { ...LANDING, sessionId: "s1" }
      );
      act(() => rerender({ ...LANDING, sessionId: "s1" }));
      expect(getSettings().agentMode.lastProject).toBeUndefined();

      rerender({ ...LANDING, sessionId: "s1", isLanding: false });
      expect(getSettings().agentMode.lastProject).toBe("fall-launch");

      rerender({ ...LANDING, sessionId: "s2", chatInputId: "input-2" });
      rerender({ ...LANDING, sessionId: "s2", chatInputId: "input-2", isLanding: false });
      expect(getSettings().agentMode.lastProject).toBeUndefined();
    });

    it(`reports a move that fails and does not retry it for that new chat (${ISSUE})`, async () => {
      setSettings((cur) => ({ agentMode: { ...cur.agentMode, lastProject: "kyoto" } }));
      const { result, rerender, replaceSessionInPlace, failMove } = renderNewChatProject(
        { s1: GLOBAL_SCOPE },
        LANDING
      );

      await failMove();
      rerender(LANDING);

      expect(Notice).toHaveBeenCalled();
      expect(replaceSessionInPlace).toHaveBeenCalledTimes(1);
      expect(result.current.projectId).toBe(GLOBAL_SCOPE);
    });
  });
});
