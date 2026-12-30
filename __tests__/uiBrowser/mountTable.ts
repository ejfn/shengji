/**
 * Mounts a mocked table into the real browser document with the app CSS.
 *
 * This mirrors the DOM that `src/main.ts` builds (`#app > #screen-root`), and
 * renders the screen with the same `renderGameScreen` the app uses.
 */
import { page } from "vitest/browser";
import type { AppViewState } from "../../src/app/gameController";
import { changeLanguageCustom, type Language } from "../../src/locales";
import "../../src/styles/main.css";
import "../../src/styles/table.css";
import "../../src/styles/animations.css";
import { renderGameScreen } from "../../src/ui/table";
import type { ViewportSpec } from "./fixtures/viewports";

export interface MountedTable {
  root: HTMLElement;
  query: <T extends HTMLElement = HTMLElement>(selector: string) => T;
  queryAll: (selector: string) => HTMLElement[];
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

export async function setViewport(viewport: ViewportSpec): Promise<void> {
  await page.viewport(viewport.width, viewport.height);
  // Let media and container queries settle after the resize.
  await nextFrame();
  await nextFrame();
}

export async function mountTable(
  view: AppViewState,
  language: Language = "en",
): Promise<MountedTable> {
  await changeLanguageCustom(language);
  document.documentElement.classList.add("in-game");
  document.body.classList.add("in-game");
  document.body.innerHTML = `<div id="app"><div id="screen-root" class="screen-root"></div><div id="modal-root"></div><div id="alert-root"></div></div>`;
  const root = document.getElementById("screen-root");
  if (!root) throw new Error("screen-root missing");
  root.innerHTML = renderGameScreen(view);
  await document.fonts.ready;
  await nextFrame();
  await nextFrame();

  const query = <T extends HTMLElement = HTMLElement>(selector: string): T => {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`No element for selector ${selector}`);
    return element;
  };
  const queryAll = (selector: string): HTMLElement[] =>
    Array.from(root.querySelectorAll<HTMLElement>(selector));
  return { root, query, queryAll };
}

export function unmountTable(): void {
  document.body.innerHTML = "";
  document.documentElement.classList.remove("in-game");
  document.body.classList.remove("in-game");
}
