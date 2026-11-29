/**
 * The bridge from the app's resolved skin tokens to the Uniwind variables the
 * beUI Native components read. Both the light and dark sets are written on every
 * skin or accent change, so switching modes never falls back to the library's
 * defaults.
 */

import { Uniwind } from 'uniwind';

import { resolveTheme, type ThemeSpec, type Tokens } from '../tokens.ts';

export type BeuiVariables = Record<string, string>;

/** The semantic beUI variables for one resolved token set. */
export function beuiVariables(t: Tokens): BeuiVariables {
  return {
    '--color-background': t.uiChatSurfaceBackground,
    '--color-surface': t.uiBgEditor,
    '--color-foreground': t.uiTextPrimary,
    '--color-muted': t.uiTextTertiary,
    '--color-border': t.uiStrokeSecondary,
    '--color-border-strong': t.uiStrokePrimary,
    '--color-primary': t.uiAccent,
    '--color-on-primary': t.dtMidgroundForeground,
    '--color-destructive': t.dtDestructive,
    '--color-success': t.uiSuccess,
    '--color-warning': t.uiYellow,
    '--color-card': t.uiBgEditor,
    '--color-card-foreground': t.uiTextPrimary,
    '--color-popover': t.uiBgElevated,
    '--color-popover-foreground': t.uiTextPrimary,
    '--color-secondary': t.uiBgSecondary,
    '--color-secondary-foreground': t.uiTextSecondary,
    '--color-accent': t.uiBgTertiary,
    '--color-accent-foreground': t.uiTextPrimary,
    '--color-input': t.uiComposerBorder,
    '--color-ring': t.uiAccent,
    '--color-muted-foreground': t.uiTextTertiary,
    '--color-destructive-foreground': t.dtDestructiveForeground,
    '--color-sidebar': t.uiBgSidebar,
    '--color-chrome': t.uiBgChrome,
  };
}

/**
 * Write a resolved theme's variables into Uniwind. Called after every commit
 * that can change the skin, accent, mode or type scale; cheap because Uniwind
 * only re-renders components that read the changed variables.
 */
export function pushBeuiTheme(spec: Omit<ThemeSpec, 'mode'> & { mode: ThemeSpec['mode']; renderedMode: 'light' | 'dark' }): void {
  const { renderedMode, mode: _mode, ...theme } = spec;
  const light = resolveTheme({ ...theme, mode: 'light' });
  const dark = resolveTheme({ ...theme, mode: 'dark' });
  Uniwind.updateCSSVariables('light', beuiVariables(light));
  Uniwind.updateCSSVariables('dark', beuiVariables(dark));
  Uniwind.setTheme(renderedMode);
}
