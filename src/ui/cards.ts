import { isTrump } from "../game/cardValue";
import { Card, JokerType, TrumpInfo } from "../types";
import { getSuitSymbol, isRedSuit } from "../utils/suitHelpers";

export interface CardRenderOptions {
  selected?: boolean;
  faceDown?: boolean;
  trumpInfo?: TrumpInfo;
  compact?: boolean;
  playable?: boolean;
}

export function renderCardBack(compact = false, stackIndex = 0): string {
  return `<div class="card card-back${compact ? " compact" : ""}" style="--stack:${stackIndex}" aria-hidden="true">
    <div class="card-back-pattern"><span>T</span></div>
  </div>`;
}

export function renderCard(card: Card, options: CardRenderOptions = {}): string {
  if (options.faceDown) return renderCardBack(options.compact);

  const trump = options.trumpInfo ? isTrump(card, options.trumpInfo) : false;
  const red = !card.joker && isRedSuit(card.suit);
  const rank = card.joker
    ? card.joker === JokerType.Big
      ? "BJ"
      : "SJ"
    : card.rank;
  const suit = getSuitSymbol(card.suit, card.joker);
  const classes = [
    "card",
    options.compact ? "compact" : "",
    options.selected ? "selected" : "",
    trump ? "trump" : "",
    red ? "red" : "black",
    card.joker ? "joker" : "",
    options.playable ? "playable" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return `<button type="button" class="${classes}" data-card-id="${card.id}" ${
    options.playable ? "" : "tabindex=\"-1\""
  }>
    <span class="card-rank">${rank}</span>
    <span class="card-suit">${suit}</span>
    <span class="card-rank bottom">${rank}</span>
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
