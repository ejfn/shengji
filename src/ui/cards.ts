import { isTrump } from "../game/cardValue";
import { Card, JokerType, TrumpInfo } from "../types";
import { isRedSuit } from "../utils/suitHelpers";
import { renderSuitIcon } from "./suits";

export interface CardRenderOptions {
  selected?: boolean;
  faceDown?: boolean;
  trumpInfo?: TrumpInfo;
  compact?: boolean;
  playable?: boolean;
  stackIndex?: number;
}

export function renderCardBack(compact = false, stackIndex = 0): string {
  return `<div class="card card-back${compact ? " compact" : ""}" style="--stack:${stackIndex}" aria-hidden="true">
    <div class="card-back-pattern">
      <span class="card-back-grid" aria-hidden="true">
        <i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>
      </span>
      <span>T</span>
    </div>
  </div>`;
}

export function renderCard(card: Card, options: CardRenderOptions = {}): string {
  if (options.faceDown) return renderCardBack(options.compact);

  const trump = options.trumpInfo ? isTrump(card, options.trumpInfo) : false;
  const red = card.joker ? card.joker === JokerType.Big : isRedSuit(card.suit);
  const rank = card.rank;
  const suit = renderSuitIcon(card.suit, card.joker);
  const jokerWord = `<span class="joker-word" aria-hidden="true"><i>J</i><i>O</i><i>K</i><i>E</i><i>R</i></span>`;
  const classes = [
    "card",
    options.compact ? "compact" : "",
    options.selected ? "selected" : "",
    trump ? "trump" : "",
    red ? "red" : "black",
    card.joker ? "joker" : "",
    card.joker === JokerType.Big ? "joker-big" : "",
    card.joker === JokerType.Small ? "joker-small" : "",
    options.playable ? "playable" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const stackStyle =
    options.stackIndex === undefined ? "" : ` style="--i:${options.stackIndex}"`;

  const face = card.joker
    ? `${jokerWord}
    <span class="card-suit">${suit}</span>
    <span class="joker-word bottom" aria-hidden="true"><i>J</i><i>O</i><i>K</i><i>E</i><i>R</i></span>`
    : `<span class="card-corner">
      <span class="card-rank">${rank}</span>
      <span class="card-suit-small">${suit}</span>
    </span>
    <span class="card-suit">${suit}</span>
    <span class="card-corner bottom">
      <span class="card-rank">${rank}</span>
      <span class="card-suit-small">${suit}</span>
    </span>`;

  return `<button type="button" class="${classes}" data-card-id="${card.id}"${stackStyle} ${
    options.playable ? "" : "tabindex=\"-1\""
  } aria-label="${card.joker ? (card.joker === JokerType.Big ? "Big Joker" : "Small Joker") : ""}">
    ${face}
  </button>`;
}

export function renderCardRow(
  cards: Card[],
  options: CardRenderOptions = {},
): string {
  return cards
    .map(
      (card, index) =>
        `<span class="played-card" style="--i:${index}">${renderCard(card, options)}</span>`,
    )
    .join("");
}
