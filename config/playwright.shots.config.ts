// `npm run guide:shots` takes the guide's pictures and clips, in each language and theme, into
// site/public/guide/. `-- --project=en-light -g home` takes some. docs/build.md, "Pictures in the guide".
import { defineConfig } from '@playwright/test'
import { LANGUAGES, type Options, type SiteLanguage } from '../test/guideShots/options'

const languages = Object.keys(LANGUAGES) as SiteLanguage[]

export default defineConfig<Options>({
    testDir: '../test/guideShots',
    outputDir: '../.e2e-results',
    fullyParallel: true,
    workers: 3,
    timeout: 90_000,
    reporter: 'list',
    projects: languages.flatMap((language) =>
        (['light', 'dark'] as const).map((theme) => ({
            name: `${language}-${theme}`,
            use: { language, theme },
        })),
    ),
})
