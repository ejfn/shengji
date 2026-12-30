/**
 * Hand, card face, and action button rendering checked by computed style and
 * measured layout. Covers states that are awkward to reach live: kitty swap as
 * dealer, enabled/disabled play buttons, every rank and both jokers.
 */
import { afterEach, describe, expect, it } from "vitest";
import { Rank } from "../../src/types";
import {
  humanLeadScenario,
  kittySwapScenario,
  SelectionKind,
} from "./fixtures/tableScenarios";
import { ALL_PHONES, DESKTOP, ViewportKind } from "./fixtures/viewports";
import {
  boxOf,
  contains,
  isInsideViewport,
  isTopmostAtCenter,
  parseRgb,
  PX_TOLERANCE,
} from "./layoutAssertions";
import { mountTable, setViewport, unmountTable } from "./mountTable";

const PLAY_RED = "rgb(198, 40, 40)";
const PLAY_RED_DISABLED = "rgb(141, 58, 58)";
const KITTY_GREEN = "rgb(46, 125, 50)";
const KITTY_GREEN_DISABLED = "rgb(79, 119, 82)";

/** Card sizes from the CSS custom properties in main.css / table.css. */
function expectedHandCardWidth(kind: ViewportKind): number {
  return kind === ViewportKind.Landscape ? 44 : 65;
}

afterEach(() => {
  unmountTable();
});

describe.each([...ALL_PHONES, DESKTOP])("hand and actions on $name ($width×$height)", (viewport) => {
  it("renders an enabled play button with a label that fits on one line", async () => {
    await setViewport(viewport);
    const table = await mountTable(humanLeadScenario(SelectionKind.ValidSingle));

    const button = table.query<HTMLButtonElement>('[data-action="play-cards"]');
    expect(button.disabled).toBe(false);
    const style = getComputedStyle(button);
    expect(style.backgroundColor).toBe(PLAY_RED);
    expect(style.color).toBe("rgb(255, 255, 255)");
    expect(style.whiteSpace === "nowrap" || button.scrollHeight <= button.clientHeight + 1).toBe(true);
    expect(button.scrollWidth).toBeLessThanOrEqual(button.clientWidth + 1);
    expect(isTopmostAtCenter(button)).toBe(true);
  });

  it("renders a disabled play button for an invalid selection", async () => {
    await setViewport(viewport);
    const table = await mountTable(humanLeadScenario(SelectionKind.InvalidMixed));

    const button = table.query<HTMLButtonElement>('[data-action="play-cards"]');
    expect(button.disabled).toBe(true);
    expect(getComputedStyle(button).backgroundColor).toBe(PLAY_RED_DISABLED);
    expect(getComputedStyle(button).opacity).toBe("1");
  });

  it("shows no action button until a card is selected", async () => {
    await setViewport(viewport);
    const table = await mountTable(humanLeadScenario(SelectionKind.None));

    expect(table.queryAll(".play-actions button")).toHaveLength(0);
    // The action row still reserves its height so the hand does not jump.
    expect(boxOf(table.query(".play-actions")).height).toBeGreaterThan(30);
  });

  it("shows the kitty swap button for the dealer, disabled until 8 cards are picked", async () => {
    await setViewport(viewport);
    let table = await mountTable(kittySwapScenario(3, true));
    let button = table.query<HTMLButtonElement>('[data-action="kitty-swap"]');
    expect(button.disabled).toBe(true);
    expect(getComputedStyle(button).backgroundColor).toBe(KITTY_GREEN_DISABLED);
    expect(button.textContent?.trim()).toBe("Select 5 more");

    unmountTable();
    table = await mountTable(kittySwapScenario(8, true));
    button = table.query<HTMLButtonElement>('[data-action="kitty-swap"]');
    expect(button.disabled).toBe(false);
    expect(getComputedStyle(button).backgroundColor).toBe(KITTY_GREEN);
    expect(button.scrollWidth).toBeLessThanOrEqual(button.clientWidth + 1);
    expect(isInsideViewport(boxOf(button))).toBe(true);
    expect(isTopmostAtCenter(button)).toBe(true);
  });

  it("keeps hand cards at full size and scrolls the 33-card kitty hand sideways", async () => {
    await setViewport(viewport);
    const table = await mountTable(kittySwapScenario(8, true));

    const hand = table.query(".human-hand");
    const cards = table.queryAll(".human-hand .card");
    expect(cards).toHaveLength(33);
    const width = expectedHandCardWidth(viewport.kind);
    for (const card of cards) {
      expect(Math.abs(boxOf(card).width - width)).toBeLessThanOrEqual(PX_TOLERANCE);
    }
    expect(getComputedStyle(hand).overflowX).toBe("auto");
    if (viewport.kind !== ViewportKind.Desktop) {
      expect(hand.scrollWidth).toBeGreaterThan(hand.clientWidth);
    }
    // Selected kitty cards lift but stay inside the hand strip.
    const handBox = boxOf(hand);
    for (const selected of table.queryAll(".human-hand .card.selected")) {
      const box = boxOf(selected);
      expect(box.top).toBeGreaterThanOrEqual(handBox.top - PX_TOLERANCE);
      expect(box.bottom).toBeLessThanOrEqual(handBox.bottom + PX_TOLERANCE);
    }
  });

  it("renders readable rank corners, including the two-digit 10", async () => {
    await setViewport(viewport);
    const table = await mountTable(humanLeadScenario(SelectionKind.None));

    const tens = table
      .queryAll(".human-hand .card:not(.joker)")
      .filter((card) => card.querySelector(".card-rank")?.textContent === Rank.Ten);
    expect(tens.length).toBeGreaterThan(0);
    for (const card of table.queryAll(".human-hand .card:not(.joker)")) {
      const rank = card.querySelector<HTMLElement>(".card-corner .card-rank");
      if (!rank) throw new Error("rank corner missing");
      const style = getComputedStyle(rank);
      expect(Number.parseFloat(style.fontSize)).toBeGreaterThanOrEqual(11);
      const cardBox = boxOf(card);
      const rankBox = boxOf(rank);
      expect(contains(cardBox, rankBox)).toBe(true);
      // The rank must sit in the exposed left strip of an overlapped card.
      expect(rankBox.right - cardBox.left).toBeLessThanOrEqual(
        cardBox.width - (Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--card-overlap")) || 0) + PX_TOLERANCE,
      );
      // "10" renders on a single line.
      expect(rankBox.height).toBeLessThan(Number.parseFloat(style.fontSize) * 1.8);
    }
  });

  it("colours suits and jokers, and shows the JOKER word on jokers", async () => {
    await setViewport(viewport);
    const table = await mountTable(humanLeadScenario(SelectionKind.None));

    const big = table.query(".human-hand .card.joker-big");
    const small = table.query(".human-hand .card.joker-small");
    for (const joker of [big, small]) {
      const word = joker.querySelector<HTMLElement>(".joker-word");
      if (!word) throw new Error("joker word missing");
      expect(word.textContent).toBe("JOKER");
      expect(getComputedStyle(word).display).not.toBe("none");
      expect(contains(boxOf(joker), boxOf(word))).toBe(true);
    }
    const [bigR, , bigB] = parseRgb(getComputedStyle(big).color);
    const [smallR] = parseRgb(getComputedStyle(small).color);
    expect(bigR).toBeGreaterThan(bigB);
    expect(smallR).toBeLessThan(bigR);

    const red = parseRgb(getComputedStyle(table.query(".human-hand .card.red:not(.joker) .card-rank")).color);
    const black = parseRgb(getComputedStyle(table.query(".human-hand .card.black:not(.joker) .card-rank")).color);
    expect(red[0]).toBeGreaterThan(red[2] + 60);
    expect(black[0]).toBeLessThan(red[0]);
  });
});
