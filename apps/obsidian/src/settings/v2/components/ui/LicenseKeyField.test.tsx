import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { LicenseKeyField, type LicenseKeyFieldProps } from "./LicenseKeyField";

const ISSUE_1200 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1200";

const renderField = (props: Partial<LicenseKeyFieldProps> = {}) =>
  render(
    <LicenseKeyField
      value="key-123"
      isChecking={false}
      isRejected={false}
      onChange={jest.fn()}
      onApply={jest.fn()}
      {...props}
    />
  );

describe("LicenseKeyField", () => {
  describe("LicenseKeyField()", () => {
    it("takes focus, reports typing and applies the key", () => {
      const onChange = jest.fn();
      const onApply = jest.fn();
      renderField({ onChange, onApply });

      const field = screen.getByLabelText("License key");
      expect(field.ownerDocument.activeElement).toBe(field);
      fireEvent.change(field, { target: { value: "key-456" } });
      expect(onChange).toHaveBeenCalledWith("key-456");
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
      expect(onApply).toHaveBeenCalledTimes(1);
    });

    it.each([
      ["the field is empty", { value: "" }],
      ["the key is being checked", { isChecking: true }],
    ])(`can't apply while %s (${ISSUE_1200})`, (_when, props) => {
      renderField(props);

      expect(screen.getByRole("button", { name: "Apply" })).toHaveProperty("disabled", true);
    });

    it(`says a rejected key didn't work and marks the field (${ISSUE_1200})`, () => {
      renderField({ isRejected: true });

      expect(screen.getByRole("alert").textContent).toBe(
        "This key didn't work. Check it and try again."
      );
      expect(screen.getByLabelText("License key").getAttribute("aria-invalid")).toBe("true");
    });
  });
});
