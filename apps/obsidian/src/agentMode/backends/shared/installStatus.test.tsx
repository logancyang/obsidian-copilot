import type { InstallState } from "@/agentMode/session/types";
import { render, screen } from "@testing-library/react";
import React from "react";
import { ConfigStatusBadge } from "./installStatus";

describe("installStatus", () => {
  describe("ConfigStatusBadge()", () => {
    it.each([
      [{ signedIn: false }, "Sign in required"],
      [null, "Checking sign-in…"],
      [{ signedIn: true }, "Ready"],
    ] as const)(
      "https://github.com/Brevilabs/obsidian-copilot-private/issues/379 uses the same account readiness in Configure for %j",
      (authStatus, label) => {
        render(
          <ConfigStatusBadge state={{ kind: "ready", source: "custom" }} authStatus={authStatus} />
        );
        expect(screen.getByText(label)).toBeTruthy();
      }
    );
    it.each<[InstallState["kind"], string, InstallState]>([
      ["ready", "Ready", { kind: "ready", source: "managed" }],
      ["absent", "Not set up", { kind: "absent" }],
      [
        "incompatible",
        "Update required",
        {
          kind: "incompatible",
          source: "custom",
          currentVersion: "2.1.205",
          minVersion: "2.1.206",
          message: "Claude 2.1.205 is not supported.",
        },
      ],
      ["checking", "Checking…", { kind: "checking", source: "managed" }],
      ["error", "Error", { kind: "error", message: "boom" }],
    ])("labels a %s install '%s'", (_kind, label, state) => {
      render(<ConfigStatusBadge state={state} />);
      expect(screen.getByText(label)).toBeTruthy();
    });
  });
});
