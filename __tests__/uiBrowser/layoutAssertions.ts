/**
 * Geometry helpers for layout assertions. All rects are viewport-relative
 * (getBoundingClientRect), so transforms and container queries are applied.
 */

/** Tolerance in CSS px for sub-pixel rounding differences across engines. */
export const PX_TOLERANCE = 1.5;

export interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export function boxOf(element: Element): Box {
  const rect = element.getBoundingClientRect();
  return {
    top: rect.top,
    bottom: rect.bottom,
    left: rect.left,
    right: rect.right,
    width: rect.width,
    height: rect.height,
    centerX: rect.left + rect.width / 2,
    centerY: rect.top + rect.height / 2,
  };
}

/** Union of the visible card rects in a played pile (the pile box may be wider). */
export function cardsBoxOf(container: Element): Box {
  const cards = Array.from(container.querySelectorAll(".card")).map(boxOf);
  if (cards.length === 0) return boxOf(container);
  const top = Math.min(...cards.map((box) => box.top));
  const bottom = Math.max(...cards.map((box) => box.bottom));
  const left = Math.min(...cards.map((box) => box.left));
  const right = Math.max(...cards.map((box) => box.right));
  return {
    top,
    bottom,
    left,
    right,
    width: right - left,
    height: bottom - top,
    centerX: (left + right) / 2,
    centerY: (top + bottom) / 2,
  };
}

export function overlaps(a: Box, b: Box, tolerance = PX_TOLERANCE): boolean {
  return (
    a.left < b.right - tolerance &&
    b.left < a.right - tolerance &&
    a.top < b.bottom - tolerance &&
    b.top < a.bottom - tolerance
  );
}

export function isInsideViewport(box: Box, tolerance = PX_TOLERANCE): boolean {
  return (
    box.top >= -tolerance &&
    box.left >= -tolerance &&
    box.bottom <= window.innerHeight + tolerance &&
    box.right <= window.innerWidth + tolerance
  );
}

export function contains(outer: Box, inner: Box, tolerance = PX_TOLERANCE): boolean {
  return (
    inner.top >= outer.top - tolerance &&
    inner.left >= outer.left - tolerance &&
    inner.bottom <= outer.bottom + tolerance &&
    inner.right <= outer.right + tolerance
  );
}

/**
 * True when the element is what the user would actually hit at its centre,
 * i.e. nothing else is painted on top of it.
 */
export function isTopmostAtCenter(element: Element): boolean {
  const box = boxOf(element);
  const hit = document.elementFromPoint(box.centerX, box.centerY);
  return hit !== null && (hit === element || element.contains(hit));
}

/** Parses an `rgb()`/`rgba()` computed colour into its channels. */
export function parseRgb(color: string): [number, number, number] {
  const match = color.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
  if (!match) throw new Error(`Unparseable colour ${color}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}
