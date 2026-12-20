import { ModelCapability } from "@/constants";
import type { ModelInfo } from "@/modelManagement/types/catalog";

const IMAGE_MODALITY = "image";

const EMPTY_CAPABILITY_LIST: ModelCapability[] = Object.freeze([]) as unknown as ModelCapability[];

export function capabilityListFromModelInfo(info: ModelInfo): ModelCapability[] {
  const reasoning = !!info.reasoning;
  const vision = readsImages(info);
  if (!reasoning && !vision) return EMPTY_CAPABILITY_LIST;
  const list: ModelCapability[] = [];
  if (reasoning) list.push(ModelCapability.REASONING);
  if (vision) list.push(ModelCapability.VISION);
  return list;
}

export function capabilitiesFromConfiguredInfo(info: ModelInfo): ModelCapability[] | undefined {
  return info.modalities ? capabilityListFromModelInfo(info) : undefined;
}

export function readsImages(info: ModelInfo): boolean {
  return !!info.modalities?.input?.includes(IMAGE_MODALITY);
}
