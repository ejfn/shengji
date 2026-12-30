/**
 * Table layout rules from docs/table_layout.md, checked on mocked plays across
 * the phone viewport matrix.
 */
import { afterEach, describe, expect, it } from "vitest";
import { PlayerId } from "../../src/types";
import { fullTrickScenario, humanLeadScenario, SelectionKind } from "./fixtures/tableScenarios";
import {
  ALL_VIEWPORTS,
  isPortraitKind,
  LANDSCAPE_PHONES,
  PORTRAIT_PHONES,
  SHORT_PORTRAIT_PHONES,
  ViewportKind,
} from "./fixtures/viewports";
import {
  type Box,
  boxOf,
  cardsBoxOf,
  contains,
  isInsideViewport,
  isTopmostAtCenter,
  overlaps,
  PX_TOLERANCE,
} from "./layoutAssertions";
import { mountTable, setViewport, unmountTable } from "./mountTable";

const LONG_PLAY = 6;
const SHORT_PLAY = 2;
const SEAT_POSITIONS = ["top", "left", "right", "bottom"];

function fmt(box: Box): string {
  return `[${[box.left, box.top, box.right, box.bottom].map((n) => Math.round(n)).join(",")}]`;
}

/** Scrolls the sideways-scrolling hand so a card is in view, as a user would. */
function revealInHand(hand: HTMLElement, card: HTMLElement): void {
  const handBox = boxOf(hand);
  const cardBox = boxOf(card);
  if (cardBox.right > handBox.right) hand.scrollLeft += cardBox.right - handBox.right + 8;
  if (cardBox.left < handBox.left) hand.scrollLeft -= handBox.left - cardBox.left + 8;
}

afterEach(() => {
  unmountTable();
});

describe.each(ALL_VIEWPORTS)("table on $name ($width×$height)", (viewport) => {
  it("fits on one screen without page scroll, in header → status → table → hand → action order", async () => {
    await setViewport(viewport);
    const table = await mountTable(humanLeadScenario(SelectionKind.ValidSingle));

    const scroller = document.scrollingElement ?? document.documentElement;
    expect(scroller.scrollHeight).toBeLessThanOrEqual(window.innerHeight + PX_TOLERANCE);
    expect(scroller.scrollWidth).toBeLessThanOrEqual(window.innerWidth + PX_TOLERANCE);

    const header = boxOf(table.query(".top-bar"));
    const status = boxOf(table.query(".status-bar"));
    const felt = boxOf(table.query(".table"));
    const hand = boxOf(table.query(".human-hand"));
    const action = boxOf(table.query(".play-actions"));
    expect(header.bottom).toBeLessThanOrEqual(status.top + PX_TOLERANCE);
    expect(status.bottom).toBeLessThanOrEqual(felt.top + PX_TOLERANCE);
    expect(felt.top).toBeLessThan(hand.top);
    expect(hand.bottom).toBeLessThanOrEqual(action.top + PX_TOLERANCE);
  });

  it("keeps the hand, the lifted selected card and the play button fully visible", async () => {
    await setViewport(viewport);
    const table = await mountTable(humanLeadScenario(SelectionKind.ValidSingle));

    const handElement = table.query(".human-hand");
    const selectedElement = table.query(".human-hand .card.selected");
    revealInHand(handElement, selectedElement);
    const hand = boxOf(handElement);
    const selected = boxOf(selectedElement);
    const actions = boxOf(table.query(".play-actions"));
    const button = table.query(".play-actions .btn.play");
    expect(isInsideViewport(hand), `hand ${fmt(hand)}`).toBe(true);
    expect(isInsideViewport(actions), `actions ${fmt(actions)}`).toBe(true);
    expect(isInsideViewport(boxOf(button)), `button ${fmt(boxOf(button))}`).toBe(true);
    expect(contains(hand, selected), `selected ${fmt(selected)} in ${fmt(hand)}`).toBe(true);
    expect(isTopmostAtCenter(button), "play button is covered").toBe(true);
  });

  it("keeps long plays inside the table and clear of the side face-down stacks", async () => {
    await setViewport(viewport);
    const table = await mountTable(fullTrickScenario(LONG_PLAY, PlayerId.Bot1));

    const felt = boxOf(table.query(".table"));
    const left = cardsBoxOf(table.query(".played.left"));
    const right = cardsBoxOf(table.query(".played.right"));
    for (const position of SEAT_POSITIONS) {
      const pile = cardsBoxOf(table.query(`.played.${position}`));
      expect(contains(felt, pile), `${position} ${fmt(pile)}`).toBe(true);
    }
    const leftStack = boxOf(table.query(".bot-hand.left"));
    const rightStack = boxOf(table.query(".bot-hand.right"));
    expect(overlaps(left, leftStack), `left ${fmt(left)} vs ${fmt(leftStack)}`).toBe(false);
    expect(overlaps(right, rightStack), `right ${fmt(right)} vs ${fmt(rightStack)}`).toBe(false);
  });

  it("keeps the top player's ranks and name pill visible above the other plays", async () => {
    await setViewport(viewport);
    const table = await mountTable(fullTrickScenario(LONG_PLAY, PlayerId.Bot1));

    // Long plays stack with overlap by design; the top play must still show
    // the rank corner of every card, and nothing may sit on the name pill.
    const covering = ["left", "right", "bottom"].map((position) =>
      cardsBoxOf(table.query(`.played.${position}`)),
    );
    for (const corner of table.queryAll(".played.top .card-corner:not(.bottom)")) {
      const box = boxOf(corner);
      for (const pile of covering) {
        expect(overlaps(box, pile), `top rank ${fmt(box)} vs ${fmt(pile)}`).toBe(false);
      }
    }
    const pill = boxOf(table.query(".seat.top .player-label"));
    for (const position of SEAT_POSITIONS) {
      const pile = cardsBoxOf(table.query(`.played.${position}`));
      expect(overlaps(pill, pile), `top pill vs ${position} ${fmt(pile)}`).toBe(false);
    }
  });

  it("keeps the hand and play action uncovered by played cards", async () => {
    await setViewport(viewport);
    const table = await mountTable(fullTrickScenario(LONG_PLAY, PlayerId.Human));

    // The play area has pointer-events: none, so check painted geometry.
    const hand = boxOf(table.query(".human-hand"));
    const actions = boxOf(table.query(".play-actions"));
    for (const position of SEAT_POSITIONS) {
      const pile = cardsBoxOf(table.query(`.played.${position}`));
      expect(overlaps(pile, hand), `${position} ${fmt(pile)} vs hand ${fmt(hand)}`).toBe(false);
      expect(overlaps(pile, actions), `${position} ${fmt(pile)} vs actions`).toBe(false);
    }
    expect(isInsideViewport(hand), `hand ${fmt(hand)}`).toBe(true);
    expect(isInsideViewport(actions), `actions ${fmt(actions)}`).toBe(true);
  });

  it("marks the winning play", async () => {
    await setViewport(viewport);
    const table = await mountTable(fullTrickScenario(SHORT_PLAY, PlayerId.Bot2));

    const winner = table.query(".played.top");
    expect(winner.classList.contains("winning")).toBe(true);
    const style = getComputedStyle(winner.querySelector(".card") ?? winner);
    expect(style.outlineStyle).toBe("solid");
    expect(style.outlineColor).toBe("rgb(255, 193, 7)");
    const loser = getComputedStyle(table.query(".played.left .card"));
    expect(loser.outlineStyle).toBe("none");
  });

  if (isPortraitKind(viewport.kind) || viewport.kind === ViewportKind.Desktop) {
    it("keeps short plays at each seat's usual place", async () => {
      await setViewport(viewport);
      const table = await mountTable(fullTrickScenario(SHORT_PLAY, PlayerId.Bot3));

      const area = boxOf(table.query(".play-area"));
      const top = cardsBoxOf(table.query(".played.top"));
      const left = cardsBoxOf(table.query(".played.left"));
      const right = cardsBoxOf(table.query(".played.right"));
      const bottom = cardsBoxOf(table.query(".played.bottom"));
      // Top and bottom are centred horizontally; left and right share the middle height.
      expect(Math.abs(top.centerX - area.centerX)).toBeLessThanOrEqual(PX_TOLERANCE);
      expect(Math.abs(bottom.centerX - area.centerX)).toBeLessThanOrEqual(PX_TOLERANCE);
      expect(Math.abs(left.centerY - right.centerY)).toBeLessThanOrEqual(PX_TOLERANCE);
      expect(top.centerY).toBeLessThan(left.centerY);
      expect(bottom.centerY).toBeGreaterThan(right.centerY);
      expect(left.centerX).toBeLessThan(area.centerX);
      expect(right.centerX).toBeGreaterThan(area.centerX);
    });
  }
});

describe.each(PORTRAIT_PHONES.concat(SHORT_PORTRAIT_PHONES))(
  "four long plays on $name ($width×$height)",
  (viewport) => {
    it("stacks top → left → right → human on four evenly spaced heights", async () => {
      await setViewport(viewport);
      const table = await mountTable(fullTrickScenario(LONG_PLAY, PlayerId.Bot1));

      const order = ["top", "left", "right", "bottom"].map((position) =>
        cardsBoxOf(table.query(`.played.${position}`)),
      );
      const gaps = order.slice(1).map((box, index) => box.top - order[index].top);
      for (const gap of gaps) expect(gap).toBeGreaterThan(0);
      const spread = Math.max(...gaps) - Math.min(...gaps);
      expect(spread).toBeLessThanOrEqual(2);

      const area = boxOf(table.query(".play-area"));
      expect(Math.abs(order[3].centerX - area.centerX)).toBeLessThanOrEqual(PX_TOLERANCE);
    });
  },
);

describe.each(PORTRAIT_PHONES)("tall portrait $name ($width×$height)", (viewport) => {
  it("keeps the human play above the human name pill", async () => {
    await setViewport(viewport);
    const table = await mountTable(fullTrickScenario(LONG_PLAY, PlayerId.Bot1));

    const humanPlay = cardsBoxOf(table.query(".played.bottom"));
    const pill = boxOf(table.query(".seat.bottom .player-label"));
    expect(humanPlay.bottom).toBeLessThanOrEqual(pill.top + PX_TOLERANCE);
  });
});

describe.each(LANDSCAPE_PHONES)("landscape $name ($width×$height)", (viewport) => {
  it("puts the four plays in one row: left, top, human, right", async () => {
    await setViewport(viewport);
    const table = await mountTable(fullTrickScenario(LONG_PLAY, PlayerId.Bot1));

    const row = ["left", "top", "bottom", "right"].map((position) =>
      cardsBoxOf(table.query(`.played.${position}`)),
    );
    for (const box of row.slice(1)) {
      expect(Math.abs(box.centerY - row[0].centerY)).toBeLessThanOrEqual(PX_TOLERANCE);
    }
    for (let index = 1; index < row.length; index++) {
      expect(row[index].centerX).toBeGreaterThan(row[index - 1].centerX);
    }
  });

  it("keeps the hand visible under the table", async () => {
    await setViewport(viewport);
    const table = await mountTable(fullTrickScenario(LONG_PLAY, PlayerId.Bot1));

    const hand = boxOf(table.query(".human-hand"));
    const middle = boxOf(table.query(".middle-row"));
    expect(hand.top).toBeGreaterThanOrEqual(middle.bottom - PX_TOLERANCE);
    expect(isInsideViewport(hand)).toBe(true);
  });
});
