/**
 * The home page's navigation modes: the one place they are listed (seasonal plan §9–§10, user 2026-11-25;
 * 名所目録 removed 2026-12-12, ADR 0032). `useKyotoEngine` types its state from `NavMode`; `HomeView` draws one button
 * per row, in this order, with the label's i18n key.
 */
export const NAV_MODES = [
  ['ward', 'mode_bunko'],
  ['tag', 'mode_tag'],
  ['seasonal', 'mode_seasonal'],
] as const;

export type NavMode = typeof NAV_MODES[number][0];
export type NavModeLabelKey = typeof NAV_MODES[number][1];

const MODE_LABEL_KEYS = Object.fromEntries(NAV_MODES) as Record<NavMode, NavModeLabelKey>;

/** Returns the i18n key for a home navigation mode from the single NAV_MODES list. */
export const navModeLabelKey = (mode: NavMode): NavModeLabelKey => MODE_LABEL_KEYS[mode];

/** The mode the app opens in and resets to. */
export const DEFAULT_NAV_MODE: NavMode = NAV_MODES[0][0];
