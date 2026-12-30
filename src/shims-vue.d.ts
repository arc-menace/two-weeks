declare module '*.vue' {
    import type { DefineComponent } from 'vue'
    const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>
    export default component
}

// vite-svg-loader: `?component` import of a Font Awesome SVG (see
// src/assets/icons) as a Vue component.
// config/iconsModule.mts: the whole icons folder as markup, for the status icon picker.
declare module 'virtual:icons' {
    const icons: Record<string, { viewBox: string; body: string }>
    export default icons
}

declare module '*.svg?component' {
    import type { DefineComponent } from 'vue'
    const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>
    export default component
}

// The same, with its classes and transforms left as written (AppLogo animates its two rects).
declare module '*.svg?skipsvgo' {
    import type { DefineComponent } from 'vue'
    const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>
    export default component
}
