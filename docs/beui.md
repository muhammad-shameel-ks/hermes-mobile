# beUI Native

beUI Native is copy-in source, not an npm package. Components live under
`src/components`, with shared files under `src/hooks`, `src/primitives` and
`src/styles`. Keep that layout: the vendored components import shared files by
relative path.

## Adding a component

```sh
npx beui-native add <slug>
```

The CLI copies the component and the shared files it needs, and installs missing
libraries. Afterwards:

1. Do not edit the vendored files under `src/components`, `src/hooks`,
   `src/primitives` or `src/styles` by hand. Wrap them in `src/ui/beui/`.
2. Start Metro once so Uniwind writes `src/uniwind-types.d.ts`; commit that file
   so `npm run typecheck` works without a Metro run.
3. Check the component page for props and variants:
   `https://beui.dev/react-native/<slug>`.
4. Components resolve colors through Uniwind, so they follow the app theme only
   if the variables in `src/styles/theme.css` are set. The app's dynamic skin
   bridge lives in `src/ui/beui/theme.ts`.

## Theme

`global.css` imports Tailwind, Uniwind and `src/styles/theme.css`.
`ThemeProvider` calls `Uniwind.setTheme(renderedMode)` and
`Uniwind.updateCSSVariables` for both light and dark sets whenever the resolved
skin changes. `src/ui/beui/theme.ts` owns that mapping.

Do not hardcode colors in new UI: use the semantic variables so every skin
works in both modes.

## Motion and performance

Every beUI component uses Reanimated and honors Reduce Motion. Keep the
transcript's per-token budget in mind (`docs/performance.md`): idle rows must
not mount animation hooks, and only the live row may animate.

## Local compatibility patches

These are the only intentional differences from the registry source:

- `src/components/message-scroller` imports `ScrollView` from
  `react-native-gesture-handler` instead of `react-native`, so the chat's
  drawer pan yields to a vertical scroll. Its ref type is derived from that
  component.
- beUI types some instance aliases (`ViewInstance`, `TextInputInstance`,
  `ScrollViewInstance`) that React Native 0.86 does not export. The vendored
  files import them from `@rn-instances` (`src/types/rn-instances.ts`) instead.
- `src/components/range-slider` casts the web-only `onKeyDown` prop to
  `ViewProps` because RN 0.86 does not type it.

## Compatibility shims

`src/ui/loaders/GlyphSpinner.tsx` is a one-file adapter over beUI `Loader` that
keeps the old call sites' props (`spinner`, `paused`). New code imports beUI
`Loader` directly. `src/ui/loaders/presets.tsx` is likewise a thin beUI wrapper
for the two stock placements.
