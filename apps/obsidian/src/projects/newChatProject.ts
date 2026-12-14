import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { GLOBAL_SCOPE } from "@/agentMode/session/scope";
import { err2String } from "@/errorFormat";
import { logError } from "@/logger";
import type { ProjectConfig } from "@/aiParams";
import { useActiveProjects, useArchivedProjects, useProjectsLoaded } from "@/projects/state";
import { getSettings, setSettings, useSettingsValue } from "@/settings/model";
import { Notice } from "obsidian";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export interface NewChatProject {
  projectId: string;
  pick: (projectId: string | null) => void;
  projects: readonly ProjectConfig[];
  projectsLoaded: boolean;
  archivedProjects: readonly ProjectConfig[];
}

interface NewChatProjectChat {
  sessionId: string;
  chatInputId: string;
  isLanding: boolean;
}

interface ProjectPick {
  chatInputId: string;
  projectId: string;
}

interface ProjectMove extends ProjectPick {
  from: string;
  settled?: boolean;
}

export function rememberLastProject(projectId: string): void {
  const lastProject = projectId === GLOBAL_SCOPE ? undefined : projectId;
  if (getSettings().agentMode.lastProject === lastProject) return;
  setSettings((cur) => ({ agentMode: { ...cur.agentMode, lastProject } }));
}

export function useNewChatProject(
  manager: Pick<AgentSessionManager, "getSession" | "replaceSessionInPlace">,
  { sessionId, chatInputId, isLanding }: NewChatProjectChat
): NewChatProject {
  const activeProjects = useActiveProjects();
  const archivedProjects = useArchivedProjects();
  const projects = useMemo(
    () => [...activeProjects].sort((a, b) => a.created - b.created),
    [activeProjects]
  );
  const lastProject = useSettingsValue().agentMode.lastProject ?? GLOBAL_SCOPE;
  const [picked, setPicked] = useState<ProjectPick | null>(null);
  const [moving, setMoving] = useState<ProjectMove | null>(null);
  const failed = useRef(new Set<string>());
  const chatProject = manager.getSession(sessionId)?.projectId ?? GLOBAL_SCOPE;
  // A new chat starts in the project of the last chat started until the user picks one, and leaves a project that is archived or deleted.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1137
  const wanted = picked?.chatInputId === chatInputId ? picked.projectId : lastProject;
  const target =
    wanted === GLOBAL_SCOPE || activeProjects.some((project) => project.id === wanted)
      ? wanted
      : GLOBAL_SCOPE;
  // A finished move counts until the home leaves the chat it moved, which can render after the move settles.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1137
  const busy =
    moving?.chatInputId === chatInputId && (!moving.settled || moving.from === sessionId);
  const moveKey = `${chatInputId}\n${target}`;

  useEffect(() => {
    if (!isLanding || busy || target === chatProject || failed.current.has(moveKey)) return;
    const move: ProjectMove = { chatInputId, projectId: target, from: sessionId };
    setMoving(move);
    manager.replaceSessionInPlace(sessionId, undefined, { projectId: target }).then(
      () => setMoving((current) => (current === move ? { ...move, settled: true } : current)),
      (error: unknown) => {
        logError("[Projects] moving the new chat to its project failed", error);
        new Notice(`Couldn't start the chat in this project. ${err2String(error)}`);
        failed.current.add(moveKey);
        setMoving((current) => (current === move ? null : current));
      }
    );
  }, [manager, sessionId, chatInputId, isLanding, busy, target, chatProject, moveKey]);

  const previousChat = useRef<{ sessionId: string; isLanding: boolean } | null>(null);
  useEffect(() => {
    const previous = previousChat.current;
    previousChat.current = { sessionId, isLanding };
    if (!isLanding && previous?.sessionId === sessionId && previous.isLanding) {
      rememberLastProject(chatProject);
    }
  }, [sessionId, isLanding, chatProject]);

  const pick = useCallback(
    (picked: string | null) => {
      const projectId = picked ?? GLOBAL_SCOPE;
      failed.current.delete(`${chatInputId}\n${projectId}`);
      setPicked({ chatInputId, projectId });
    },
    [chatInputId]
  );
  const projectsLoaded = useProjectsLoaded();
  return {
    projectId: busy && moving ? moving.projectId : chatProject,
    pick,
    projects,
    projectsLoaded,
    archivedProjects,
  };
}
