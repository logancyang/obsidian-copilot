import { bindGestureEndSweep } from "@/lib/gesture-suppression";

function pointerEvent(type: string, pointerId = 1): MouseEvent {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "pointerId", { value: pointerId });
  return event;
}

describe("gesture-suppression", () => {
  describe("bindGestureEndSweep()", () => {
    it("runs on pointerup and pointercancel whatever the pointerId, and stops on unbind (https://github.com/logancyang/obsidian-copilot/issues/5037)", () => {
      const onGestureEnd = jest.fn();
      const unbind = bindGestureEndSweep(document, onGestureEnd);

      document.dispatchEvent(pointerEvent("pointerup", 2));
      document.dispatchEvent(pointerEvent("pointercancel", 7));
      expect(onGestureEnd).toHaveBeenCalledTimes(2);

      unbind();
      document.dispatchEvent(pointerEvent("pointerup", 3));
      expect(onGestureEnd).toHaveBeenCalledTimes(2);
    });

    it("runs after capture-phase handlers registered earlier on the same document (https://github.com/logancyang/obsidian-copilot/issues/5037)", () => {
      const order: string[] = [];
      const guarded = (): void => {
        order.push("guarded");
      };
      document.addEventListener("pointerup", guarded, true);
      const unbind = bindGestureEndSweep(document, () => {
        order.push("sweep");
      });

      document.dispatchEvent(pointerEvent("pointerup", 1));
      expect(order).toEqual(["guarded", "sweep"]);

      unbind();
      document.removeEventListener("pointerup", guarded, true);
    });

    it("with capture disabled, runs after target-phase handlers on descendant elements (https://github.com/logancyang/obsidian-copilot/issues/5037)", () => {
      const order: string[] = [];
      const host = document.createElement("div");
      const child = document.createElement("span");
      host.appendChild(child);
      document.body.appendChild(host);
      child.addEventListener("pointerup", () => {
        order.push("thumb");
      });
      const unbind = bindGestureEndSweep(
        document,
        () => {
          order.push("sweep");
        },
        { capture: false }
      );

      child.dispatchEvent(pointerEvent("pointerup", 1));
      expect(order).toEqual(["thumb", "sweep"]);

      unbind();
      host.remove();
    });
  });
});
