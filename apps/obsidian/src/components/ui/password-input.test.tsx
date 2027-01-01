import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { PasswordInput } from "@/components/ui/password-input";

describe("password-input", () => {
  describe("PasswordInput()", () => {
    it("renders and adopts externally updated values verbatim", () => {
      const view = render(<PasswordInput value="initial-value" />);
      let input = view.container.querySelector("input") as HTMLInputElement;

      expect(input.value).toBe("initial-value");

      view.rerender(<PasswordInput value="next-value" />);
      const updatedInput = view.container.querySelector("input") as HTMLInputElement;
      expect(updatedInput).toBe(input);
      input = updatedInput;
      expect(input.value).toBe("next-value");
    });

    it("keeps user edits visible while the parent value is unchanged", () => {
      const onChange = jest.fn();
      const view = render(<PasswordInput value="old" onChange={onChange} />);
      const input = view.container.querySelector("input") as HTMLInputElement;
      input.focus();

      fireEvent.change(input, { target: { value: "sk-new" } });

      expect(onChange).toHaveBeenCalledWith("sk-new");
      expect(input.value).toBe("sk-new");

      view.rerender(<PasswordInput value="old" onChange={onChange} />);
      expect(input.value).toBe("sk-new");

      view.rerender(<PasswordInput value="external-update" onChange={onChange} />);
      const updatedInput = view.container.querySelector("input") as HTMLInputElement;
      expect(updatedInput).toBe(input);
      expect(updatedInput.value).toBe("external-update");
      expect(input.ownerDocument.activeElement).toBe(input);

      view.rerender(<PasswordInput value="old" onChange={onChange} />);
      expect(input.value).toBe("old");
      expect(input.ownerDocument.activeElement).toBe(input);
    });

    it("names its field and marks a rejected value as invalid", () => {
      const view = render(<PasswordInput label="License key" />);
      const input = screen.getByLabelText("License key");
      expect(input.hasAttribute("aria-invalid")).toBe(false);

      view.rerender(<PasswordInput label="License key" invalid />);
      expect(input.getAttribute("aria-invalid")).toBe("true");
      expect(input.className).toContain("!tw-border-error");
    });

    it("toggles password visibility unless disabled", () => {
      const view = render(<PasswordInput value="secret" />);
      const input = view.container.querySelector("input") as HTMLInputElement;

      fireEvent.click(screen.getByRole("button", { name: "Show password" }));
      expect(input.type).toBe("text");
      expect(screen.getByRole("button", { name: "Hide password" })).not.toBeNull();

      view.rerender(<PasswordInput value="secret" disabled />);
      fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
      expect(input.type).toBe("text");
    });
  });
});
