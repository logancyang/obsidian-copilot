import { useLayoutEffect, useState } from "react";

export function useIsSmallerThan(
  element: HTMLElement | null,
  side: "height" | "width",
  max: number
): boolean {
  const [smaller, setSmaller] = useState(false);
  useLayoutEffect(() => {
    if (!element) return;
    const measure = () =>
      setSmaller((side === "height" ? element.clientHeight : element.clientWidth) < max);
    measure();
    const { ResizeObserver } = element.win as typeof window;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, side, max]);
  return smaller;
}
