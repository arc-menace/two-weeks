import { defineConfig } from 'vitest/config'
import { APP_SOURCE_PACKAGES, browserLookupRequests } from './.vitepress/appLookup.ts'

// The lookup tests import the app's sources, so they need what the build gives them.
export default defineConfig({
    plugins: [browserLookupRequests()],
    resolve: { dedupe: APP_SOURCE_PACKAGES },
})
