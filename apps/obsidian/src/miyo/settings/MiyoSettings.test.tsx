import { DEFAULT_SETTINGS } from "@/constants";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";

const updateSetting = jest.fn<void, unknown[]>();
let currentSettings = { ...DEFAULT_SETTINGS };
jest.mock("@/settings/model", () => ({
  updateSetting: (...a: unknown[]) => updateSetting(...a),
  getSettings: () => currentSettings,
  setSettings: (patch: Partial<typeof currentSettings>) => {
    currentSettings = { ...currentSettings, ...patch };
  },
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook; name must match the export
  useSettingsValue: () => currentSettings,
  normalizeRootFolders:
    jest.requireActual<typeof import("@/settings/model")>("@/settings/model").normalizeRootFolders,
  normalizeMiyoFolderNames:
    jest.requireActual<typeof import("@/settings/model")>("@/settings/model")
      .normalizeMiyoFolderNames,
}));

let mockMiyoBackend: "available" | "unavailable" | "unknown" | "stale" = "available";
jest.mock("@/miyo/useMiyoStatus", () => ({
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook; name must match the export
  useMiyoStatus: () => ({
    backend: mockMiyoBackend,
    connector: mockMiyoBackend,
    chatSync: mockMiyoBackend,
  }),
}));
let mockRefreshBackend: "available" | "unavailable" | "stale" = "available";
let mockRefreshGate: Promise<{ backend: string }> | null = null;
jest.mock("@/miyo/miyoStatusStore", () => ({
  refreshMiyoStatus: jest.fn(
    () => mockRefreshGate ?? Promise.resolve({ backend: mockRefreshBackend })
  ),
}));
let mockReachable = true;
let mockProbeGate: Promise<boolean> | null = null;
const mockProbeUrls: Array<string | undefined> = [];
let mockRegistrationGate: Promise<"registered"> | null = null;
let mockRegistration: "registered" | "unregistered" | "error" = "registered";
const addFolderBodies: unknown[] = [];
const mockCheckedFolders: string[] = [];
let expireLifecycleBeforeAddRequest = false;
let addFolderError: Error | null = null;
let mockFolders: Array<{ path: string; origin?: string }> = [];
let mockListFoldersError: Error | null = null;
const mockListedBaseUrls: string[] = [];
jest.mock("@/miyo/MiyoClient", () => ({
  MiyoRequestError:
    jest.requireActual<typeof import("@/miyo/MiyoClient")>("@/miyo/MiyoClient").MiyoRequestError,
  MiyoClient: class {
    resolveBaseUrl = async (url?: string) => url || "http://127.0.0.1:8742";
    listFolders = async (baseUrl: string) => {
      mockListedBaseUrls.push(baseUrl);
      if (mockListFoldersError) throw mockListFoldersError;
      return { folders: mockFolders };
    };
    isBackendAvailable = async (url?: string) => {
      mockProbeUrls.push(url);
      return mockProbeGate ?? mockReachable;
    };
    checkFolderRegistration = async (folder: string) => {
      mockCheckedFolders.push(folder);
      return mockRegistrationGate ?? mockRegistration;
    };
    addFolder = async (request: unknown, _overrideUrl?: string, beforeRequest?: () => void) => {
      if (expireLifecycleBeforeAddRequest) {
        mockLifecycleActive = false;
      }
      beforeRequest?.();
      addFolderBodies.push(request);
      if (addFolderError) throw addFolderError;
      return { path: "/vault" };
    };
  },
}));
jest.mock("@/miyo/miyoUtils", () => ({
  getMiyoCustomUrl: jest.requireActual<typeof import("@/miyo/miyoRuntimePolicy")>(
    "@/miyo/miyoRuntimePolicy"
  ).getMiyoCustomUrl,
  getMiyoFolderName: () => "vault",
  isMiyoSearchActive:
    jest.requireActual<typeof import("@/miyo/miyoUtils")>("@/miyo/miyoUtils").isMiyoSearchActive,
  getExtraSearchFolderOptions:
    jest.requireActual<typeof import("@/miyo/miyoUtils")>("@/miyo/miyoUtils")
      .getExtraSearchFolderOptions,
  isLocalMiyoUrl: () => true,
  MIYO_ADD_FOLDER_DEEPLINK_URL: "miyo://add",
  MIYO_DEEPLINK_URL: "miyo://",
}));
const notifyMiyoIndexChanged = jest.fn<void, []>();
jest.mock("@/miyo/miyoIndex", () => ({
  notifyMiyoIndexChanged: () => notifyMiyoIndexChanged(),
}));
let lastModalOptions: {
  downloadUrl: string;
  onRetry: () => Promise<unknown>;
  onClose: () => void;
  onAddVault?: () => Promise<unknown>;
} | null = null;
jest.mock("@/miyo/settings/MiyoConnectModal", () => ({
  MiyoConnectModal: class {
    constructor(
      _app: unknown,
      options: {
        downloadUrl: string;
        onRetry: () => Promise<unknown>;
        onClose: () => void;
        onAddVault?: () => Promise<unknown>;
      }
    ) {
      lastModalOptions = options;
    }
    open = jest.fn();
    close = jest.fn();
  },
}));
let mockIgnoreFilters: string[] = [];
let mockVaultFolders: Record<string, unknown> = {};
const mockAppInstance = {
  vault: {
    getConfig: (key: string) => (key === "userIgnoreFilters" ? mockIgnoreFilters : undefined),
    getAbstractFileByPath: (path: string) => mockVaultFolders[path] ?? null,
  },
};
let mockLifecycleActive = true;
jest.mock("@/context", () => ({
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook; name must match the export
  useApp: () => mockAppInstance,
}));
jest.mock("@/contexts/PluginContext", () => ({
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook; name must match the export
  usePlugin: () => ({ isPluginLifecycleActive: () => mockLifecycleActive }),
}));
jest.mock("@/utils/vaultPath", () => ({ getVaultBase: () => "/vault" }));

const mockOnDesktop = jest.fn<boolean, []>().mockReturnValue(true);
jest.mock("@/utils/desktopRuntime", () => ({ isDesktopRuntime: () => mockOnDesktop() }));

const NoticeMock = jest.fn();
jest.mock("obsidian", () => ({
  Notice: class {
    constructor(message: string) {
      NoticeMock(message);
    }
  },
  Platform: { isMobile: false },
  normalizePath: (path: string) => path.replace(/\/+/g, "/").replace(/^\/|\/$/g, ""),
  TFile: class {},
  TFolder: class {
    constructor(
      public path: string,
      public children: unknown[] = []
    ) {}
  },
}));

import { MiyoRequestError } from "@/miyo/MiyoClient";
import { MiyoSettings } from "./MiyoSettings";
import { refreshMiyoStatus } from "@/miyo/miyoStatusStore";

const toggle = () => screen.getByLabelText("Semantic search for agents");

function disconnectedMiyo() {
  mockMiyoBackend = "unavailable";
  currentSettings = { ...DEFAULT_SETTINGS, enableMiyo: false };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe("MiyoSettings", () => {
  beforeAll(() => {
    window.ResizeObserver = jest.fn(() => ({
      observe: jest.fn(),
      unobserve: jest.fn(),
      disconnect: jest.fn(),
    }));
  });
  beforeEach(() => {
    jest.clearAllMocks();
    mockVaultFolders = {};
    currentSettings = { ...DEFAULT_SETTINGS, enableMiyoSearchSkill: false };
    updateSetting.mockImplementation((key, value) => {
      currentSettings = { ...currentSettings, [key as string]: value };
    });
    mockMiyoBackend = "available";
    mockRefreshBackend = "available";
    mockRefreshGate = null;
    mockReachable = true;
    mockProbeGate = null;
    mockProbeUrls.length = 0;
    mockRegistration = "registered";
    mockRegistrationGate = null;
    lastModalOptions = null;
    addFolderBodies.length = 0;
    mockCheckedFolders.length = 0;
    mockIgnoreFilters = [];
    mockOnDesktop.mockReturnValue(true);
    mockLifecycleActive = true;
    expireLifecycleBeforeAddRequest = false;
    addFolderError = null;
    mockFolders = [];
    mockListFoldersError = null;
    mockListedBaseUrls.length = 0;
  });

  describe("MiyoSettings()", () => {
    it("starts with the page heading and what the tab is for (https://github.com/Brevilabs/obsidian-copilot-private/issues/1200)", () => {
      render(<MiyoSettings />);

      expect(screen.getByRole("heading", { level: 2, name: "Miyo" })).toBeTruthy();
      expect(
        screen.getByText("The companion app that lets Copilot find notes by meaning.")
      ).toBeTruthy();
    });

    it("shows an Offline badge on the saved option while disconnected and omits the intro and Tailscale hint — https://github.com/Brevilabs/obsidian-copilot-private/issues/466", async () => {
      currentSettings = {
        ...currentSettings,
        enableMiyo: false,
        miyoConnectionMode: "remote",
        miyoServerUrl: "http://home:8742",
      };
      render(<MiyoSettings />);
      await act(async () => {});
      expect(screen.getByRole("status").textContent).toBe("Offline");
      expect(screen.getByRole("status").closest("label")?.textContent).toContain("Remote server");
      expect(screen.queryByText("Private context from your Miyo server.")).toBeNull();
      expect(screen.queryByText(/Tailscale/)).toBeNull();
      expect(screen.getByRole("button", { name: "Connect" })).toBeTruthy();
    });

    it("toggles Miyo document processing from its switch without a Miyo connection — https://github.com/Brevilabs/obsidian-copilot-private/issues/654", async () => {
      currentSettings = {
        ...currentSettings,
        enableMiyo: false,
        enableMiyoDocumentProcessing: true,
      };
      render(<MiyoSettings />);
      await act(async () => {});
      const documentSwitch = screen.getByRole("switch", {
        name: "Miyo document processing",
      });
      expect(documentSwitch.getAttribute("aria-checked")).toBe("true");

      fireEvent.click(documentSwitch);

      expect(updateSetting).toHaveBeenCalledWith("enableMiyoDocumentProcessing", false);
    });

    it("describes Miyo document processing as local PDF and EPUB parsing and shows its switch off when disabled — https://github.com/Brevilabs/obsidian-copilot-private/issues/654", async () => {
      currentSettings.enableMiyoDocumentProcessing = false;
      render(<MiyoSettings />);
      await act(async () => {});
      expect(screen.getByText("Read PDF and EPUB files on your computer.")).toBeTruthy();
      expect(
        screen
          .getByRole("switch", { name: "Miyo document processing" })
          .getAttribute("aria-checked")
      ).toBe("false");
    });

    it("shows Search scope only while Semantic search is enabled — https://github.com/Brevilabs/obsidian-copilot-private/issues/466", async () => {
      currentSettings = { ...currentSettings, enableMiyo: true };
      const { rerender } = render(<MiyoSettings />);
      await act(async () => {});
      expect(screen.queryByLabelText("Search scope")).toBeNull();
      fireEvent.click(toggle());
      rerender(<MiyoSettings />);
      expect(screen.getByLabelText("Search scope")).toBeTruthy();
      fireEvent.click(toggle());
      rerender(<MiyoSettings />);
      expect(screen.queryByLabelText("Search scope")).toBeNull();
    });

    it("shows Maximum results and Search variants at their saved values only while Semantic search for agents is on — https://github.com/logancyang/obsidian-copilot/issues/3825", async () => {
      currentSettings = {
        ...currentSettings,
        enableMiyo: true,
        miyoSearchMaxResults: 7,
        miyoSearchMaxVariants: 1,
      };
      const { rerender } = render(<MiyoSettings />);
      await act(async () => {});
      expect(screen.queryByText("Maximum results")).toBeNull();
      expect(screen.queryByText("Search variants")).toBeNull();

      fireEvent.click(toggle());
      rerender(<MiyoSettings />);

      expect(screen.getByText("Maximum results")).toBeTruthy();
      expect(screen.getByText("Search variants")).toBeTruthy();
      expect(
        screen.getAllByRole("slider").map((slider) => slider.getAttribute("aria-valuenow"))
      ).toEqual(["7", "1"]);
    });

    it("saves the result cap and variant count the user sets — https://github.com/logancyang/obsidian-copilot/issues/3825", async () => {
      currentSettings = { ...currentSettings, enableMiyo: true, enableMiyoSearchSkill: true };
      render(<MiyoSettings />);
      await act(async () => {});
      const [maxResults, variants] = screen.getAllByRole("slider");

      fireEvent.keyDown(maxResults, { key: "Home" });
      fireEvent.keyDown(variants, { key: "ArrowLeft" });

      expect(updateSetting).toHaveBeenCalledWith("miyoSearchMaxResults", 1);
      expect(updateSetting).toHaveBeenCalledWith("miyoSearchMaxVariants", 1);
    });
    it("lists the connected Miyo host's other folders under Current vault scope, ticked as saved and without this vault — https://github.com/logancyang/obsidian-copilot/issues/3508", async () => {
      currentSettings = {
        ...currentSettings,
        enableMiyo: true,
        miyoConnectionMode: "remote",
        miyoServerUrl: "http://home:8742",
        enableMiyoSearchSkill: true,
        miyoExtraSearchFolders: ["Research"],
      };
      mockFolders = [
        { path: "vault", origin: "user" },
        { path: "Research", origin: "user" },
        { path: "ChatGPT", origin: "chat_sync" },
      ];
      render(<MiyoSettings />);

      const research = await screen.findByRole("checkbox", { name: "Research" });
      expect(research.getAttribute("aria-checked")).toBe("true");
      const chat = screen.getByRole("checkbox", { name: "ChatGPT" });
      expect(chat.getAttribute("aria-checked")).toBe("false");
      expect(chat.closest("label")?.textContent).toContain("Chat");
      expect(screen.queryByRole("checkbox", { name: "vault" })).toBeNull();
      expect(mockListedBaseUrls).toContain("http://home:8742");
    });

    it("saves the ticked folders as the extra search folder list — https://github.com/logancyang/obsidian-copilot/issues/3508", async () => {
      currentSettings = {
        ...currentSettings,
        enableMiyo: true,
        enableMiyoSearchSkill: true,
        miyoExtraSearchFolders: ["Research"],
      };
      mockFolders = [{ path: "Research" }, { path: "ChatGPT", origin: "chat_sync" }];
      render(<MiyoSettings />);

      fireEvent.click(await screen.findByRole("checkbox", { name: "ChatGPT" }));

      expect(updateSetting).toHaveBeenCalledWith("miyoExtraSearchFolders", ["Research", "ChatGPT"]);
    });

    it("shows no folder list and fetches none while the scope is Everything in Miyo — https://github.com/logancyang/obsidian-copilot/issues/3508", async () => {
      currentSettings = {
        ...currentSettings,
        enableMiyo: true,
        enableMiyoSearchSkill: true,
        miyoSearchAll: true,
      };
      mockFolders = [{ path: "Research" }];
      render(<MiyoSettings />);
      await act(async () => {});

      expect(screen.getByLabelText("Search scope")).toBeTruthy();
      expect(screen.queryByText("Also search these Miyo folders")).toBeNull();
      expect(mockListedBaseUrls).toEqual([]);
    });

    it("shows no folder list and fetches none while Miyo is unavailable — https://github.com/logancyang/obsidian-copilot/issues/3508", async () => {
      mockMiyoBackend = "unavailable";
      currentSettings = { ...currentSettings, enableMiyo: true, enableMiyoSearchSkill: true };
      render(<MiyoSettings />);
      await act(async () => {});

      expect(screen.queryByText("Also search these Miyo folders")).toBeNull();
      expect(mockListedBaseUrls).toEqual([]);
    });

    it("says the folder list could not be loaded when Miyo rejects the request — https://github.com/logancyang/obsidian-copilot/issues/3508", async () => {
      currentSettings = { ...currentSettings, enableMiyo: true, enableMiyoSearchSkill: true };
      mockListFoldersError = new Error("Miyo request failed with status 500");
      render(<MiyoSettings />);

      expect(await screen.findByText("Couldn't load your Miyo folders.")).toBeTruthy();
    });

    it("hides the agent search row on mobile, where Agent mode cannot run — https://github.com/Brevilabs/obsidian-copilot-private/issues/471", async () => {
      mockOnDesktop.mockReturnValue(false);
      currentSettings = { ...currentSettings, enableMiyoSearchSkill: true };
      render(<MiyoSettings />);
      await act(async () => {});
      expect(screen.queryByLabelText("Semantic search for agents")).toBeNull();
      expect(screen.queryByText("Semantic search for agents")).toBeNull();
    });

    it("offers only a remote connection on mobile without persisting the fallback over the synced mode — https://github.com/Brevilabs/obsidian-copilot-private/issues/471", async () => {
      mockOnDesktop.mockReturnValue(false);
      currentSettings = { ...currentSettings, miyoConnectionMode: "local", miyoServerUrl: "" };
      render(<MiyoSettings />);
      await act(async () => {});
      const local = screen.getByRole<HTMLInputElement>("radio", { name: /^Local/ });
      expect(local.disabled).toBe(true);
      expect(local.checked).toBe(false);
      expect(screen.getByRole<HTMLInputElement>("radio", { name: /^Remote server/ }).checked).toBe(
        true
      );
      expect(screen.getByLabelText("Server address")).toBeTruthy();
      expect(currentSettings.miyoConnectionMode).toBe("local");
      expect(updateSetting).not.toHaveBeenCalledWith("miyoConnectionMode", expect.anything());
    });

    it.each(["reachability", "registration"])(
      "keeps an external disconnect when a retry's %s check completes — https://github.com/Brevilabs/obsidian-copilot-private/issues/466",
      async (phase) => {
        mockReachable = false;
        render(<MiyoSettings />);
        fireEvent.click(await screen.findByText("Connect"));
        await waitFor(() => expect(lastModalOptions?.onRetry).toBeDefined());
        currentSettings = { ...currentSettings, enableMiyo: true };
        mockReachable = true;
        const probe = deferred<boolean>();
        const registration = deferred<"registered">();
        if (phase === "reachability") mockProbeGate = probe.promise;
        else mockRegistrationGate = registration.promise;
        let retry!: Promise<unknown>;
        await act(async () => {
          retry = lastModalOptions!.onRetry();
        });
        currentSettings = { ...currentSettings, enableMiyo: false };
        updateSetting.mockClear();
        await act(async () => {
          probe.resolve(true);
          registration.resolve("registered");
          await retry;
        });
        expect(currentSettings.enableMiyo).toBe(false);
        expect(updateSetting).not.toHaveBeenCalledWith("enableMiyo", true);
      }
    );

    it("attributes the settings Download link and connection guide separately", async () => {
      mockReachable = false;
      render(<MiyoSettings />);

      expect(screen.getByRole("link", { name: "Download" }).getAttribute("href")).toBe(
        "https://www.miyo.md/?utm_source=obsidian_copilot&utm_medium=miyo_settings"
      );
      fireEvent.click(await screen.findByText("Connect"));
      await waitFor(() =>
        expect(lastModalOptions?.downloadUrl).toBe(
          "https://www.miyo.md/?utm_source=obsidian_copilot&utm_medium=connection"
        )
      );
    });

    it("keeps registration incomplete without enabling or announcing index changes after a folder conflict, and returns Miyo's reason (https://github.com/Brevilabs/obsidian-copilot-private/issues/402, https://github.com/Brevilabs/obsidian-copilot-private/issues/1174)", async () => {
      mockRegistration = "unregistered";
      const detail = "Folder overlaps with existing registration: /home/u/Documents";
      addFolderError = new MiyoRequestError(409, detail);
      render(<MiyoSettings />);
      fireEvent.click(await screen.findByText("Connect"));
      await waitFor(() => expect(lastModalOptions?.onAddVault).toBeDefined());
      jest.mocked(refreshMiyoStatus).mockClear();
      await act(async () => {
        await expect(lastModalOptions?.onAddVault?.()).resolves.toEqual({ error: detail });
      });
      expect(updateSetting).not.toHaveBeenCalledWith("enableMiyo", true);
      expect(refreshMiyoStatus).not.toHaveBeenCalled();
      expect(notifyMiyoIndexChanged).not.toHaveBeenCalled();
    });

    it("asks this computer's Miyo about the vault's path, so a folder that only shares the vault's name does not count (https://github.com/Brevilabs/obsidian-copilot-private/issues/1174)", async () => {
      mockRegistration = "unregistered";
      render(<MiyoSettings />);
      fireEvent.click(await screen.findByText("Connect"));
      await waitFor(() => expect(lastModalOptions?.onAddVault).toBeDefined());
      expect(mockCheckedFolders).toEqual(["/vault"]);
    });

    it("returns an error with no reason when the add-folder request never reaches Miyo (https://github.com/Brevilabs/obsidian-copilot-private/issues/1174)", async () => {
      mockRegistration = "unregistered";
      addFolderError = new Error("net::ERR_CONNECTION_REFUSED");
      render(<MiyoSettings />);
      fireEvent.click(await screen.findByText("Connect"));
      await waitFor(() => expect(lastModalOptions?.onAddVault).toBeDefined());
      await act(async () => {
        await expect(lastModalOptions?.onAddVault?.()).resolves.toEqual({ error: "" });
      });
    });

    it("connects to a healthy explicit loopback server without local registration when this vault is missing — https://github.com/Brevilabs/obsidian-copilot-private/issues/466", async () => {
      currentSettings = {
        ...currentSettings,
        enableMiyo: false,
        miyoServerUrl: "http://127.0.0.1:8742",
      };
      mockRegistration = "unregistered";
      render(<MiyoSettings />);
      fireEvent.click(await screen.findByRole("button", { name: "Connect" }));
      await waitFor(() => expect(updateSetting).toHaveBeenCalledWith("enableMiyo", true));
      expect(mockProbeUrls).toContain("http://127.0.0.1:8742");
      expect(lastModalOptions).toBeNull();
      expect(addFolderBodies).toEqual([]);
      expect(await screen.findByText("Connected", { selector: "[role=status] *" })).toBeTruthy();
      expect(screen.queryByText(/Current vault isn't confirmed/)).toBeNull();
      expect(screen.queryByText("Current vault registered on this server.")).toBeNull();
      expect(screen.getByText("Set up Relay on the Miyo host.")).toBeTruthy();
    });

    it("keeps an unreachable remote address editable without asking for a local installation — https://github.com/Brevilabs/obsidian-copilot-private/issues/466", async () => {
      currentSettings = {
        ...currentSettings,
        enableMiyo: false,
        miyoServerUrl: "http://remote:8742",
      };
      mockReachable = false;
      render(<MiyoSettings />);
      fireEvent.click(await screen.findByRole("button", { name: "Connect" }));
      expect((await screen.findByRole("alert")).textContent).toContain(
        "Couldn't connect to this server"
      );
      expect(lastModalOptions).toBeNull();
      expect(screen.queryByRole("link", { name: "Download" })).toBeNull();
      expect(currentSettings.miyoServerUrl).toBe("http://remote:8742");
    });

    it("keeps the active remote connection while browsing this computer and confirms only on Connect — https://github.com/Brevilabs/obsidian-copilot-private/issues/466", async () => {
      currentSettings = {
        ...currentSettings,
        enableMiyo: true,
        miyoServerUrl: "http://remote:8742",
        enableMiyoSearchSkill: true,
        miyoSearchAll: true,
        enableMiyoDocumentProcessing: true,
      };
      render(<MiyoSettings />);
      fireEvent.click(screen.getByRole("radio", { name: /Local/ }));
      expect(currentSettings.enableMiyo).toBe(true);
      expect(currentSettings.miyoConnectionMode).not.toBe("local");
      expect(await screen.findByText("Connected", { selector: "[role=status] *" })).toBeTruthy();
      expect(screen.getByRole("status").closest("label")?.textContent).toContain("Remote server");
      expect(screen.getByRole("button", { name: "Connect" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Check connection" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Disconnect" })).toBeNull();
      expect(screen.getByText("Set up Relay on the Miyo host.")).toBeTruthy();
      expect(screen.queryByText(/Switching disconnects/)).toBeNull();
      fireEvent.click(screen.getByRole("radio", { name: /Remote server/ }));
      expect(screen.getByLabelText<HTMLInputElement>("Server address").value).toBe(
        "http://remote:8742"
      );
      expect(currentSettings).toMatchObject({
        enableMiyoSearchSkill: true,
        miyoSearchAll: true,
        enableMiyoDocumentProcessing: true,
      });
      expect(updateSetting).not.toHaveBeenCalledWith("miyoServerUrl", "");
      expect(mockProbeUrls).toEqual([]);
      fireEvent.click(screen.getByRole("radio", { name: /Local/ }));
      fireEvent.click(await screen.findByRole("button", { name: "Connect" }));
      await waitFor(() => expect(mockProbeUrls).toContain(undefined));
      expect(currentSettings.miyoConnectionMode).toBe("local");
      expect(await screen.findByText("Connected", { selector: "[role=status] *" })).toBeTruthy();
    });

    it("preserves local capabilities while drafting remote and changes the endpoint only on Connect — https://github.com/Brevilabs/obsidian-copilot-private/issues/466", async () => {
      currentSettings = { ...currentSettings, enableMiyo: true, miyoConnectionMode: "local" };
      render(<MiyoSettings />);
      await screen.findByText("Connected", { selector: "[role=status] *" });
      fireEvent.click(screen.getByRole("radio", { name: /Remote server/ }));
      fireEvent.change(screen.getByLabelText("Server address"), {
        target: { value: "http://new:8742" },
      });
      expect(currentSettings.miyoConnectionMode).toBe("local");
      expect(currentSettings.miyoServerUrl).toBe("");
      expect(currentSettings.enableMiyo).toBe(true);
      expect(screen.getByText("Connected", { selector: "[role=status] *" })).toBeTruthy();
      expect(screen.getByRole("status").closest("label")?.textContent).toContain("Local");
      expect(screen.queryByRole("button", { name: "Check connection" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Disconnect" })).toBeNull();
      expect(screen.queryByText("Set up Relay on the Miyo host.")).toBeNull();
      expect(toggle().hasAttribute("disabled")).toBe(false);
      expect(mockProbeUrls).toEqual([]);
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
      await waitFor(() => expect(mockProbeUrls).toContain("http://new:8742"));
      expect(currentSettings).toMatchObject({
        miyoConnectionMode: "remote",
        miyoServerUrl: "http://new:8742",
        enableMiyo: true,
      });
      expect(await screen.findByText("Connected", { selector: "[role=status] *" })).toBeTruthy();
    });

    it("shows only Connect for a changed remote address while keeping the badge on the active remote option — https://github.com/Brevilabs/obsidian-copilot-private/issues/466", async () => {
      currentSettings = { ...currentSettings, enableMiyo: true, miyoServerUrl: "http://old:8742" };
      render(<MiyoSettings />);
      await screen.findByText("Connected", { selector: "[role=status] *" });
      fireEvent.change(screen.getByLabelText("Server address"), {
        target: { value: "http://new:8742" },
      });
      expect(currentSettings.enableMiyo).toBe(true);
      expect(currentSettings.miyoServerUrl).toBe("http://old:8742");
      expect(screen.getByRole("status").closest("label")?.textContent).toContain("Remote server");
      expect(screen.queryByRole("button", { name: "Check connection" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Disconnect" })).toBeNull();
      expect(mockProbeUrls).toEqual([]);
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
      await waitFor(() => expect(mockProbeUrls).toContain("http://new:8742"));
      expect(currentSettings.miyoServerUrl).toBe("http://new:8742");
    });

    it("rejects an empty remote draft before any local discovery request — https://github.com/Brevilabs/obsidian-copilot-private/issues/466", async () => {
      currentSettings.enableMiyo = false;
      render(<MiyoSettings />);
      fireEvent.click(screen.getByRole("radio", { name: /Remote server/ }));
      fireEvent.click(await screen.findByRole("button", { name: "Connect" }));
      expect((await screen.findByRole("alert")).textContent).toContain(
        "Enter a valid HTTP or HTTPS"
      );
      expect(mockProbeUrls).toEqual([]);
      expect(currentSettings.miyoConnectionMode).not.toBe("remote");
    });

    it("shows externally synced settings instead of applying a stale draft on connect — https://github.com/Brevilabs/obsidian-copilot-private/issues/466", async () => {
      currentSettings = { ...currentSettings, enableMiyo: false, miyoServerUrl: "http://old:8742" };
      const { rerender } = render(<MiyoSettings />);
      fireEvent.change(screen.getByLabelText("Server address"), {
        target: { value: "http://draft:8742" },
      });
      currentSettings = {
        ...currentSettings,
        miyoServerUrl: "http://synced:8742",
        miyoConnectionMode: "remote",
      };
      rerender(<MiyoSettings />);
      expect(screen.getByLabelText<HTMLInputElement>("Server address").value).toBe(
        "http://synced:8742"
      );
      fireEvent.click(await screen.findByRole("button", { name: "Connect" }));
      await waitFor(() => expect(mockProbeUrls).toContain("http://synced:8742"));
      expect(mockProbeUrls).not.toContain("http://draft:8742");
    });

    it("preserves a synced connection when an old enable check finishes late — https://github.com/Brevilabs/obsidian-copilot-private/issues/466", async () => {
      currentSettings = { ...currentSettings, enableMiyo: false, miyoServerUrl: "http://old:8742" };
      const { rerender } = render(<MiyoSettings />);
      const connect = await screen.findByRole("button", { name: "Connect" });
      const gate = deferred<{ backend: string }>();
      mockRefreshGate = gate.promise;
      fireEvent.click(connect);
      await waitFor(() => expect(updateSetting).toHaveBeenCalledWith("enableMiyo", true));
      currentSettings = {
        ...currentSettings,
        enableMiyo: true,
        miyoServerUrl: "http://synced:8742",
      };
      rerender(<MiyoSettings />);
      await act(async () => gate.resolve({ backend: "available" }));
      expect(currentSettings.enableMiyo).toBe(true);
      expect(currentSettings.miyoServerUrl).toBe("http://synced:8742");
      expect(updateSetting).not.toHaveBeenCalledWith("enableMiyo", false);
    });

    it("finishes a confirmed remote connection when the user browses this computer during its probe — https://github.com/Brevilabs/obsidian-copilot-private/issues/466", async () => {
      currentSettings = {
        ...currentSettings,
        enableMiyo: false,
        miyoServerUrl: "http://remote:8742",
      };
      const gate = deferred<boolean>();
      mockProbeGate = gate.promise;
      const { rerender } = render(<MiyoSettings />);
      fireEvent.click(await screen.findByRole("button", { name: "Connect" }));
      await waitFor(() => expect(mockProbeUrls).toHaveLength(1));
      fireEvent.click(screen.getByRole("radio", { name: /Local/ }));
      await act(async () => gate.resolve(true));
      expect(updateSetting).toHaveBeenCalledWith("enableMiyo", true);
      expect(currentSettings.miyoConnectionMode).toBe("remote");
      expect(screen.getByRole<HTMLInputElement>("radio", { name: /Local/ }).checked).toBe(true);
      rerender(<MiyoSettings />);
      expect(await screen.findByText("Connected", { selector: "[role=status] *" })).toBeTruthy();
      expect(lastModalOptions).toBeNull();
    });

    it("registers the vault with system roots and Obsidian ignores, but no user QA rules — https://github.com/Brevilabs/obsidian-copilot-private/issues/284", async () => {
      mockRegistration = "unregistered";
      mockIgnoreFilters = ["private/", ".", "./", "..", "./notes", "/pattern/", "nested//ignored/"];
      render(<MiyoSettings />);

      fireEvent.click(await screen.findByText("Connect"));
      await waitFor(() => expect(lastModalOptions).not.toBeNull());
      expect(lastModalOptions?.onAddVault).toBeDefined();

      await act(async () => {
        await lastModalOptions?.onAddVault?.();
      });

      expect(addFolderBodies).toEqual([
        {
          path: "/vault",
          exclude_folders: ["copilot", "private", "./notes", "/pattern", "nested//ignored"],
          allow_remote_read: true,
        },
      ]);
      expect(notifyMiyoIndexChanged).toHaveBeenCalledTimes(1);
    });

    it("registers with the roots configured when the user confirms, not the ones open on the modal (https://github.com/Brevilabs/obsidian-copilot-private/issues/284)", async () => {
      mockRegistration = "unregistered";
      render(<MiyoSettings />);

      fireEvent.click(await screen.findByText("Connect"));
      await waitFor(() => expect(lastModalOptions?.onAddVault).toBeDefined());

      currentSettings = { ...currentSettings, copilotFolder: "team-ai" };

      await act(async () => {
        await lastModalOptions?.onAddVault?.();
      });

      expect(addFolderBodies).toEqual([
        {
          path: "/vault",
          exclude_folders: ["copilot", "team-ai"],
          allow_remote_read: true,
        },
      ]);
    });

    it("registers the vault with Copilot's subfolders but not its projects folder (https://github.com/Brevilabs/obsidian-copilot-private/issues/1090)", async () => {
      mockRegistration = "unregistered";
      mockIgnoreFilters = [];
      const { TFolder } = jest.requireMock<{
        TFolder: new (path: string, children?: unknown[]) => unknown;
      }>("obsidian");
      mockVaultFolders = {
        copilot: new TFolder("copilot", [
          new TFolder("copilot/copilot-conversations"),
          new TFolder("copilot/projects"),
          new TFolder("copilot/skills"),
        ]),
      };
      render(<MiyoSettings />);

      fireEvent.click(await screen.findByText("Connect"));
      await waitFor(() => expect(lastModalOptions?.onAddVault).toBeDefined());
      await act(async () => {
        await lastModalOptions?.onAddVault?.();
      });

      expect(addFolderBodies).toEqual([
        {
          path: "/vault",
          exclude_folders: ["copilot/copilot-conversations", "copilot/skills"],
          allow_remote_read: true,
        },
      ]);
    });

    it("does not register or enable from an expired plugin lifecycle (https://github.com/Brevilabs/obsidian-copilot-private/issues/284)", async () => {
      mockRegistration = "unregistered";
      expireLifecycleBeforeAddRequest = true;
      render(<MiyoSettings />);

      fireEvent.click(await screen.findByText("Connect"));
      await waitFor(() => expect(lastModalOptions?.onAddVault).toBeDefined());
      await act(async () => {
        await lastModalOptions?.onAddVault?.();
      });

      expect(addFolderBodies).toEqual([]);
      expect(updateSetting).not.toHaveBeenCalledWith("enableMiyo", true);
      expect(notifyMiyoIndexChanged).not.toHaveBeenCalled();
    });

    it("saves the switch on when the user turns Semantic search for agents on https://github.com/Brevilabs/obsidian-copilot-private/issues/736", () => {
      render(<MiyoSettings />);
      fireEvent.click(toggle());

      expect(updateSetting).toHaveBeenCalledWith("enableMiyoSearchSkill", true);
      expect(NoticeMock).not.toHaveBeenCalled();
    });

    it("saves the switch off when the user turns Semantic search for agents off https://github.com/Brevilabs/obsidian-copilot-private/issues/736", () => {
      currentSettings = { ...DEFAULT_SETTINGS, enableMiyoSearchSkill: true };
      render(<MiyoSettings />);
      fireEvent.click(toggle());

      expect(updateSetting).toHaveBeenCalledWith("enableMiyoSearchSkill", false);
      expect(NoticeMock).not.toHaveBeenCalled();
    });

    it("says what agents can do with the switch on https://github.com/Brevilabs/obsidian-copilot-private/issues/736", () => {
      render(<MiyoSettings />);

      expect(screen.getByText("Find notes by meaning, not just keywords.")).toBeTruthy();
    });

    it("blocks ENABLING agent search while Miyo is disconnected (switch off)", async () => {
      mockMiyoBackend = "unavailable";
      currentSettings = { ...DEFAULT_SETTINGS, enableMiyoSearchSkill: false };
      render(<MiyoSettings />);

      const control = toggle();
      expect(control.getAttribute("aria-disabled")).toBe("true");
      fireEvent.click(control);

      expect(updateSetting).not.toHaveBeenCalledWith("enableMiyoSearchSkill", true);
    });

    it("ALLOWS disabling agent search while the connected Miyo is offline", async () => {
      mockMiyoBackend = "unavailable";
      currentSettings = { ...DEFAULT_SETTINGS, enableMiyo: true, enableMiyoSearchSkill: true };
      render(<MiyoSettings />);

      const control = toggle();
      expect(control.getAttribute("aria-disabled")).toBe("false");
      fireEvent.click(control);

      expect(updateSetting).toHaveBeenCalledWith("enableMiyoSearchSkill", false);
    });

    it("locks the default-on toggle and hides the search scope until Miyo is connected (https://github.com/Brevilabs/obsidian-copilot-private/issues/716)", () => {
      mockMiyoBackend = "unavailable";
      currentSettings = { ...DEFAULT_SETTINGS, enableMiyo: false, enableMiyoSearchSkill: true };
      render(<MiyoSettings />);

      expect(toggle().getAttribute("aria-disabled")).toBe("true");
      expect(screen.queryByText("Search scope")).toBeNull();
    });

    it("keeps the agent search switch operable while the status snapshot is stale", () => {
      mockMiyoBackend = "stale";
      currentSettings = { ...DEFAULT_SETTINGS, enableMiyoSearchSkill: true };
      render(<MiyoSettings />);

      const control = toggle();
      expect(control.getAttribute("aria-disabled")).toBe("false");
      fireEvent.click(control);
      expect(updateSetting).toHaveBeenCalledWith("enableMiyoSearchSkill", false);
    });

    it("shows Offline with Check connection and Disconnect when enabled Miyo is unavailable (https://github.com/Brevilabs/obsidian-copilot-private/issues/356)", async () => {
      mockMiyoBackend = "unavailable";
      currentSettings = { ...DEFAULT_SETTINGS, enableMiyo: true };
      render(<MiyoSettings />);

      expect(await screen.findByRole("button", { name: "Check connection" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Disconnect" })).toBeTruthy();
      expect(screen.queryByText("Connect")).toBeNull();
      expect(screen.getByText("Offline")).toBeTruthy();
      expect(
        screen.getByText("Miyo is unavailable. Check your server, then retry the connection above.")
      ).toBeTruthy();
    });

    it("shows Connect when Miyo is not enabled (https://github.com/Brevilabs/obsidian-copilot-private/issues/356)", async () => {
      mockMiyoBackend = "unavailable";
      currentSettings = { ...DEFAULT_SETTINGS, enableMiyo: false };
      render(<MiyoSettings />);

      expect(await screen.findByText("Connect")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Disconnect" })).toBeNull();
    });

    it("shows checking without unavailable guidance while a stale snapshot is rechecked (https://github.com/Brevilabs/obsidian-copilot-private/issues/356)", async () => {
      const gate = deferred<{ backend: string }>();
      mockRefreshGate = gate.promise;
      mockMiyoBackend = "stale";
      currentSettings = { ...DEFAULT_SETTINGS, enableMiyo: true };
      render(<MiyoSettings />);

      expect(screen.getByRole("status").textContent).toContain("Checking…");
      expect(screen.queryByText(/Connected/)).toBeNull();
      expect(
        screen.queryByText(
          "Miyo is unavailable. Check your server, then retry the connection above."
        )
      ).toBeNull();

      mockMiyoBackend = "available";
      gate.resolve({ backend: "available" });
      await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Connected"));
    });

    it("forces a status refresh without toggling enableMiyo when Check connection succeeds (https://github.com/Brevilabs/obsidian-copilot-private/issues/356)", async () => {
      mockMiyoBackend = "unavailable";
      mockRefreshBackend = "available";
      currentSettings = { ...DEFAULT_SETTINGS, enableMiyo: true };
      render(<MiyoSettings />);
      await waitFor(() => expect(refreshMiyoStatus).toHaveBeenCalledWith({ force: false }));
      jest.mocked(refreshMiyoStatus).mockClear();
      updateSetting.mockClear();

      fireEvent.click(screen.getByRole("button", { name: "Check connection" }));

      await waitFor(() => expect(refreshMiyoStatus).toHaveBeenCalledWith({ force: true }));
      expect(updateSetting).not.toHaveBeenCalledWith("enableMiyo", expect.anything());
    });

    it("rolls back Miyo without writing retired index settings when the enable refresh fails (https://github.com/Brevilabs/obsidian-copilot-private/issues/283)", async () => {
      disconnectedMiyo();
      mockReachable = true;
      mockRegistration = "registered";
      mockRefreshBackend = "unavailable";
      render(<MiyoSettings />);

      fireEvent.click(await screen.findByText("Connect"));

      await waitFor(() => expect(updateSetting).toHaveBeenCalledWith("enableMiyo", false));
      expect(updateSetting).toHaveBeenCalledWith("enableMiyo", true);
      expect(updateSetting).toHaveBeenCalledTimes(2);
    });

    it("does NOT roll back when the enable refresh confirms available", async () => {
      disconnectedMiyo();
      mockReachable = true;
      mockRegistration = "registered";
      mockRefreshBackend = "available";
      render(<MiyoSettings />);

      fireEvent.click(await screen.findByText("Connect"));

      await waitFor(() => expect(updateSetting).toHaveBeenCalledWith("enableMiyo", true));
      expect(updateSetting).not.toHaveBeenCalledWith("enableMiyo", false);
    });

    it("rolls back an optimistic enable when the attempt is superseded mid-refresh, even if it comes back available", async () => {
      disconnectedMiyo();
      mockReachable = true;
      mockRegistration = "registered";
      const { unmount } = render(<MiyoSettings />);

      const connectBtn = await screen.findByText("Connect");
      let resolveRefresh!: (v: { backend: string }) => void;
      mockRefreshGate = new Promise((r) => {
        resolveRefresh = r;
      });
      fireEvent.click(connectBtn);
      await waitFor(() => expect(updateSetting).toHaveBeenCalledWith("enableMiyo", true));

      unmount();
      resolveRefresh({ backend: "available" });

      await waitFor(() => expect(updateSetting).toHaveBeenCalledWith("enableMiyo", false));
    });

    it("does NOT let an older enable's revert clobber a newer concurrent enable that committed", async () => {
      disconnectedMiyo();
      mockRefreshBackend = "unavailable";
      render(<MiyoSettings />);
      fireEvent.click(await screen.findByText("Connect"));
      await waitFor(() => expect(lastModalOptions).not.toBeNull());

      let resolveRefresh!: (v: { backend: string }) => void;
      mockRefreshGate = new Promise((r) => {
        resolveRefresh = r;
      });
      updateSetting.mockClear();
      const enableTrueCount = () =>
        updateSetting.mock.calls.filter((c) => c[0] === "enableMiyo" && c[1] === true).length;

      const retryA = lastModalOptions!.onRetry();
      await waitFor(() => expect(enableTrueCount()).toBe(1));
      const retryB = lastModalOptions!.onRetry();
      await waitFor(() => expect(enableTrueCount()).toBe(2));

      resolveRefresh({ backend: "available" });
      await Promise.all([retryA, retryB]);

      expect(updateSetting).not.toHaveBeenCalledWith("enableMiyo", false);
      expect(enableTrueCount()).toBe(2);
    });
  });
});
