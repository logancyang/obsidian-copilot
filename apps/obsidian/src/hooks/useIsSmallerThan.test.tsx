import { useIsSmallerThan } from "@/hooks/useIsSmallerThan";
import { act, renderHook } from "@testing-library/react";

const observers: Array<{ callback: () => void; disconnect: jest.Mock }> = [];

class FakeResizeObserver {
  disconnect = jest.fn();
  constructor(private callback: () => void) {
    observers.push({ callback: () => this.callback(), disconnect: this.disconnect });
  }
  observe(): void {}
}

function elementOfSize(
  size: number,
  side: "clientHeight" | "clientWidth" = "clientHeight"
): { element: HTMLElement; resize: (next: number) => void } {
  const element = document.createElement("div");
  let current = size;
  Object.defineProperty(element, side, { get: () => current });
  return {
    element,
    resize: (next) => {
      current = next;
      act(() => observers.forEach((observer) => observer.callback()));
    },
  };
}

describe("useIsSmallerThan", () => {
  describe("useIsSmallerThan()", () => {
    beforeEach(() => {
      observers.length = 0;
      (window as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
    });

    afterEach(() => {
      delete (window as { ResizeObserver?: unknown }).ResizeObserver;
    });

    it("is false while there is no element to measure", () => {
      const { result } = renderHook(() => useIsSmallerThan(null, "height", 600));

      expect(result.current).toBe(false);
    });

    it("reports whether the element is shorter than the height, and follows it as it resizes", () => {
      const { element, resize } = elementOfSize(800);
      const { result } = renderHook(() => useIsSmallerThan(element, "height", 600));
      expect(result.current).toBe(false);

      resize(450);
      expect(result.current).toBe(true);

      resize(600);
      expect(result.current).toBe(false);
    });

    it("reports whether the element is narrower than the width when asked about its width, and follows it as it resizes", () => {
      const { element, resize } = elementOfSize(1200, "clientWidth");
      const { result } = renderHook(() => useIsSmallerThan(element, "width", 880));
      expect(result.current).toBe(false);

      resize(700);
      expect(result.current).toBe(true);

      resize(880);
      expect(result.current).toBe(false);
    });

    it("watches the element with the ResizeObserver of the window it is in, so an element in a popout window follows that window's resizes", () => {
      const { element, resize } = elementOfSize(800);
      Object.defineProperty(element, "win", { value: { ResizeObserver: FakeResizeObserver } });
      (window as { ResizeObserver?: unknown }).ResizeObserver = class {
        observe(): void {}
        disconnect(): void {}
      };
      const { result } = renderHook(() => useIsSmallerThan(element, "height", 600));

      resize(450);

      expect(result.current).toBe(true);
    });

    it("stops watching the element on unmount", () => {
      const { element } = elementOfSize(450);
      const { unmount } = renderHook(() => useIsSmallerThan(element, "height", 600));

      unmount();

      expect(observers[0].disconnect).toHaveBeenCalledTimes(1);
    });
  });
});
