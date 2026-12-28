import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { SignInCard } from "./SignInCard";

describe("SignInCard", () => {
  describe("SignInCard()", () => {
    it("names the signed-out agent as a warning with Sign in beside it", () => {
      const onSignIn = jest.fn();
      render(
        <SignInCard agentName="Codex" signingIn={false} signInUrl={null} onSignIn={onSignIn} />
      );

      expect(screen.getByRole("alert").textContent).toContain("Codex not signed in");
      fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
      expect(onSignIn).toHaveBeenCalledTimes(1);
    });

    it("shows sign-in progress, linking the browser page once the agent provides it", () => {
      const onSignIn = jest.fn();
      const { rerender } = render(
        <SignInCard agentName="Codex" signingIn signInUrl={null} onSignIn={onSignIn} />
      );

      expect(screen.getByText("Signing in to Codex…")).toBeTruthy();
      expect(screen.queryByRole("button")).toBeNull();

      rerender(
        <SignInCard
          agentName="Codex"
          signingIn
          signInUrl="https://example.com/login"
          onSignIn={onSignIn}
        />
      );
      expect(screen.getByRole("link", { name: "Open sign-in page" }).getAttribute("href")).toBe(
        "https://example.com/login"
      );
    });
  });
});
