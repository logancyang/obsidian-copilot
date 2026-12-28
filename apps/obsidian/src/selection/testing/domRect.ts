class TestDOMRect {
  constructor(
    readonly x = 0,
    readonly y = 0,
    readonly width = 0,
    readonly height = 0
  ) {}
  get left() {
    return this.x;
  }
  get top() {
    return this.y;
  }
}

export function installDOMRect(): void {
  window.DOMRect ??= TestDOMRect as unknown as typeof DOMRect;
}
