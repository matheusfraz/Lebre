# src/theme

Design tokens: palette (brand purple and yellow, category colors), typography, spacing, border radius and shadows.

**Type.** Titles, names and buttons (`display`, `h1`, `h2`, `h3`, `label`) use Bricolage Grotesque, bundled in `assets/fonts` and loaded in `app/_layout.tsx`. `body`, `small` and `caption` keep the phone's own font. `AppText` picks the file for the weight, so a `fontWeight` in a style still works.

**Pages.** `pages.ts` has the color of each main tab, used by `TabPage`.
