import { useLayoutEffect, useState } from "react";

export function useIsShorterThan(element: HTMLElement | null, maxHeight: number): boolean {
  const [shorter, setShorter] = useState(false);
  useLayoutEffect(() => {
    if (!element) return;
    const measure = () => setShorter(element.clientHeight < maxHeight);
    measure();
    const { ResizeObserver } = element.win as typeof window;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, maxHeight]);
  return shorter;
}
