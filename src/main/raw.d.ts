// vite's `?raw` import for main, whose types are node's only (tsconfig.node.json), not vite/client's.
declare module '*.md?raw' {
    const text: string
    export default text
}
