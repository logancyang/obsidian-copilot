import { looksLikeEmbeddingModel } from "@/modelManagement/catalog/catalogTransform";
import type { ModelManagementApi } from "@/modelManagement/createModelManagement";
import { listProviderModels } from "@/modelManagement/providers/adapters/listProviderModels";
import type { ModelInfo, ProviderType } from "@/modelManagement/types/catalog";
import type { ConfiguredModel } from "@/modelManagement/types/persisted";
import { parseContextWindow } from "@/modelManagement/ui/utils/formatModelMetadata";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const NO_CONTEXT_WINDOWS: Readonly<Record<string, number>> = Object.freeze({});

export interface UseModelCandidatePoolArgs {
  mode: "new" | "edit";
  providerId: string | undefined;
  providerType: ProviderType | undefined;
  templateId: string | undefined;
  effectiveBaseUrl: string;
  existingModels: readonly ConfiguredModel[];
  catalogMetadata: Record<string, ModelInfo>;
  apiKey: string;
  extras: Record<string, unknown>;
  requiresApiKey: boolean;
  providerHydrated: boolean;
  api: ModelManagementApi;
}

export interface ModelCandidatePool {
  availableModels: readonly ModelInfo[];
  customIds: ReadonlySet<string>;
  selectedWireIds: ReadonlySet<string>;
  removedExistingIds: ReadonlySet<string>;
  fetching: boolean;
  fetchError: string | null;
  contextWindowText: Readonly<Record<string, string>>;
  setContextWindowText: (id: string, text: string) => void;
  resolveModelInfo: (id: string) => ModelInfo;
  buildSelectedModelInfos: () => ModelInfo[];
  toggle: (wireId: string, next: boolean) => void;
  addId: (id: string) => void;
  removeId: (id: string) => void;
  fetchModels: () => Promise<void>;
}

export function useModelCandidatePool({
  mode,
  providerId,
  providerType,
  templateId,
  effectiveBaseUrl,
  existingModels,
  catalogMetadata,
  apiKey,
  extras,
  requiresApiKey,
  providerHydrated,
  api,
}: UseModelCandidatePoolArgs): ModelCandidatePool {
  const [selectedWireIds, setSelectedWireIds] = useState<Set<string>>(() =>
    mode === "edit" ? new Set(existingModels.map((m) => m.info.id)) : new Set()
  );
  const [fetchedIds, setFetchedIds] = useState<string[]>([]);
  const [discoveredContext, setDiscoveredContext] = useState<{
    baseUrl: string;
    windows: Readonly<Record<string, number>>;
  } | null>(null);
  const [contextWindowText, setContextWindowTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      existingModels.flatMap(({ info }) =>
        info.userContextWindow ? [[info.id, String(info.userContextWindow)]] : []
      )
    )
  );
  const [manualIds, setManualIds] = useState<string[]>([]);
  const [removedExistingIds, setRemovedExistingIds] = useState<Set<string>>(() => new Set());
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const existingByWireId = useMemo(
    () => new Map(existingModels.map((m) => [m.info.id, m.info])),
    [existingModels]
  );

  // Context windows reported by one endpoint must not be saved for another.
  // https://github.com/logancyang/obsidian-copilot/issues/3840
  const fetchedContextWindows =
    discoveredContext?.baseUrl === effectiveBaseUrl
      ? discoveredContext.windows
      : NO_CONTEXT_WINDOWS;

  const resolveModelInfo = useCallback(
    (id: string): ModelInfo => {
      const known =
        catalogMetadata[id] ??
        existingByWireId.get(id) ??
        ({
          id,
          displayName: id,
          ...(looksLikeEmbeddingModel(id) ? { isEmbedding: true } : {}),
        } satisfies ModelInfo);
      const info: ModelInfo = {
        ...known,
        userContextWindow: parseContextWindow(contextWindowText[id] ?? "") ?? undefined,
      };
      // A model without a known context window takes the one its endpoint reports, so OpenCode
      // does not fall back to its 200k default. https://github.com/logancyang/obsidian-copilot/issues/3840
      // Outside the catalog the endpoint is the only source, so a changed limit replaces the saved one.
      // https://github.com/logancyang/obsidian-copilot/issues/4710
      const context = fetchedContextWindows[id];
      const keepsCatalogWindow = !!catalogMetadata[id] && !!info.limits?.context;
      return context && !keepsCatalogWindow
        ? { ...info, limits: { ...info.limits, context } }
        : info;
    },
    [catalogMetadata, existingByWireId, fetchedContextWindows, contextWindowText]
  );

  const availableModels = useMemo<readonly ModelInfo[]>(() => {
    const seen = new Set<string>();
    const out: ModelInfo[] = [];
    const push = (id: string): void => {
      if (seen.has(id)) return;
      seen.add(id);
      out.push(resolveModelInfo(id));
    };
    for (const m of existingModels) {
      if (removedExistingIds.has(m.info.id)) continue;
      push(m.info.id);
    }
    for (const id of fetchedIds) push(id);
    for (const id of manualIds) push(id);
    return out;
  }, [existingModels, fetchedIds, manualIds, resolveModelInfo, removedExistingIds]);

  const customIds = useMemo<ReadonlySet<string>>(() => {
    const set = new Set<string>(manualIds);
    const fetched = new Set(fetchedIds);
    for (const m of existingModels) {
      if (removedExistingIds.has(m.info.id)) continue;
      if (!catalogMetadata[m.info.id] && !fetched.has(m.info.id)) {
        set.add(m.info.id);
      }
    }
    return set;
  }, [manualIds, fetchedIds, existingModels, catalogMetadata, removedExistingIds]);

  const knownIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const next = new Set<string>();
    for (const id of existingByWireId.keys()) next.add(id);
    for (const id of fetchedIds) next.add(id);
    for (const id of manualIds) next.add(id);
    knownIdsRef.current = next;
  }, [existingByWireId, fetchedIds, manualIds]);

  const fetchModels = useCallback(async (): Promise<void> => {
    if (!providerType || !effectiveBaseUrl) return;
    setFetching(true);
    setFetchError(null);
    try {
      let key: string | null = apiKey || null;
      if (!key && mode === "edit" && providerId) {
        key = await api.providerRegistry.getApiKey(providerId);
      }
      const result = await listProviderModels(providerType, effectiveBaseUrl, {
        apiKey: key,
        extras,
        templateId,
      });
      if (result.ok) {
        setDiscoveredContext({
          baseUrl: effectiveBaseUrl,
          windows: result.contextWindows ?? NO_CONTEXT_WINDOWS,
        });
        const known = knownIdsRef.current;
        const trulyNew = result.modelIds.filter((id) => !known.has(id));
        if (trulyNew.length > 0) {
          setFetchedIds((prev) => [...prev, ...trulyNew]);
        }
      } else {
        setFetchError(result.message);
      }
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : String(err));
    } finally {
      setFetching(false);
    }
  }, [providerType, templateId, effectiveBaseUrl, apiKey, extras, mode, providerId, api]);

  // New custom providers start without a routing target. Do not consume the
  // one-shot fetch while the user is still typing that free-form URL; Test
  // performs discovery once the endpoint is complete.
  // https://github.com/logancyang/obsidian-copilot/issues/2895
  const initialBaseUrlRef = useRef(effectiveBaseUrl);

  const mountFetchedRef = useRef(false);
  useEffect(() => {
    if (mountFetchedRef.current) return;
    if (!providerType || !effectiveBaseUrl) return;
    if (mode === "new" && !initialBaseUrlRef.current) return;
    if (mode === "edit" && !providerHydrated) return;
    if (mode === "new" && requiresApiKey && !apiKey) return;
    mountFetchedRef.current = true;
    void fetchModels();
  }, [mode, providerHydrated, providerType, effectiveBaseUrl, requiresApiKey, apiKey, fetchModels]);

  const toggle = useCallback((wireId: string, next: boolean): void => {
    setSelectedWireIds((prev) => {
      const nextSet = new Set(prev);
      if (next) nextSet.add(wireId);
      else nextSet.delete(wireId);
      return nextSet;
    });
  }, []);

  const setContextWindowText = useCallback((id: string, text: string): void => {
    setContextWindowTexts((prev) => ({ ...prev, [id]: text }));
  }, []);

  const addId = useCallback((id: string): void => {
    setManualIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setSelectedWireIds((prev) => {
      if (prev.has(id)) return prev;
      const ns = new Set(prev);
      ns.add(id);
      return ns;
    });
  }, []);

  const removeId = useCallback(
    (id: string): void => {
      setFetchedIds((prev) => prev.filter((x) => x !== id));
      setManualIds((prev) => prev.filter((x) => x !== id));
      setSelectedWireIds((prev) => {
        if (!prev.has(id)) return prev;
        const ns = new Set(prev);
        ns.delete(id);
        return ns;
      });
      if (existingByWireId.has(id)) {
        setRemovedExistingIds((prev) => {
          if (prev.has(id)) return prev;
          const ns = new Set(prev);
          ns.add(id);
          return ns;
        });
      }
    },
    [existingByWireId]
  );

  const buildSelectedModelInfos = useCallback(
    (): ModelInfo[] => [...selectedWireIds].map((id) => resolveModelInfo(id)),
    [selectedWireIds, resolveModelInfo]
  );

  return {
    availableModels,
    customIds,
    selectedWireIds,
    removedExistingIds,
    fetching,
    fetchError,
    contextWindowText,
    setContextWindowText,
    resolveModelInfo,
    buildSelectedModelInfos,
    toggle,
    addId,
    removeId,
    fetchModels,
  };
}
