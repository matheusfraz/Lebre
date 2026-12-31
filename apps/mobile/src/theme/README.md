# src/theme

Design tokens: palette (brand purple and yellow, category colors), typography, spacing, border radius and shadows.

**Type.** Titles, names and buttons (`display`, `h1`, `h2`, `h3`, `label`) use Bricolage Grotesque, bundled in `assets/fonts` and loaded in `app/_layout.tsx`. `body`, `small` and `caption` keep the phone's own font. `AppText` picks the file for the weight, so a `fontWeight` in a style still works.

**Pages.** `pages.ts` has the color of each main tab, used by `TabPage`.

**Surfaces.** `lift` is the soft purple shadow of the card that matters most, `HERO_RADIUS` the round corners under a colored top, `control` the edge of what is typed in or ticked, `star` the yellow of a rating and `resting` a main action that cannot be used yet. `border` and `shadowOffset` belong to the signature of the brand: see `components/README.md`.
