import type { Options } from '@vitejs/plugin-vue'

// Vue's compiler keeps template comments unless NODE_ENV was production when it loaded, and under Forge it
// wasn't. A kept comment above a component's root makes the packaged app drop the class and attributes put on it
export const VUE_PLUGIN_OPTIONS: Options = { template: { compilerOptions: { comments: false } } }
