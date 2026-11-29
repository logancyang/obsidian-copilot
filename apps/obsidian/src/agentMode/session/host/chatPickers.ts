import type { AgentSession } from "@/agentMode/session/AgentSession";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { MethodUnsupportedError } from "@/agentMode/session/errors";
import type { HostSliceSource } from "@/agentMode/session/host/SessionHost";
import type {
  EffortOption,
  LiveChatCommand,
  LiveChatCommandResult,
  ModelSelection,
  ModelState,
} from "@/agentMode/session/types";
import { logError } from "@/logger";
import type {
  CommandRefusal,
  CommandRefusalCode,
  CommandResult,
  HostCommand,
} from "@copilot/protocol/commands";
import {
  EMPTY_PICKER_CATALOG,
  type PickerAgent,
  type PickerCatalog,
} from "@copilot/protocol/pickerCatalog";

export type PickerChat = Pick<
  AgentSession,
  "internalId" | "backendId" | "getState" | "canSwitchModel" | "canSwitchEffort" | "canSwitchMode"
>;

export type PickerManager = Pick<
  AgentSessionManager,
  | "applySelection"
  | "applyMode"
  | "isTiedToAgent"
  | "replaceSessionInPlace"
  | "setDefaultBackend"
  | "persistDefaultSelection"
>;

export interface ChatPickers {
  readonly catalog: Pick<HostSliceSource<PickerCatalog>, "read">;
  readonly manager: PickerManager;
}

export const NO_CHAT_PICKERS: ChatPickers = Object.freeze({
  catalog: { read: () => EMPTY_PICKER_CATALOG },
  manager: {
    applySelection: async () => {},
    applyMode: async () => {},
    isTiedToAgent: () => false,
    replaceSessionInPlace: async () => {
      throw new Error("This host has no chats.");
    },
    setDefaultBackend: () => {},
    persistDefaultSelection: async () => {},
  },
});

type SelectModel = Extract<LiveChatCommand, { name: "selectModel" }>;

type SelectMode = Extract<LiveChatCommand, { name: "selectMode" }>;

type SwitchAgent = Extract<LiveChatCommand, { name: "switchAgent" }>;

export type PickerHostCommand = Extract<
  HostCommand,
  { name: "setDefaultAgent" | "setDefaultModel" }
>;

const OK: CommandResult<never> = Object.freeze({ ok: true });

function refuse(code: CommandRefusalCode, message: string): CommandRefusal {
  return { ok: false, code, message };
}

// A phone can send a pick from a catalog the desktop has moved past, so the host takes only what its own picker would offer now and changes nothing otherwise. https://github.com/Brevilabs/obsidian-copilot-private/issues/612
export async function selectModel(
  chat: PickerChat,
  { baseModelId, effort }: SelectModel,
  { catalog, manager }: ChatPickers
): Promise<LiveChatCommandResult> {
  if (
    !(baseModelId === undefined || typeof baseModelId === "string") ||
    !(effort === undefined || effort === null || typeof effort === "string")
  ) {
    return refuse("invalid", "That is not a model selection.");
  }
  const switching = baseModelId === undefined ? chat.canSwitchEffort() : chat.canSwitchModel();
  if (switching === false) return refuse("unsupported", "This agent cannot make that switch.");
  const model = chat.getState()?.model ?? null;
  const agent = catalog.read().agents.find(({ id }) => id === chat.backendId);
  const target = baseModelId ?? model?.current.baseModelId;
  if (
    baseModelId !== undefined &&
    baseModelId !== model?.current.baseModelId &&
    !offersModel(agent, baseModelId)
  ) {
    return refuse("invalid", "This agent does not offer that model.");
  }
  if (typeof effort === "string" && target && !offersEffort(agent, model, target, effort)) {
    return refuse("invalid", "That model does not offer this effort.");
  }
  return applied(() => manager.applySelection(chat.internalId, { baseModelId, effort }));
}

export async function selectMode(
  chat: PickerChat,
  { mode }: SelectMode,
  { manager }: ChatPickers
): Promise<LiveChatCommandResult> {
  if (chat.canSwitchMode() === false) {
    return refuse("unsupported", "This agent cannot switch mode.");
  }
  const modes = chat.getState()?.mode;
  const spec = modes?.options.some(({ value }) => value === mode) ? modes.apply[mode] : undefined;
  if (!spec) return refuse("invalid", "This agent does not offer that mode.");
  return applied(() => manager.applyMode(chat.internalId, mode, spec));
}

export async function switchAgent(
  chat: PickerChat,
  { backendId, baseModelId, effort }: SwitchAgent,
  { catalog, manager }: ChatPickers
): Promise<LiveChatCommandResult> {
  const agent = catalog.read().agents.find(({ id }) => id === backendId);
  if (
    !agent ||
    agent.id === chat.backendId ||
    !(agent.installKind === "ready" || agent.installKind === "checking") ||
    typeof baseModelId !== "string" ||
    !offersModel(agent, baseModelId) ||
    !(
      effort === null ||
      (typeof effort === "string" && offersEffort(agent, null, baseModelId, effort))
    )
  ) {
    return refuse("invalid", "The picker does not offer that agent's model.");
  }
  if (manager.isTiedToAgent(chat.internalId)) {
    return refuse("unsupported", "This chat stays on the agent that has its messages.");
  }
  await manager.replaceSessionInPlace(chat.internalId, backendId, {
    seedSelection: { baseModelId, effort },
  });
  manager.setDefaultBackend(backendId);
  return OK;
}

export async function runPickerCommand(
  command: PickerHostCommand,
  { catalog, manager }: ChatPickers
): Promise<CommandResult<never>> {
  const agent = catalog.read().agents.find(({ id }) => id === command.backendId);
  if (!agent) return refuse("invalid", "The host has no such agent.");
  if (command.name === "setDefaultAgent") {
    manager.setDefaultBackend(agent.id);
    return OK;
  }
  const { selection } = command;
  if (selection !== null && !offersDefault(agent, selection)) {
    return refuse("invalid", "That agent does not offer this default.");
  }
  try {
    await manager.persistDefaultSelection(
      agent.id,
      selection && {
        baseModelId: selection.baseModelId,
        effort: selection.effort,
      }
    );
    return OK;
  } catch (error) {
    // An exception's text can name local paths, and a result can cross to another device, so the error stays in the host's log. https://github.com/Brevilabs/obsidian-copilot-private/issues/612
    logError(`[AgentMode] save default model for ${agent.id} failed`, error);
    return refuse("failed", "The host could not save the default.");
  }
}

function offersDefault(agent: PickerAgent, selection: ModelSelection): boolean {
  const { baseModelId, effort } = selection ?? {};
  return (
    typeof baseModelId === "string" &&
    (agent.defaultSelection?.baseModelId === baseModelId ||
      !!agent.enabledModels?.some((model) => model.baseModelId === baseModelId)) &&
    (effort === null ||
      (typeof effort === "string" && offersEffort(agent, null, baseModelId, effort)))
  );
}

async function applied(apply: () => Promise<void>): Promise<LiveChatCommandResult> {
  try {
    await apply();
    return OK;
  } catch (error) {
    if (error instanceof MethodUnsupportedError) {
      return refuse("unsupported", "This agent cannot make that switch.");
    }
    throw error;
  }
}

function offersModel(agent: PickerAgent | undefined, baseModelId: string): boolean {
  const reported = agent?.modelCatalog?.availableModels;
  return (
    !!agent?.enabledModels?.some(
      (model) => model.baseModelId === baseModelId && model.credentialState === "ok"
    ) &&
    !agent.blockedModels?.baseModelIds.includes(baseModelId) &&
    (!reported || reported.some((model) => model.baseModelId === baseModelId))
  );
}

function offersEffort(
  agent: PickerAgent | undefined,
  model: ModelState | null,
  baseModelId: string,
  effort: string
): boolean {
  const levels: EffortOption[] = [
    ...(model?.availableModels.find((entry) => entry.baseModelId === baseModelId)?.effortOptions ??
      []),
    ...(agent?.modelCatalog?.availableModels?.find((entry) => entry.baseModelId === baseModelId)
      ?.effortOptions ?? []),
    ...(agent?.effortCatalog?.[baseModelId] ?? []),
  ];
  // A model whose levels are not known yet takes the saved level, and the agent settles it. https://github.com/Brevilabs/obsidian-copilot-private/issues/612
  return levels.length === 0 || levels.some(({ value }) => value === effort);
}
