// jsdom has no layout, so a component that watches its size gets an observer that never fires.
// A test that needs to drive it stubs its own over this one.
globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
}
