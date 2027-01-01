import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { AgentBackendHeader, type AgentBackendHeaderProps } from "./AgentBackendHeader";
import meta, * as stories from "./AgentBackendHeader.stories";

const issue = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1200";

function renderHeader(
  story: { args?: Partial<AgentBackendHeaderProps> },
  overrides: Partial<AgentBackendHeaderProps> = {}
) {
  return render(<AgentBackendHeader {...meta.args} {...story.args} {...overrides} />);
}

const buttons = () => screen.getAllByRole("button").map((button) => button.textContent);

describe("AgentBackendHeader", () => {
  describe("AgentBackendHeader()", () => {
    it("shows a working agent as Ready with its path and opens its configuration", () => {
      const onConfigure = jest.fn();
      renderHeader(stories.SignedIn, { onConfigure });

      expect(screen.getByText("Ready")).toBeTruthy();
      expect(screen.getByText("/usr/local/bin/claude")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Configure" }));
      expect(onConfigure).toHaveBeenCalledTimes(1);
    });

    it.each([
      ["version", stories.Checking, "Checking…"],
      ["sign-in", stories.CheckingSignIn, "Checking sign-in…"],
    ])("does not call an agent Ready while its %s is being checked", (_what, story, label) => {
      renderHeader(story);

      expect(screen.getByText(label)).toBeTruthy();
      expect(screen.queryByText("Ready")).toBeNull();
    });

    it.each([
      [
        stories.NotInstalled,
        "OpenCode isn't installed",
        "Let Copilot install it for you, or use a copy you already have.",
        "Install OpenCode",
      ],
      [
        stories.ClaudeNotInstalled,
        "Claude isn't installed",
        "Get the install command, or point Copilot to a copy you already have.",
        "Install Claude",
      ],
    ])(
      `offers only the install step for a missing agent (${issue})`,
      (story, title, help, label) => {
        const onConfigure = jest.fn();
        renderHeader(story, { onConfigure });

        expect(screen.getByText(title)).toBeTruthy();
        expect(screen.getByText(help)).toBeTruthy();
        expect(buttons()).toEqual([label]);
        fireEvent.click(screen.getByRole("button", { name: label }));
        expect(onConfigure).toHaveBeenCalledTimes(1);
      }
    );

    it(`signs in from the row when the agent is signed out (${issue})`, () => {
      const onSignIn = jest.fn();
      renderHeader(stories.NotSignedIn, { onSignIn });

      expect(screen.getByText("Claude not signed in")).toBeTruthy();
      expect(buttons()).toEqual(["Configure", "Sign in"]);
      fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
      expect(onSignIn).toHaveBeenCalledTimes(1);
    });

    it(`links the sign-in page again while sign-in is under way (${issue})`, () => {
      const view = renderHeader(stories.SigningIn);

      expect(screen.getByText("Signing in to Claude…")).toBeTruthy();
      expect(screen.getByRole("link", { name: "Open sign-in page" }).getAttribute("href")).toBe(
        "https://example.com/sign-in"
      );

      view.rerender(
        <AgentBackendHeader {...meta.args} {...stories.SigningIn.args} signInUrl={null} />
      );
      expect(screen.queryByRole("link")).toBeNull();
      expect(buttons()).toEqual(["Configure"]);
    });

    it(`updates an outdated agent from the row (${issue})`, () => {
      const onUpdate = jest.fn();
      renderHeader(stories.UpdateRequired, { onUpdate });

      expect(screen.getByText("OpenCode update required")).toBeTruthy();
      expect(screen.getByText("You have v1.18.31. Copilot needs v2.0.21 or newer.")).toBeTruthy();
      expect(buttons()).toEqual(["Configure", "Update"]);
      fireEvent.click(screen.getByRole("button", { name: "Update" }));
      expect(onUpdate).toHaveBeenCalledTimes(1);
    });

    it(`offers Configure alone when Copilot cannot update the agent itself (${issue})`, () => {
      const onConfigure = jest.fn();
      renderHeader(stories.ClaudeUpdateRequired, { onConfigure });

      expect(buttons()).toEqual(["Configure"]);
      fireEvent.click(screen.getByRole("button", { name: "Configure" }));
      expect(onConfigure).toHaveBeenCalledTimes(1);
    });

    it(`shows update progress and blocks a second update while one runs (${issue})`, () => {
      const view = renderHeader(stories.Updating);

      expect(screen.getByText("Updating OpenCode…")).toBeTruthy();
      expect(screen.getByText("Downloading opencode.zip (42%)")).toBeTruthy();
      expect(
        screen
          .getByRole("progressbar", { name: "Installation progress" })
          .getAttribute("aria-valuenow")
      ).toBe("42");
      expect(buttons()).toEqual(["Updating…"]);
      expect(screen.getByRole("button").hasAttribute("disabled")).toBe(true);

      view.rerender(<AgentBackendHeader {...meta.args} {...stories.UpdatingWithoutPercent.args} />);
      expect(screen.queryByRole("progressbar")).toBeNull();
    });

    it(`shows why an update failed and retries it (${issue})`, () => {
      const onUpdate = jest.fn();
      renderHeader(stories.UpdateFailed, { onUpdate });

      expect(screen.getByText("OpenCode update failed")).toBeTruthy();
      expect(
        screen.getByText("The download failed. Check your connection and retry.")
      ).toBeTruthy();
      expect(buttons()).toEqual(["Configure", "Retry"]);
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      expect(onUpdate).toHaveBeenCalledTimes(1);
    });

    it(`shows an install that is repairing a setup error, and why it failed (${issue})`, () => {
      const view = renderHeader(stories.SetupError, {
        managedInstall: stories.Updating.args?.managedInstall,
      });
      expect(screen.getByText("Downloading opencode.zip (42%)")).toBeTruthy();

      view.rerender(
        <AgentBackendHeader
          {...meta.args}
          {...stories.SetupError.args}
          managedInstall={{ kind: "error", message: "The disk is full." }}
        />
      );
      expect(screen.getByText("The disk is full.")).toBeTruthy();
      expect(buttons()).toEqual(["Configure", "Retry"]);
    });

    it(`shows a setup error as the agent reported it (${issue})`, () => {
      renderHeader(stories.SetupError);

      expect(screen.getByText("OpenCode setup error")).toBeTruthy();
      expect(screen.getByText("spawn opencode EACCES")).toBeTruthy();
      expect(buttons()).toEqual(["Configure"]);
    });
  });
});
