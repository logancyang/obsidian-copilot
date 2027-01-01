import { EnvOverridesSetting } from "@/agentMode/backends/shared/EnvOverridesSetting";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

describe("EnvOverridesSetting", () => {
  describe("EnvOverridesSetting()", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("adds a row with an example name and saves what is typed into it", () => {
      const onChange = jest.fn();
      render(
        <EnvOverridesSetting value={undefined} onChange={onChange} nameExample="CODEX_HOME" />
      );
      expect(screen.queryByRole("textbox")).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "Add variable" }));
      fireEvent.change(screen.getByPlaceholderText("CODEX_HOME"), {
        target: { value: "HTTPS_PROXY" },
      });
      fireEvent.change(screen.getByPlaceholderText("value"), {
        target: { value: "http://localhost:8080" },
      });
      jest.runAllTimers();

      expect(onChange).toHaveBeenLastCalledWith({ HTTPS_PROXY: "http://localhost:8080" });
    });

    it("explains a name that cannot be used and leaves it out of what is saved", () => {
      const onChange = jest.fn();
      render(
        <EnvOverridesSetting
          value={{ CODEX_HOME: "/tmp/codex" }}
          onChange={onChange}
          nameExample="CODEX_HOME"
        />
      );

      fireEvent.change(screen.getByDisplayValue("CODEX_HOME"), { target: { value: "1BAD" } });
      jest.runAllTimers();

      expect(screen.getByText(/must start with a letter or underscore/)).not.toBeNull();
      expect(onChange).toHaveBeenLastCalledWith(undefined);
    });
  });
});
