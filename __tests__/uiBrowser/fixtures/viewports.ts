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
  /** Tablet sized screen in landscape orientation. */
  LandscapeTablet = "landscapeTablet",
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
  { name: "Small portrait phone", width: 320, height: 615, kind: ViewportKind.ShortPortrait },
  { name: "Android small", width: 360, height: 640, kind: ViewportKind.ShortPortrait },
  { name: "iPhone 15 with keyboard bar", width: 393, height: 620, kind: ViewportKind.ShortPortrait },
];

/** Landscape tablets from just above the 540px phone breakpoint through iPad. */
export const LANDSCAPE_TABLETS: ViewportSpec[] = [
  { name: "Landscape just above phone breakpoint", width: 960, height: 541, kind: ViewportKind.LandscapeTablet },
  { name: "Small tablet landscape", width: 1024, height: 600, kind: ViewportKind.LandscapeTablet },
  { name: "Tablet landscape 1024x640", width: 1024, height: 640, kind: ViewportKind.LandscapeTablet },
  { name: "iPad Safari landscape", width: 1024, height: 672, kind: ViewportKind.LandscapeTablet },
  { name: "HD tablet landscape", width: 1280, height: 720, kind: ViewportKind.LandscapeTablet },
  { name: "iPad Air Safari landscape", width: 1180, height: 740, kind: ViewportKind.LandscapeTablet },
  { name: "iPad landscape", width: 1024, height: 768, kind: ViewportKind.LandscapeTablet },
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
];

export const ALL_VIEWPORTS: ViewportSpec[] = [
  ...ALL_PHONES,
  ...LANDSCAPE_TABLETS,
  DESKTOP,
];
