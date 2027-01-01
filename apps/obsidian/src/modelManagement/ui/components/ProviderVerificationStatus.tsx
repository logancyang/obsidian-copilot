import { StatusPill } from "@/components/ui/status-pill";
import type { VerificationResult } from "@/modelManagement/types/runtime";
import React from "react";

export interface ProviderVerificationStatusProps {
  result?: VerificationResult;
}

export function ProviderVerificationStatus({ result }: ProviderVerificationStatusProps) {
  if (!result) return null;
  // https://github.com/logancyang/obsidian-copilot/issues/3147:
  // Only a fresh successful probe earns a success badge. Connection failures
  // remain inconclusive rather than accusing a valid key of being invalid.
  const label = result.ok
    ? "Verified"
    : result.code === "missing_api_key"
      ? "No key"
      : result.code === "invalid_api_key"
        ? "Invalid key"
        : "Check failed";
  return <StatusPill tone={result.ok ? "success" : "error"}>{label}</StatusPill>;
}
