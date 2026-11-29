import { AgentDefaultModelSetting } from "@/agentMode/ui/AgentDefaultModelSetting";
import type { EnabledModelEntry, ModelSelection } from "@/agentMode/session/types";
import { SessionClientContext } from "@/agentMode/ui/hooks/useSessionSlice";
import { fakeSessionClient } from "@/agentMode/ui/testing/fakeSessionClient";
import type { PickerAgent, PickerCatalog } from "@copilot/protocol/pickerCatalog";
import type { EffortOption } from "@copilot/core/modelEffort";
import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";

jest.mock("@/logger", () => ({ logInfo: jest.fn(), logWarn: jest.fn(), logError: jest.fn() }));

const ENABLED: EnabledModelEntry[] = [
  { baseModelId: "opus", name: "Opus", credentialState: "ok" },
  { baseModelId: "sonnet", name: "Sonnet", credentialState: "ok" },
  { baseModelId: "byok", name: "BYOK", credentialState: "missing_key" },
];

function catalogWith(opts: {
  defaultSelection?: ModelSelection | null;
  effortByModel?: Record<string, EffortOption[]>;
  enabled?: EnabledModelEntry[];
}): PickerCatalog {
  const agent: PickerAgent = {
    id: "opencode",
    displayName: "opencode",
    routesCopilotModels: true,
    installKind: "ready",
    preload: "ready",
    selfHostWarning: false,
    enabledModels: opts.enabled ?? ENABLED,
    modelCatalog: null,
    blockedModels: null,
    effortCatalog: opts.effortByModel ?? {},
    defaultSelection: opts.defaultSelection ?? null,
    lockedPreview: [],
  };
  return { defaultAgent: "opencode", agents: [agent] };
}

function renderSetting(opts: Parameters<typeof catalogWith>[0]) {
  const fake = fakeSessionClient({}, { pickerCatalog: catalogWith(opts) });
  const view = render(
    <SessionClientContext.Provider value={fake.client}>
      <AgentDefaultModelSetting backendId="opencode" />
    </SessionClientContext.Provider>
  );
  return { fake, view };
}

function getSettingSelect(title: string): HTMLSelectElement {
  const row = screen.getByText(title).parentElement?.parentElement;
  const select = row?.querySelector("select");
  if (!(select instanceof HTMLSelectElement)) throw new Error(`${title} select was not rendered`);
  return select;
}

describe("AgentDefaultModelSetting", () => {
  it("https://github.com/Brevilabs/obsidian-copilot-private/issues/219 saves the lowest supported effort when the previous effort is unavailable", () => {
    const { fake } = renderSetting({
      defaultSelection: { baseModelId: "opus", effort: "high" },
      effortByModel: {
        opus: [
          { value: "high", label: "High" },
          { value: "low", label: "Low" },
        ],
        sonnet: [
          { value: "medium", label: "Medium" },
          { value: "max", label: "Max" },
        ],
      },
    });

    fireEvent.change(screen.getByDisplayValue("Opus"), { target: { value: "sonnet" } });
    expect(fake.hostCommands).toEqual([
      {
        name: "setDefaultModel",
        backendId: "opencode",
        selection: { baseModelId: "sonnet", effort: "medium" },
      },
    ]);
  });

  it("resets effort to null when the new model has no effort options", () => {
    const { fake } = renderSetting({
      defaultSelection: { baseModelId: "opus", effort: "high" },
      effortByModel: { opus: [{ value: "high", label: "High" }] },
    });

    fireEvent.change(screen.getByDisplayValue("Opus"), { target: { value: "sonnet" } });
    expect(fake.hostCommands).toEqual([
      {
        name: "setDefaultModel",
        backendId: "opencode",
        selection: { baseModelId: "sonnet", effort: null },
      },
    ]);
  });

  it("flags a missing-key model in its option label", () => {
    renderSetting({ defaultSelection: { baseModelId: "opus", effort: null } });
    expect(screen.queryByText(/BYOK \(Add API key\)/)).not.toBeNull();
  });

  it("represents an unset default as 'Agent default' with a disabled effort row", () => {
    renderSetting({
      defaultSelection: null,
      effortByModel: { opus: [{ value: "high", label: "High" }] },
    });
    expect(getSettingSelect("Default model").value).toBe("__agent_default__");
    expect(getSettingSelect("Default effort").disabled).toBe(true);
  });

  it("keeps the same effort row mounted while model support changes", () => {
    const supported = catalogWith({
      defaultSelection: { baseModelId: "opus", effort: null },
      effortByModel: { opus: [{ value: "high", label: "High" }] },
    });
    const unsupported = catalogWith({ defaultSelection: { baseModelId: "sonnet", effort: null } });
    const { fake } = renderSetting({
      defaultSelection: { baseModelId: "opus", effort: null },
      effortByModel: { opus: [{ value: "high", label: "High" }] },
    });

    const effortTitle = screen.getByText("Default effort");
    expect(getSettingSelect("Default effort").disabled).toBe(false);

    act(() => fake.setHostState({ pickerCatalog: unsupported }));
    expect(screen.getByText("Default effort")).toBe(effortTitle);
    expect(getSettingSelect("Default effort").disabled).toBe(true);

    act(() => fake.setHostState({ pickerCatalog: supported }));
    expect(screen.getByText("Default effort")).toBe(effortTitle);
    expect(getSettingSelect("Default effort").disabled).toBe(false);
  });

  it("saves a new effort for the stored default model", () => {
    const { fake } = renderSetting({
      defaultSelection: { baseModelId: "opus", effort: null },
      effortByModel: {
        opus: [
          { value: "low", label: "Low" },
          { value: "high", label: "High" },
        ],
      },
    });

    fireEvent.change(getSettingSelect("Default effort"), { target: { value: "high" } });
    expect(fake.hostCommands).toEqual([
      {
        name: "setDefaultModel",
        backendId: "opencode",
        selection: { baseModelId: "opus", effort: "high" },
      },
    ]);
  });

  it("selecting 'Agent default' clears the stored default", () => {
    const { fake } = renderSetting({
      defaultSelection: { baseModelId: "opus", effort: "high" },
      effortByModel: { opus: [{ value: "high", label: "High" }] },
    });
    fireEvent.change(screen.getByDisplayValue("Opus"), {
      target: { value: "__agent_default__" },
    });
    expect(fake.hostCommands).toEqual([
      { name: "setDefaultModel", backendId: "opencode", selection: null },
    ]);
  });

  it("hides the control only when there are no enabled models and no stored default", () => {
    const { view } = renderSetting({ defaultSelection: null, enabled: [] });
    expect(view.container.firstChild).toBeNull();
  });

  it("keeps a stored default visible (and clearable) after its model is disabled", () => {
    const { fake } = renderSetting({
      defaultSelection: { baseModelId: "opus", effort: "high" },
      enabled: [],
    });
    expect(screen.getByDisplayValue("opus (disabled)")).not.toBeNull();
    fireEvent.change(screen.getByDisplayValue("opus (disabled)"), {
      target: { value: "__agent_default__" },
    });
    expect(fake.hostCommands).toEqual([
      { name: "setDefaultModel", backendId: "opencode", selection: null },
    ]);
  });

  it("https://github.com/Brevilabs/obsidian-copilot-private/issues/219 keeps a supported effort when changing the default model", () => {
    const { fake } = renderSetting({
      defaultSelection: { baseModelId: "opus", effort: "high" },
      effortByModel: {
        sonnet: [
          { value: "low", label: "Low" },
          { value: "high", label: "High" },
        ],
      },
    });
    fireEvent.change(getSettingSelect("Default model"), { target: { value: "sonnet" } });
    expect(fake.hostCommands).toEqual([
      {
        name: "setDefaultModel",
        backendId: "opencode",
        selection: { baseModelId: "sonnet", effort: "high" },
      },
    ]);
  });
});
