import type {
  BackendState,
  MessageModelAttribution,
  ModelSelection,
} from "@/agentMode/session/types";

// A reply's label outlives the chat's current selection, so the session copies what it selected into the reply when the reply opens.
// https://github.com/logancyang/obsidian-copilot/issues/5049
export function modelAttributionFromState(
  state: BackendState | null | undefined
): MessageModelAttribution | null {
  const model = state?.model;
  if (!model) return null;
  return modelAttributionFromSelection(model.current, model.availableModels);
}

export function modelAttributionFromSelection(
  selection: ModelSelection | null | undefined,
  availableModels: readonly { baseModelId: string; name: string }[] = []
): MessageModelAttribution | null {
  if (!selection) return null;
  const entry = availableModels.find((model) => model.baseModelId === selection.baseModelId);
  return {
    baseModelId: selection.baseModelId,
    displayName: entry?.name ?? selection.baseModelId,
    effort: selection.effort,
  };
}
