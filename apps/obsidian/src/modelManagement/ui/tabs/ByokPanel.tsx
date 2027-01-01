import { ConfirmModal } from "@/components/modals/ConfirmModal";
import { Button } from "@/components/ui/button";
import { SearchBar } from "@/components/ui/SearchBar";
import { SettingPageHeading } from "@/components/ui/setting-section";
import { useApp } from "@/context";
import { logError } from "@/logger";
import {
  CUSTOM_OPENAI_DEFINITION,
  LOCAL_PROVIDER_DEFINITIONS,
} from "@/modelManagement/catalog/builtinDefinitions";
import { configuredModelsAtom, visibleByokProvidersAtom } from "@/modelManagement/state/atoms";
import { providerNeedsSelfHostWarning } from "@/modelManagement/providers/selfHostPolicy";
import type { CatalogProvider } from "@/modelManagement/types/catalog";
import type { VerificationResult } from "@/modelManagement/types/runtime";
import type { ConfiguredModel } from "@/modelManagement/types/persisted";
import { useModelManagement } from "@/modelManagement/ui/ModelManagementContext";
import {
  ByokGlobalTable,
  type ByokTableGroup,
} from "@/modelManagement/ui/components/ByokGlobalTable";
import { AddProviderModal } from "@/modelManagement/ui/dialogs/AddProviderDialog";
import { ConfigureProviderModal } from "@/modelManagement/ui/dialogs/ConfigureProviderDialog";
import { settingsStore, useSettingsValue } from "@/settings/model";
import { useAtomValue } from "jotai";
import { Loader2, Plus, ShieldCheck } from "lucide-react";
import { Notice } from "obsidian";
import React, { useEffect, useMemo, useState } from "react";

const EMPTY_VERIFICATION: Readonly<Record<string, VerificationResult>> = Object.freeze({});
const EMPTY_CATALOG: readonly CatalogProvider[] = Object.freeze([]);
const EMPTY_MODELS: readonly ConfiguredModel[] = Object.freeze([]);

export const ByokPanel: React.FC = () => {
  const api = useModelManagement();
  const app = useApp();

  const providers = useAtomValue(visibleByokProvidersAtom, { store: settingsStore });
  const configuredModels = useAtomValue(configuredModelsAtom, { store: settingsStore });
  const selfHostOn = useSettingsValue().enableSelfHostMode;

  const [catalogProviders, setCatalogProviders] =
    useState<readonly CatalogProvider[]>(EMPTY_CATALOG);
  const [query, setQuery] = useState("");
  const [verification, setVerification] =
    useState<Readonly<Record<string, VerificationResult>>>(EMPTY_VERIFICATION);
  const [verificationProviders, setVerificationProviders] = useState(() =>
    api.providerRegistry.listByOrigin("byok")
  );
  const pendingChecks = verificationProviders.length - Object.keys(verification).length;
  const refreshVerification = (): void => {
    setVerification(EMPTY_VERIFICATION);
    setVerificationProviders([...api.providerRegistry.listByOrigin("byok")]);
  };

  useEffect(() => {
    let cancelled = false;
    // https://github.com/logancyang/obsidian-copilot/issues/3147:
    // Check completed saves, including CORS-only edits. Registry events can fire
    // between key and endpoint writes and would send the new key to the old URL.

    for (const provider of verificationProviders) {
      void api.providerRegistry
        .verify(provider.providerId)
        .catch(
          (): VerificationResult => ({
            ok: false,
            message: "Could not verify this provider. Reopen this tab to retry.",
            checkedAt: Date.now(),
          })
        )
        .then((result) => {
          if (cancelled) return;
          setVerification((results) => ({ ...results, [provider.providerId]: result }));
        });
    }
    return () => {
      cancelled = true;
    };
  }, [api, verificationProviders]);

  useEffect(() => {
    let cancelled = false;
    const sync = (): void => {
      if (!cancelled) setCatalogProviders(api.catalogService.getAllProviders());
    };
    const unsub = api.catalogService.onChange(sync);
    api.catalogService
      .ensureLoaded()
      .then(() => {
        if (cancelled) return;
        sync();
      })
      .catch((err) => {
        logError("[ByokPanel] catalog ensureLoaded failed", err);
      });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [api]);

  const groups = useMemo<ByokTableGroup[]>(() => {
    const byProvider = new Map<string, ConfiguredModel[]>();
    for (const model of configuredModels) {
      const list = byProvider.get(model.providerId);
      if (list) list.push(model);
      else byProvider.set(model.providerId, [model]);
    }
    const q = query.trim().toLowerCase();
    return providers
      .map((provider) => {
        const needsSelfHostWarning =
          selfHostOn && providerNeedsSelfHostWarning(provider, { enableSelfHostMode: selfHostOn });
        const all = byProvider.get(provider.providerId) ?? (EMPTY_MODELS as ConfiguredModel[]);
        if (!q || provider.displayName.toLowerCase().includes(q)) {
          return {
            provider,
            models: all,
            needsSelfHostWarning,
            verification: verification[provider.providerId],
          };
        }
        const models = all.filter(
          (m) => m.info.displayName.toLowerCase().includes(q) || m.info.id.toLowerCase().includes(q)
        );
        return {
          provider,
          models,
          needsSelfHostWarning,
          verification: verification[provider.providerId],
        };
      })
      .filter((g) => !q || g.models.length > 0 || g.provider.displayName.toLowerCase().includes(q));
  }, [providers, configuredModels, query, selfHostOn, verification]);

  const handleAddProvider = (): void => {
    new AddProviderModal(app, {
      catalogProviders,
      localTemplates: LOCAL_PROVIDER_DEFINITIONS,
      customTemplate: CUSTOM_OPENAI_DEFINITION,
      onPick: (source) =>
        new ConfigureProviderModal(app, {
          state: { mode: "new", source },
          api,
          onSaved: refreshVerification,
        }).open(),
    }).open();
  };

  const handleRemove = (providerId: string): void => {
    const provider = providers.find((p) => p.providerId === providerId);
    if (!provider) return;
    const modal = new ConfirmModal(
      app,
      async () => {
        try {
          await api.coordinator.removeProvider(providerId);
        } catch (err) {
          logError("[ByokPanel] removeProvider failed", err);
          new Notice("Failed to remove provider.");
        }
      },
      `Remove ${provider.displayName}? This also removes all of its models from every model picker.`,
      "Remove provider",
      "Remove",
      "Cancel"
    );
    modal.open();
  };

  return (
    <div className="tw-flex tw-flex-col tw-gap-5">
      <SettingPageHeading
        title={
          <span className="tw-inline-flex tw-items-center tw-gap-2">
            Bring your own key
            {pendingChecks > 0 && (
              <span role="status" className="tw-inline-flex tw-text-faint">
                <Loader2 aria-hidden="true" className="tw-size-3.5 tw-animate-spin" />
                <span className="tw-sr-only">Checking providers</span>
              </span>
            )}
          </span>
        }
        description="Use your own provider accounts and local models."
        action={
          <Button size="md" onClick={handleAddProvider}>
            <Plus className="tw-size-3.5" />
            Add a provider
          </Button>
        }
      />

      {selfHostOn && (
        <div className="tw-flex tw-items-start tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-px-3 tw-py-2.5 tw-text-xs tw-text-normal tw-bg-interactive-accent/10 tw-border-interactive-accent/30">
          <ShieldCheck className="tw-mt-0.5 tw-size-4 tw-shrink-0 tw-text-accent" />
          <div className="tw-leading-relaxed">
            <span className="tw-font-semibold">Self-Host Mode is on.</span> Cloud providers stay
            available but are flagged and listed below your local and self-hosted endpoints — their
            prompts leave your machine. You decide whether to use them.
          </div>
        </div>
      )}

      <SearchBar value={query} onChange={setQuery} placeholder="Search providers…" />

      <ByokGlobalTable
        groups={groups}
        emptyMessage={
          query.trim() && providers.length > 0 ? "No providers match your search." : undefined
        }
        onConfigure={(id) =>
          new ConfigureProviderModal(app, {
            state: { mode: "edit", providerId: id },
            api,
            onSaved: refreshVerification,
          }).open()
        }
        onRemove={handleRemove}
      />
    </div>
  );
};
