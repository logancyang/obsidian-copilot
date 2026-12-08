export function labelledName(element: HTMLElement): string {
  const labelId = element.getAttribute("aria-labelledby") ?? "";
  return element.ownerDocument.getElementById(labelId)?.textContent ?? "";
}
