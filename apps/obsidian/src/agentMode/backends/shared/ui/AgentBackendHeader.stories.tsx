import React from "react";
import type { Meta, StoryObj } from "@/lib/story";
import { SettingSection } from "@/components/ui/setting-section";
import { AgentBackendHeader, type AgentBackendHeaderProps } from "./AgentBackendHeader";

function InSection(props: Partial<AgentBackendHeaderProps>) {
  return (
    <SettingSection>
      <AgentBackendHeader {...meta.args} {...props} />
    </SettingSection>
  );
}

const meta = {
  title: "Settings/Agent Backend Header",
  component: InSection,
  args: {
    displayName: "OpenCode",
    installState: {
      kind: "incompatible",
      source: "managed",
      currentVersion: "1.18.31",
      minVersion: "2.0.21",
      message: "opencode v1.18.31 is not supported. Copilot requires opencode v2.0.21 or newer.",
    },
    managedInstall: { kind: "idle" },
    onUpdate: () => {},
    resolvedPath: "~/.obsidian-copilot/opencode/1.18.31/opencode",
    onConfigure: () => {},
  },
  parameters: { gallery: { host: "settings-tab", layout: "padded" } },
} satisfies Meta<AgentBackendHeaderProps>;
export default meta;

export const Ready: StoryObj<AgentBackendHeaderProps> = {
  args: {
    installState: { kind: "ready", source: "managed" },
    resolvedPath: "~/.obsidian-copilot/opencode/2.2.7/opencode",
    destination: { kind: "cloud", label: "OpenCode" },
  },
};
export const Checking: StoryObj<AgentBackendHeaderProps> = {
  args: { ...Ready.args, installState: { kind: "checking", source: "managed" } },
};
export const NotInstalled: StoryObj<AgentBackendHeaderProps> = {
  args: { installState: { kind: "absent" }, resolvedPath: null },
};
export const ClaudeNotInstalled: StoryObj<AgentBackendHeaderProps> = {
  args: { ...NotInstalled.args, displayName: "Claude", onUpdate: undefined },
};
export const CheckingSignIn: StoryObj<AgentBackendHeaderProps> = {
  args: {
    displayName: "Claude",
    installState: { kind: "ready", source: "custom" },
    authStatus: null,
    onUpdate: undefined,
    resolvedPath: "/usr/local/bin/claude",
  },
};
export const NotSignedIn: StoryObj<AgentBackendHeaderProps> = {
  args: { ...CheckingSignIn.args, authStatus: { signedIn: false }, onSignIn: () => {} },
};
export const SigningIn: StoryObj<AgentBackendHeaderProps> = {
  args: { ...NotSignedIn.args, signingIn: true, signInUrl: "https://example.com/sign-in" },
};
export const SignedIn: StoryObj<AgentBackendHeaderProps> = {
  args: { ...CheckingSignIn.args, authStatus: { signedIn: true } },
};
export const UpdateRequired: StoryObj<AgentBackendHeaderProps> = {};
export const ClaudeUpdateRequired: StoryObj<AgentBackendHeaderProps> = {
  args: {
    displayName: "Claude",
    installState: {
      kind: "incompatible",
      source: "custom",
      currentVersion: "2.1.205",
      minVersion: "2.1.206",
      message: "Claude Code 2.1.205 is not supported.",
    },
    onUpdate: undefined,
    resolvedPath: "/usr/local/bin/claude",
  },
};
export const Updating: StoryObj<AgentBackendHeaderProps> = {
  args: {
    managedInstall: { kind: "running", label: "Downloading opencode.zip (42%)", percent: 42 },
  },
};
export const UpdatingWithoutPercent: StoryObj<AgentBackendHeaderProps> = {
  args: { managedInstall: { kind: "running", label: "Downloading opencode.zip" } },
};
export const UpdateFailed: StoryObj<AgentBackendHeaderProps> = {
  args: {
    managedInstall: {
      kind: "error",
      message: "The download failed. Check your connection and retry.",
    },
  },
};
export const SetupError: StoryObj<AgentBackendHeaderProps> = {
  args: { installState: { kind: "error", message: "spawn opencode EACCES" } },
};
