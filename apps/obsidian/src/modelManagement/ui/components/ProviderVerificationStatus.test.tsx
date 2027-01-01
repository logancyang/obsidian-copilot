import { render, screen } from "@testing-library/react";
import React from "react";
import { ProviderVerificationStatus } from "./ProviderVerificationStatus";
import type { VerificationResult } from "@/modelManagement/types/runtime";

const issue = "https://github.com/logancyang/obsidian-copilot/issues/3147";

describe("ProviderVerificationStatus", () => {
  describe("ProviderVerificationStatus()", () => {
    it.each<[VerificationResult, string]>([
      [{ ok: true, checkedAt: 0 }, "Verified"],
      [{ ok: false, code: "missing_api_key", checkedAt: 0 }, "No key"],
      [{ ok: false, code: "invalid_api_key", checkedAt: 0 }, "Invalid key"],
      [{ ok: false, code: "network", checkedAt: 0 }, "Check failed"],
      [{ ok: false, code: "rate_limited", checkedAt: 0 }, "Check failed"],
    ])(`renders the current result %p as %s (${issue})`, (result, label) => {
      render(<ProviderVerificationStatus result={result} />);
      expect(screen.getByText(label)).toBeTruthy();
    });

    it(`shows nothing until a check returns (${issue})`, () => {
      const { container } = render(<ProviderVerificationStatus />);
      expect(container.textContent).toBe("");
    });

    it(`shows a failed check without a hover tooltip, since the detail lives in the provider's settings (${issue})`, () => {
      render(
        <ProviderVerificationStatus
          result={{ ok: false, message: "Could not reach provider", checkedAt: 0 }}
        />
      );
      expect(screen.getByText("Check failed").hasAttribute("title")).toBe(false);
    });
  });
});
