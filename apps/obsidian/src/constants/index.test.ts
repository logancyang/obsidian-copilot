import { createHash } from "crypto";
import { COMPOSER_OUTPUT_INSTRUCTIONS, DEFAULT_SYSTEM_PROMPT } from "@/constants";

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

describe("constants", () => {
  describe("DEFAULT_SYSTEM_PROMPT", () => {
    it("keeps the built-in Quick Chat system prompt byte for byte", () => {
      expect(DEFAULT_SYSTEM_PROMPT).toHaveLength(1946);
      expect(sha256(DEFAULT_SYSTEM_PROMPT)).toBe(
        "3b13e5533f73e8c2aa7a613e577019ff7a0618a5a6c3aa2f33a0d12a575b8599"
      );
    });
  });

  describe("COMPOSER_OUTPUT_INSTRUCTIONS", () => {
    it("keeps the composer output instructions byte for byte", () => {
      expect(COMPOSER_OUTPUT_INSTRUCTIONS).toHaveLength(2329);
      expect(sha256(COMPOSER_OUTPUT_INSTRUCTIONS)).toBe(
        "988bee1d6be4e6d4ebe83a4ed699df7316f0920ca2709e61f65edbda01f20fa3"
      );
    });
  });
});
