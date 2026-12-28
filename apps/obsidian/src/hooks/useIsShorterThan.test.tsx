import { useIsShorterThan } from "@/hooks/useIsShorterThan";
import { act, renderHook } from "@testing-library/react";

const observers: Array<{ callback: () => void; disconnect: jest.Mock }> = [];

class FakeResizeObserver {
  disconnect = jest.fn();
  constructor(private callback: () => void) {
    observers.push({ callback: () => this.callback(), disconnect: this.disconnect });
  }
  observe(): void {}
}

function elementOfHeight(height: number): { element: HTMLElement; resize: (h: number) => void } {
  const element = document.createElement("div");
  let current = height;
  Object.defineProperty(element, "clientHeight", { get: () => current });
  return {
    element,
    resize: (next) => {
      current = next;
      act(() => observers.forEach((observer) => observer.callback()));
    },
  };
}

describe("useIsShorterThan", () => {
  describe("useIsShorterThan()", () => {
    beforeEach(() => {
      observers.length = 0;
      (window as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
    });

    afterEach(() => {
      delete (window as { ResizeObserver?: unknown }).ResizeObserver;
    });

    it("is false while there is no element to measure", () => {
      const { result } = renderHook(() => useIsShorterThan(null, 600));

      expect(result.current).toBe(false);
    });

    it("reports whether the element is shorter than the height, and follows it as it resizes", () => {
      const { element, resize } = elementOfHeight(800);
      const { result } = renderHook(() => useIsShorterThan(element, 600));
      expect(result.current).toBe(false);

      resize(450);
      expect(result.current).toBe(true);

      resize(600);
      expect(result.current).toBe(false);
    });

    it("watches the element with the ResizeObserver of the window it is in, so an element in a popout window follows that window's resizes", () => {
      const { element, resize } = elementOfHeight(800);
      Object.defineProperty(element, "win", { value: { ResizeObserver: FakeResizeObserver } });
      (window as { ResizeObserver?: unknown }).ResizeObserver = class {
        observe(): void {}
        disconnect(): void {}
      };
      const { result } = renderHook(() => useIsShorterThan(element, 600));

      resize(450);

      expect(result.current).toBe(true);
    });

    it("stops watching the element on unmount", () => {
      const { element } = elementOfHeight(450);
      const { unmount } = renderHook(() => useIsShorterThan(element, 600));

      unmount();

      expect(observers[0].disconnect).toHaveBeenCalledTimes(1);
    });
  });
});
