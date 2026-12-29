/// <reference types="vite/client" />

// A language's search index as JSON text, from guideSearch.ts.
declare module 'virtual:guide-index/*' {
    const json: string
    export default json
}
