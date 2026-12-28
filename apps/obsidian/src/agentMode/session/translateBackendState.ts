import type {
  BackendConfigOption,
  BackendDescriptor,
  BackendModelCatalog,
  BackendModelInfo,
  RawModelState,
  RawModeState,
  BackendState,
  CopilotMode,
  EffortOption,
  ModeApplySpec,
  ModeMapping,
  ModeOption,
  ModelApplySpec,
  ModelEntry,
  ModelSelection,
  ModelState,
} from "@/agentMode/session/types";
import { sortEffortOptions } from "@/lib/model-effort";

const CANONICAL_ORDER: CopilotMode[] = ["default", "plan", "auto"];
const CANONICAL_LABELS: Record<CopilotMode, string> = {
  default: "Default",
  plan: "Plan",
  auto: "Auto",
};

export interface BackendStateInputs {
  models: RawModelState | null;
  modes: RawModeState | null;
  configOptions: BackendConfigOption[] | null;
}

export function translateBackendState(
  inputs: BackendStateInputs,
  descriptor: BackendDescriptor
): BackendState {
  return {
    model: translateModel(inputs, descriptor),
    mode: translateMode(inputs, descriptor),
  };
}

export function findModelEntry(
  state: ModelState | null | undefined,
  baseModelId: string
): ModelEntry | undefined {
  return state?.availableModels.find((e) => e.baseModelId === baseModelId);
}

function translateModel(
  inputs: BackendStateInputs,
  descriptor: BackendDescriptor
): ModelState | null {
  const configModel = modelStateFromConfigOption(inputs.configOptions);
  const fromConfig = inputs.models ? null : configModel;
  const modelState = inputs.models ?? fromConfig?.state ?? null;
  if (!modelState) return null;
  // Dedicated catalogs describe effort variants; the model option describes
  // the whole model. https://github.com/Brevilabs/obsidian-copilot-private/issues/219
  const baseDescriptions = new Map<string, string>();
  if (inputs.models && configModel) {
    for (const model of configModel.state.availableModels) {
      if (model.description) baseDescriptions.set(model.modelId, model.description);
    }
  }
  const effortFromConfig = fromConfig ? effortConfigOption(inputs.configOptions) : null;
  const apply: ModelApplySpec = fromConfig
    ? {
        kind: "setConfigOption",
        configId: fromConfig.configId,
        ...(effortFromConfig ? { effortConfigId: effortFromConfig.id } : {}),
      }
    : { kind: "setModel" };

  type Group = {
    baseModelId: string;
    resolvedModelId?: string;
    provider: string | null;
    name: string;
    description?: string;
    variants: { effort: string | null; wireId: string }[];
  };
  const groups: Group[] = [];
  const groupByBase = new Map<string, Group>();

  for (const m of modelState.availableModels) {
    const decoded = descriptor.wire.decode(m.modelId);
    const baseId = decoded.selection.baseModelId;
    const existing = groupByBase.get(baseId);
    const group: Group =
      existing ??
      (() => {
        const fresh: Group = {
          baseModelId: baseId,
          resolvedModelId: m.resolvedModelId,
          provider: decoded.provider,
          name: m.name,
          description: m.description ?? undefined,
          variants: [],
        };
        groupByBase.set(baseId, fresh);
        groups.push(fresh);
        return fresh;
      })();
    if (!group.variants.some((v) => v.effort === decoded.selection.effort)) {
      group.variants.push({ effort: decoded.selection.effort, wireId: m.modelId });
    }
  }

  const availableModels: ModelEntry[] = groups.map((g) => ({
    baseModelId: g.baseModelId,
    resolvedModelId: g.resolvedModelId,
    name: normalizeName(
      g.variants.length >= 2 ? stripEffortSuffix(g.name, g.variants) : g.name,
      descriptor
    ),
    description: descriptor.showModelDescriptions
      ? (baseDescriptions.get(g.baseModelId) ?? g.description)
      : undefined,
    provider: g.provider,
    effortOptions: deriveEffortOptions(g, descriptor),
  }));

  const decodedCurrent = descriptor.wire.decode(modelState.currentModelId);
  const currentBaseId = decodedCurrent.selection.baseModelId;
  let currentEntry = availableModels.find((e) => e.baseModelId === currentBaseId);
  if (!currentEntry) {
    const synthEffortOptions = descriptor.wire.effortConfigFor
      ? optionsFromConfigOption(descriptor.wire.effortConfigFor(currentBaseId))
      : [];
    currentEntry = {
      baseModelId: currentBaseId,
      name: normalizeName(currentBaseId, descriptor),
      // A stale catalog must not hide the active model's available description.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/219
      description: descriptor.showModelDescriptions
        ? baseDescriptions.get(currentBaseId)
        : undefined,
      provider: decodedCurrent.provider,
      effortOptions: synthEffortOptions,
    };
    availableModels.push(currentEntry);
  }
  if (effortFromConfig) {
    currentEntry.effortOptions = optionsFromConfigOption(effortFromConfig);
  }

  const current: ModelSelection = {
    baseModelId: currentEntry.baseModelId,
    effort: resolveCurrentEffort(
      decodedCurrent.selection.effort,
      currentEntry,
      descriptor,
      inputs.configOptions,
      effortFromConfig
    ),
  };

  return { current, availableModels, apply };
}

function modelStateFromConfigOption(
  configOptions: BackendConfigOption[] | null
): { state: RawModelState; configId: string } | null {
  if (!configOptions) return null;
  const opt = configOptions.find((o) => o.category === "model" && o.type === "select");
  if (!opt || opt.type !== "select") return null;
  const availableModels: BackendModelInfo[] = [];
  for (const entry of opt.options) {
    if ("options" in entry) {
      for (const inner of entry.options) {
        availableModels.push({
          modelId: inner.value,
          name: inner.name,
          description: inner.description,
        });
      }
    } else {
      availableModels.push({
        modelId: entry.value,
        name: entry.name,
        description: entry.description,
      });
    }
  }
  if (availableModels.length === 0) return null;
  return {
    state: { currentModelId: String(opt.currentValue), availableModels },
    configId: opt.id,
  };
}

function effortConfigOption(
  configOptions: BackendConfigOption[] | null
): BackendConfigOption | null {
  return configOptions?.find((o) => o.category === "thought_level" && o.type === "select") ?? null;
}

function deriveEffortOptions(
  group: { variants: { effort: string | null; wireId: string }[]; baseModelId: string },
  descriptor: BackendDescriptor
): EffortOption[] {
  // Even a single encoded effort must survive normalization or reapplying the
  // current selection sends an invalid bare ID.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/219
  if (group.variants.some((variant) => variant.effort !== null)) {
    const options: EffortOption[] = [];
    for (const v of group.variants) {
      if (v.effort === null) continue;
      options.push({ value: v.effort, label: v.effort.toLowerCase() });
    }
    return sortEffortOptions(options);
  }
  if (descriptor.wire.effortConfigFor) {
    const opt = descriptor.wire.effortConfigFor(group.baseModelId);
    return optionsFromConfigOption(opt);
  }
  return [];
}

function optionsFromConfigOption(opt: BackendConfigOption | null): EffortOption[] {
  if (!opt || opt.type !== "select") return [];
  const flat: { value: string; name: string }[] = [];
  for (const entry of opt.options) {
    if ("options" in entry) {
      for (const inner of entry.options) flat.push({ value: inner.value, name: inner.name });
    } else {
      flat.push({ value: entry.value, name: entry.name });
    }
  }
  // OpenCode appends `default` to every effort menu to mean "send no level".
  // It is not a level the user can compare against the others, so a model with
  // real levels offers only those.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/557
  return sortEffortOptions(
    flat.map((o) => ({
      value: o.value === "default" ? null : o.value,
      label: (o.name || o.value).toLowerCase(),
    }))
  );
}

function resolveCurrentEffort(
  decodedEffort: string | null,
  currentEntry: ModelEntry,
  descriptor: BackendDescriptor,
  configOptions: BackendConfigOption[] | null,
  effortFromConfig: BackendConfigOption | null = null
): string | null {
  let candidate: string | null = decodedEffort;
  if (candidate === null && effortFromConfig?.type === "select") {
    candidate = String(effortFromConfig.currentValue);
  }
  if (candidate === null && descriptor.wire.effortConfigFor) {
    const spec = descriptor.wire.effortConfigFor(currentEntry.baseModelId);
    if (spec && spec.type === "select") {
      const live = configOptions?.find((c) => c.id === spec.id);
      const liveValue = live && live.type === "select" ? String(live.currentValue) : null;
      candidate = liveValue ?? (spec.currentValue != null ? String(spec.currentValue) : null);
    }
  }
  if (candidate === null) return null;
  if (currentEntry.effortOptions.some((o) => o.value === candidate)) return candidate;
  return null;
}

function translateMode(
  inputs: BackendStateInputs,
  descriptor: BackendDescriptor
): BackendState["mode"] {
  if (descriptor.getModeState) {
    return descriptor.getModeState(inputs.modes, inputs.configOptions);
  }
  const mapping = descriptor.getModeMapping?.(inputs.modes, inputs.configOptions);
  if (!mapping) return null;
  if (mapping.kind === "setMode") return translateSetModeMapping(mapping, inputs.modes);
  return translateConfigOptionModeMapping(mapping, inputs.configOptions);
}

function translateSetModeMapping(
  mapping: ModeMapping,
  modeState: RawModeState | null
): BackendState["mode"] {
  if (!modeState) return null;
  const advertised = new Set(modeState.availableModes.map((m) => m.id));
  const options: ModeOption[] = [];
  const apply: Partial<Record<CopilotMode, ModeApplySpec>> = {};
  for (const value of CANONICAL_ORDER) {
    const native = mapping.canonical[value];
    if (!native || !advertised.has(native)) continue;
    options.push({ value, label: CANONICAL_LABELS[value] });
    apply[value] = { kind: "setMode", nativeId: native };
  }
  if (options.length === 0) return null;
  const current = reverseProjectMode(mapping, modeState.currentModeId, options);
  return { current, options, apply };
}

function translateConfigOptionModeMapping(
  mapping: ModeMapping,
  configOptions: BackendConfigOption[] | null
): BackendState["mode"] {
  if (!mapping.configId || !configOptions) return null;
  const opt = configOptions.find((o) => o.id === mapping.configId);
  if (!opt || opt.type !== "select") return null;

  const flatValues = new Set<string>();
  for (const entry of opt.options) {
    if ("options" in entry) {
      for (const inner of entry.options) flatValues.add(inner.value);
    } else {
      flatValues.add(entry.value);
    }
  }

  const options: ModeOption[] = [];
  const apply: Partial<Record<CopilotMode, ModeApplySpec>> = {};
  for (const value of CANONICAL_ORDER) {
    const native = mapping.canonical[value];
    if (!native || !flatValues.has(native)) continue;
    options.push({ value, label: CANONICAL_LABELS[value] });
    apply[value] = { kind: "setConfigOption", configId: opt.id, value: native };
  }
  if (options.length === 0) return null;

  const current = reverseProjectMode(mapping, String(opt.currentValue), options);
  return { current, options, apply };
}

function reverseProjectMode(
  mapping: ModeMapping,
  nativeId: string,
  visibleOptions: ModeOption[]
): CopilotMode | null {
  const visible = new Set(visibleOptions.map((o) => o.value));
  for (const opt of CANONICAL_ORDER) {
    if (!visible.has(opt)) continue;
    if (mapping.canonical[opt] === nativeId) return opt;
  }
  const fallback = mapping.unlistedModeShowsAs;
  return fallback && visible.has(fallback) ? fallback : null;
}

function normalizeName(name: string, descriptor: BackendDescriptor): string {
  return descriptor.normalizeModelName?.(name) ?? name;
}

function stripEffortSuffix(name: string, variants: { effort: string | null }[]): string {
  const m = name.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (!m) return name;
  const efforts = new Set(variants.flatMap((v) => (v.effort ? [v.effort.toLowerCase()] : [])));
  if (!efforts.has(m[2].toLowerCase())) return name;
  return m[1].trim();
}

export function modelStateSignature(state: BackendState | null): string {
  const m = state?.model;
  if (!m) return "";
  const apply =
    m.apply.kind === "setConfigOption"
      ? `setConfigOption:${m.apply.configId}:${m.apply.effortConfigId ?? ""}`
      : m.apply.kind;
  return [
    m.current.baseModelId,
    m.current.effort ?? "",
    apply,
    m.availableModels
      .map(
        (e) =>
          `${e.baseModelId}:${e.provider ?? ""}:${e.effortOptions
            .map((o) => o.value ?? "_")
            .join("|")}`
      )
      .join(","),
  ].join("/");
}

export function modelCatalogSignature(catalog: BackendModelCatalog | null): string {
  if (!catalog) return "";
  return JSON.stringify(catalog.availableModels);
}

export function modeStateSignature(state: BackendState | null): string {
  const md = state?.mode;
  if (!md) return "";
  const apply = md.options.map((o) => `${o.value}:${md.apply[o.value]?.kind ?? ""}`).join(",");
  return `${md.current ?? ""}|${apply}`;
}
