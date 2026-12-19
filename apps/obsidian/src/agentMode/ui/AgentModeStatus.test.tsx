import { AgentModeStatus, signInCardSlot } from "@/agentMode/ui/AgentModeStatus";
import { fakeChat } from "@/agentMode/session/testing/fakeChat";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import {
  SIGN_IN_OFFER,
  type BackendAuth,
  type BackendDescriptor,
  type SignInOffer,
} from "@/agentMode/session/types";
import type { BackendAuthUiState } from "@/agentMode/session/useBackendAuthState";
import type CopilotPlugin from "@/main";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

let descriptor: BackendDescriptor;
const opencodeDescriptor = { id: "opencode", displayName: "OpenCode" } as BackendDescriptor;

let installState: ReturnType<BackendDescriptor["getInstallState"]> = {
  kind: "ready",
  source: "custom",
};
let authState: BackendAuthUiState;
let managedInstallState: ReturnType<NonNullable<BackendDescriptor["managedInstall"]>["getState"]>;

jest.mock("@/agentMode/ui/useBackendDescriptor", () => ({
  findBackendDescriptor: (id: string) =>
    [descriptor, opencodeDescriptor].find((candidate) => candidate.id === id),
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks real hook exports
  useSessionBackendDescriptor: () => descriptor,
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks real hook exports
  useBackendInstallState: () => installState,
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks real hook exports
  useManagedInstallActionState: () => managedInstallState,
}));

jest.mock("@/agentMode/session/useBackendAuthState", () => ({
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook export
  useBackendAuthState: () => authState,
}));

jest.mock("@/settings/model", () => ({
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook export
  useSettingsValue: () => ({}),
}));

describe("AgentModeStatus", () => {
  describe("AgentModeStatus()", () => {
    beforeEach(() => {
      descriptor = {
        id: "claude",
        displayName: "Claude",
        openInstallUI: jest.fn(),
      } as unknown as BackendDescriptor;
      installState = { kind: "ready", source: "custom" };
      authState = {
        status: null,
        checking: false,
        signingIn: false,
        signingOut: false,
        signOut: jest.fn(),
        url: null,
        signIn: jest.fn(),
        cancelSignIn: jest.fn(),
        failed: false,
      };
      managedInstallState = { kind: "idle" };
      jest.clearAllMocks();
    });

    it("runs the supplied install action when the backend is absent", () => {
      installState = { kind: "absent" };
      const onInstallClick = jest.fn();
      const plugin = { app: {} } as unknown as CopilotPlugin;

      render(<AgentModeStatus plugin={plugin} onInstallClick={onInstallClick} />);

      fireEvent.click(screen.getByRole("button", { name: "Install Claude" }));
      expect(onInstallClick).toHaveBeenCalledTimes(1);
    });

    it("renders the checking state without an alert or action", () => {
      installState = { kind: "checking", source: "custom" };
      const plugin = { app: {} } as unknown as CopilotPlugin;

      render(<AgentModeStatus plugin={plugin} onInstallClick={jest.fn()} />);

      expect(screen.getByText("Checking Claude version…")).toBeTruthy();
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByRole("button")).toBeNull();
    });

    it("renders the actionable backend boot error instead of a generic retry label (https://github.com/Brevilabs/obsidian-copilot-private/issues/410)", () => {
      const error =
        "Claude Code 2.1.205 is not supported. Copilot requires Claude Code 2.1.206 or newer. Update Claude Code with: npm install -g @anthropic-ai/claude-code";
      const manager = {
        subscribe: jest.fn(() => () => {}),
        getLastError: jest.fn(() => ({ backendId: "claude", message: error })),
        hasHeldConfigChange: jest.fn(() => false),
        isBackendRestartPending: jest.fn(() => false),
        getIsStarting: jest.fn(() => false),
        createSession: jest.fn().mockResolvedValue({}),
      } as unknown as AgentSessionManager;
      const plugin = { app: {} } as unknown as CopilotPlugin;

      render(<AgentModeStatus manager={manager} plugin={plugin} onInstallClick={jest.fn()} />);

      expect(screen.getByRole("alert")).toBeTruthy();
      expect(screen.getByText("Claude ran into a problem")).toBeTruthy();
      expect(screen.getByText(error)).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      expect(manager.createSession).toHaveBeenCalledTimes(1);
      expect(screen.queryByText("Error — click Retry")).toBeNull();
    });

    it("names the agent that failed to start, not the open chat's agent (https://github.com/Brevilabs/obsidian-copilot-private/issues/1117)", () => {
      const message = "Enable a model for OpenCode in Copilot's model settings to start a chat.";
      const manager = {
        subscribe: jest.fn(() => () => {}),
        getLastError: jest.fn(() => ({ backendId: "opencode", message })),
        hasHeldConfigChange: jest.fn(() => false),
        isBackendRestartPending: jest.fn(() => false),
        getIsStarting: jest.fn(() => false),
      } as unknown as AgentSessionManager;
      const plugin = { app: {} } as unknown as CopilotPlugin;

      render(<AgentModeStatus manager={manager} plugin={plugin} onInstallClick={jest.fn()} />);

      expect(screen.getByText("OpenCode ran into a problem")).toBeTruthy();
      expect(screen.getByText(message)).toBeTruthy();
      expect(screen.queryByText("Claude ran into a problem")).toBeNull();
    });

    it("Retry starts a new chat on the agent that failed, not the open chat's agent (https://github.com/Brevilabs/obsidian-copilot-private/issues/1117)", () => {
      const manager = {
        subscribe: jest.fn(() => () => {}),
        getLastError: jest.fn(() => ({ backendId: "opencode", message: "OpenCode failed." })),
        hasHeldConfigChange: jest.fn(() => false),
        isBackendRestartPending: jest.fn(() => false),
        getIsStarting: jest.fn(() => false),
        getOrCreateActiveSession: jest.fn().mockResolvedValue({}),
        createSession: jest.fn().mockResolvedValue({}),
      } as unknown as AgentSessionManager;
      const plugin = { app: {} } as unknown as CopilotPlugin;

      render(<AgentModeStatus manager={manager} plugin={plugin} onInstallClick={jest.fn()} />);

      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      expect(manager.createSession).toHaveBeenCalledWith("opencode");
      expect(manager.getOrCreateActiveSession).not.toHaveBeenCalled();
    });

    it("disables Retry while a chat is starting so a second click cannot open a duplicate chat (https://github.com/Brevilabs/obsidian-copilot-private/issues/1117)", () => {
      const manager = {
        subscribe: jest.fn(() => () => {}),
        getLastError: jest.fn(() => ({ backendId: "opencode", message: "OpenCode failed." })),
        hasHeldConfigChange: jest.fn(() => false),
        isBackendRestartPending: jest.fn(() => false),
        getIsStarting: jest.fn(() => true),
        createSession: jest.fn().mockResolvedValue({}),
      } as unknown as AgentSessionManager;
      const plugin = { app: {} } as unknown as CopilotPlugin;

      render(<AgentModeStatus manager={manager} plugin={plugin} onInstallClick={jest.fn()} />);

      const retry = screen.getByRole("button", { name: "Retry" });
      expect(retry.hasAttribute("disabled")).toBe(true);
      fireEvent.click(retry);
      expect(manager.createSession).not.toHaveBeenCalled();
    });

    it("opens Claude configuration instead of retrying an incompatible version (https://github.com/Brevilabs/obsidian-copilot-private/issues/410)", () => {
      const message =
        "Claude Code 2.1.205 is not supported. Copilot requires Claude Code 2.1.206 or newer.";
      installState = {
        kind: "incompatible",
        source: "custom",
        currentVersion: "2.1.205",
        minVersion: "2.1.206",
        message,
      };
      const manager = {
        subscribe: jest.fn(() => () => {}),
        getLastError: jest.fn(() => ({
          backendId: "claude",
          message: `${message} Update with npm install`,
        })),
        hasHeldConfigChange: jest.fn(() => false),
        isBackendRestartPending: jest.fn(() => false),
        getOrCreateActiveSession: jest.fn(),
      } as unknown as AgentSessionManager;
      const plugin = { app: {}, manifest: { id: "copilot" } } as unknown as CopilotPlugin;

      render(<AgentModeStatus manager={manager} plugin={plugin} onInstallClick={jest.fn()} />);

      expect(screen.getByText("Claude update required")).toBeTruthy();
      expect(screen.getByText(message)).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Configure Claude" }));
      expect(descriptor.openInstallUI).toHaveBeenCalledWith(plugin.app, plugin.manifest);
    });

    it("runs an available upgrade once and disables the action while it is busy (https://github.com/Brevilabs/obsidian-copilot-private/issues/410)", () => {
      installState = {
        kind: "incompatible",
        source: "managed",
        currentVersion: "2.1.205",
        minVersion: "2.1.206",
        message: "Claude must be upgraded.",
      };
      const run = jest.fn(() => new Promise<void>(() => undefined));
      descriptor = {
        ...descriptor,
        managedInstall: {
          getState: jest.fn(() => managedInstallState),
          subscribe: jest.fn(() => () => {}),
          run,
        },
      };
      const plugin = { app: {}, manifest: { id: "copilot" } } as unknown as CopilotPlugin;

      const { rerender } = render(<AgentModeStatus plugin={plugin} onInstallClick={jest.fn()} />);

      fireEvent.click(screen.getByRole("button", { name: "Update" }));
      expect(run).toHaveBeenCalledWith(plugin.app, plugin.manifest);
      managedInstallState = { kind: "running", label: "Downloading… 50%" };
      rerender(<AgentModeStatus plugin={plugin} onInstallClick={jest.fn()} />);
      expect(screen.getByRole("button", { name: "Updating…" }).hasAttribute("disabled")).toBe(true);
      expect(screen.getByText("Updating Claude…")).toBeTruthy();
      expect(screen.getByText("Downloading… 50%")).toBeTruthy();

      managedInstallState = { kind: "error", message: "npm unavailable" };
      rerender(<AgentModeStatus plugin={plugin} onInstallClick={jest.fn()} />);
      expect(screen.getByText("Claude update failed")).toBeTruthy();
      expect(screen.getByText("npm unavailable")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      expect(run).toHaveBeenCalledTimes(2);
    });

    it("adds a multiple-installs hint whose link opens the agent's configuration, and hides it while an update runs, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1075", () => {
      installState = {
        kind: "incompatible",
        source: "managed",
        currentVersion: "2.1.205",
        minVersion: "2.1.206",
        message: "Claude Code 2.1.205 is not supported.",
      };
      descriptor = {
        ...descriptor,
        managedInstall: {
          getState: jest.fn(() => managedInstallState),
          subscribe: jest.fn(() => () => {}),
          run: jest.fn(),
        },
      };
      const plugin = { app: {}, manifest: { id: "copilot" } } as unknown as CopilotPlugin;

      const { rerender } = render(<AgentModeStatus plugin={plugin} onInstallClick={jest.fn()} />);

      const hint = screen.getByText(/Also check whether you have multiple versions installed/);
      expect(hint.textContent).toBe(
        "Also check whether you have multiple versions installed and make sure you set up the correct path."
      );
      fireEvent.click(screen.getByRole("button", { name: "set up the correct path" }));
      expect(descriptor.openInstallUI).toHaveBeenCalledWith(plugin.app, plugin.manifest);

      managedInstallState = { kind: "running", label: "Downloading… 50%" };
      rerender(<AgentModeStatus plugin={plugin} onInstallClick={jest.fn()} />);
      expect(screen.queryByText(/multiple versions installed/)).toBeNull();
    });

    it("keeps the full setup error and its Configure action under a state-based summary (https://github.com/Brevilabs/obsidian-copilot-private/issues/410)", () => {
      const message =
        "Could not read /opt/local/custom-agent-runtime/bin/claude. Check the configured path.";
      installState = { kind: "error", message };
      const plugin = { app: {}, manifest: { id: "copilot" } } as unknown as CopilotPlugin;
      render(<AgentModeStatus plugin={plugin} onInstallClick={jest.fn()} />);
      expect(screen.getByText("Claude setup error")).toBeTruthy();
      expect(screen.getByText(message).closest("details")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Configure Claude" }));
      expect(descriptor.openInstallUI).toHaveBeenCalledWith(plugin.app, plugin.manifest);
    });

    it("preserves the sign-in action and linked browser fallback", () => {
      descriptor = { ...descriptor, auth: {} as BackendAuth };
      authState = {
        status: { signedIn: false },
        checking: false,
        signingIn: false,
        signingOut: false,
        signOut: jest.fn(),
        url: null,
        signIn: jest.fn(),
        cancelSignIn: jest.fn(),
        failed: false,
      };
      const plugin = { app: {} } as unknown as CopilotPlugin;
      const { rerender } = render(<AgentModeStatus plugin={plugin} onInstallClick={jest.fn()} />);

      fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
      expect(authState.signIn).toHaveBeenCalledTimes(1);

      authState = {
        ...authState,
        signingIn: true,
        url: "https://example.com/sign-in",
      };
      rerender(<AgentModeStatus plugin={plugin} onInstallClick={jest.fn()} />);

      expect(screen.getByText("Signing in to Claude…")).toBeTruthy();
      expect(screen.getByRole("link", { name: "Open sign-in page" }).getAttribute("href")).toBe(
        "https://example.com/sign-in"
      );
    });

    it("applies a held config change on demand instead of restarting the session under the user (https://github.com/Brevilabs/obsidian-copilot-private/issues/475)", () => {
      const manager = {
        subscribe: jest.fn(() => () => {}),
        getLastError: jest.fn(() => null),
        hasHeldConfigChange: jest.fn(() => true),
        isBackendRestartPending: jest.fn(() => false),
        applyHeldConfigChange: jest.fn().mockResolvedValue(undefined),
      } as unknown as AgentSessionManager;
      const plugin = { app: {} } as unknown as CopilotPlugin;

      render(<AgentModeStatus manager={manager} plugin={plugin} onInstallClick={jest.fn()} />);

      expect(screen.getByText("Claude settings changed")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Reload" }));
      expect(manager.applyHeldConfigChange).toHaveBeenCalledWith("claude");
    });

    it("reports a restart queued behind a running turn as in progress (https://github.com/Brevilabs/obsidian-copilot-private/issues/475)", () => {
      const manager = {
        subscribe: jest.fn(() => () => {}),
        getLastError: jest.fn(() => null),
        hasHeldConfigChange: jest.fn(() => true),
        isBackendRestartPending: jest.fn(() => true),
        applyHeldConfigChange: jest.fn().mockResolvedValue(undefined),
      } as unknown as AgentSessionManager;
      const plugin = { app: {} } as unknown as CopilotPlugin;

      render(<AgentModeStatus manager={manager} plugin={plugin} onInstallClick={jest.fn()} />);

      const action = screen.getByRole("button", { name: "Reloading\u2026" });
      expect(action.hasAttribute("disabled")).toBe(true);
    });

    it("Retry applies corrected config when a failed session has a held change (https://github.com/Brevilabs/obsidian-copilot-private/issues/475)", () => {
      const manager = {
        subscribe: jest.fn(() => () => {}),
        getLastError: jest.fn(() => ({
          backendId: "claude",
          message: "Claude stopped unexpectedly.",
        })),
        getIsStarting: jest.fn(() => false),
        createSession: jest.fn().mockResolvedValue({}),
        hasHeldConfigChange: jest.fn(() => true),
        isBackendRestartPending: jest.fn(() => false),
        applyHeldConfigChange: jest.fn().mockResolvedValue(undefined),
      } as unknown as AgentSessionManager;
      const plugin = { app: {} } as unknown as CopilotPlugin;

      render(<AgentModeStatus manager={manager} plugin={plugin} onInstallClick={jest.fn()} />);

      expect(screen.getByText("Claude ran into a problem")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Reload" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      expect(manager.applyHeldConfigChange).toHaveBeenCalledWith("claude");
      expect(manager.createSession).not.toHaveBeenCalled();
    });
  });

  const ISSUE_1029 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1029";
  const OFFER: SignInOffer = { backendId: "codex", afterUserMessageId: "u2", signInStarted: false };

  describe("signInCardSlot", () => {
    describe("place()", () => {
      it("places the card after the message whose reply was refused, and nothing without an offer", () => {
        expect(signInCardSlot.place(OFFER, [])).toEqual([
          { id: "sign-in", afterUserMessageId: "u2" },
        ]);
        expect(signInCardSlot.place(null, [])).toEqual([]);
      });
    });

    describe("render()", () => {
      beforeEach(() => {
        descriptor = {
          id: "codex",
          displayName: "Codex",
          auth: {} as BackendAuth,
        } as BackendDescriptor;
        authState = {
          status: { signedIn: true, accountLogin: true },
          checking: false,
          signingIn: false,
          signingOut: false,
          url: null,
          signIn: jest.fn(),
          cancelSignIn: jest.fn(),
          signOut: jest.fn(),
          failed: false,
        };
      });

      function renderSlot(offer: SignInOffer = OFFER) {
        const chat = fakeChat();
        chat.updateChatState(SIGN_IN_OFFER, () => offer);
        const view = render(
          <>{signInCardSlot.render(offer, "sign-in", { plugin: {} as CopilotPlugin, chat })}</>
        );
        return { chat, view };
      }

      it(`${ISSUE_1029} offers Sign in when the account check accepted the login the agent rejected, and records that sign-in started`, () => {
        const { chat } = renderSlot();

        fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

        expect(authState.signIn).toHaveBeenCalledTimes(1);
        expect(chat.readChatState(SIGN_IN_OFFER)?.signInStarted).toBe(true);
      });

      it(`${ISSUE_1029} hides once a sign-in started from the card completes`, () => {
        const { view } = renderSlot({ ...OFFER, signInStarted: true });

        expect(view.container.textContent).toBe("");
      });

      it("keeps the card while a sign-in started from it is still in progress", () => {
        authState = { ...authState, signingIn: true };
        renderSlot({ ...OFFER, signInStarted: true });

        expect(screen.getByText("Signing in to Codex…")).toBeTruthy();
      });

      it(`${ISSUE_1029} shows nothing for a rejected API key, because signing in would replace it with a subscription the user did not choose`, () => {
        authState = { ...authState, status: { signedIn: true, accountLogin: false } };
        const { view } = renderSlot();

        expect(view.container.textContent).toBe("");
      });

      it(`${ISSUE_1029} hides while the account check finds no login, because the chat's own sign-in card already offers it`, () => {
        authState = { ...authState, status: { signedIn: false } };
        const { view } = renderSlot();

        expect(view.container.textContent).toBe("");
      });

      it("renders nothing for an agent Copilot has no sign-in for", () => {
        descriptor = { ...descriptor, auth: undefined };
        const { view } = renderSlot();

        expect(view.container.textContent).toBe("");
      });
    });
  });
});
