import type {
  BackendState,
  MessageModelAttribution,
  ModelSelection,
} from "@/agentMode/session/types";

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

export function sameModelAttribution(
  a: MessageModelAttribution | null | undefined,
  b: MessageModelAttribution | null | undefined
): boolean {
  return (
    a?.baseModelId === b?.baseModelId &&
    a?.displayName === b?.displayName &&
    a?.effort === b?.effort
  );
}
