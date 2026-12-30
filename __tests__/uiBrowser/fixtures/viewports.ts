/**
 * Viewport matrix for browser UI tests.
 *
 * The game is played mostly on phones, so the matrix is phone-first. Sizes are
 * CSS pixels of the layout viewport (the browser chrome is already removed).
 * See docs/table_layout.md for the layout rules these sizes exercise.
 */

export enum ViewportKind {
  /** Portrait phone tall enough for the human play to sit above the name pill. */
  Portrait = "portrait",
  /** Portrait phone too short for that; the play may cover the human name pill. */
  ShortPortrait = "shortPortrait",
  /** Landscape phone: plays sit in one row (max-height 540px media query). */
  Landscape = "landscape",
  /** Desktop or tablet sized window. */
  Desktop = "desktop",
}

export interface ViewportSpec {
  name: string;
  width: number;
  height: number;
  kind: ViewportKind;
}

/** Portrait phones, from small to tall. */
export const PORTRAIT_PHONES: ViewportSpec[] = [
  { name: "iPhone SE (3rd gen)", width: 375, height: 667, kind: ViewportKind.Portrait },
  { name: "Galaxy S8", width: 360, height: 740, kind: ViewportKind.Portrait },
  { name: "iPhone 15", width: 393, height: 852, kind: ViewportKind.Portrait },
  { name: "Pixel 8", width: 412, height: 915, kind: ViewportKind.Portrait },
  { name: "iPhone 15 Pro Max", width: 430, height: 932, kind: ViewportKind.Portrait },
];

/** Portrait screens at or below the 650px short-portrait breakpoint. */
export const SHORT_PORTRAIT_PHONES: ViewportSpec[] = [
  { name: "iPhone SE (1st gen)", width: 320, height: 568, kind: ViewportKind.ShortPortrait },
  { name: "Android small", width: 360, height: 640, kind: ViewportKind.ShortPortrait },
  { name: "iPhone 15 with keyboard bar", width: 393, height: 620, kind: ViewportKind.ShortPortrait },
];

/** Landscape phones (height at or below 540px). */
export const LANDSCAPE_PHONES: ViewportSpec[] = [
  { name: "iPhone SE landscape", width: 667, height: 375, kind: ViewportKind.Landscape },
  { name: "iPhone 15 landscape", width: 852, height: 393, kind: ViewportKind.Landscape },
  { name: "Pixel 8 landscape", width: 915, height: 412, kind: ViewportKind.Landscape },
];

export const DESKTOP: ViewportSpec = {
  name: "Desktop",
  width: 1280,
  height: 800,
  kind: ViewportKind.Desktop,
};

export const ALL_PHONES: ViewportSpec[] = [
  ...PORTRAIT_PHONES,
  ...SHORT_PORTRAIT_PHONES,
  ...LANDSCAPE_PHONES,
];

export const ALL_VIEWPORTS: ViewportSpec[] = [...ALL_PHONES, DESKTOP];

export function isPortraitKind(kind: ViewportKind): boolean {
  return kind === ViewportKind.Portrait || kind === ViewportKind.ShortPortrait;
}
