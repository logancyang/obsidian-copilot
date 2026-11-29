import type { ModelDisplayInfo } from "@/lib/model-display-utils";

export function getModelKeyFromModel(model: ModelDisplayInfo & { _backendId?: string }): string {
  const base = `${model.name}|${model.provider}`;
  return model._backendId ? `${model._backendId}:${base}` : base;
}
