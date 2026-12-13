Icons here are individual SVGs vendored from [Font Awesome Free](https://fontawesome.com) 7.3.1
(solid style), licensed [CC BY 4.0](https://fontawesome.com/license/free). They import as Vue
components via `vite-svg-loader`:

```ts
import IconHouse from '../assets/icons/house.svg?component'
```

```html
<IconHouse class="h-4 w-4 text-ink-soft" aria-hidden="true" />
```

They already use `fill="currentColor"` with no fixed `width`/`height`, so they inherit text color
and size from Tailwind classes like any other icon.

`src/composables/icons.ts` also turns this whole folder into a name -> component map, which is what
the status icon picker offers. It reads the files through `virtual:icons` (`config/iconsModule.mts`),
which fails the build on a root `<svg>` with any attribute but `viewBox`. So a file dropped in here is choosable in the app immediately, and a
file removed makes any status still naming it fall back to a plain dot.

The whole Free solid set (`svgs/solid/`) is vendored for now, so the picker offers all of it. We
plan to prune it down to plausible status markers plus what the UI uses. `star-empty.svg` is not
from the solid set; keep it.
