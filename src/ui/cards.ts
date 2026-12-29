import { isTrump } from "../game/cardValue";
import { t } from "../locales";
import { Card, JokerType, TrumpInfo } from "../types";
import { isRedSuit } from "../utils/suitHelpers";
import { getSuitDisplayName } from "../utils/translationHelpers";
import { escapeHtml } from "./escape";
import { renderSuitIcon } from "./suits";

export interface CardRenderOptions {
  selected?: boolean;
  faceDown?: boolean;
  trumpInfo?: TrumpInfo;
  compact?: boolean;
  playable?: boolean;
  interactive?: boolean;
  stackIndex?: number;
}

function getCardLabel(card: Card): string {
  if (card.joker === JokerType.Big) return t("cards.bigJoker");
  if (card.joker === JokerType.Small) return t("cards.smallJoker");
  return t("cards.cardLabel", {
    rank: card.rank,
    suit: getSuitDisplayName(t, card.suit),
  });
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
  const label = escapeHtml(getCardLabel(card));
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
    <span class="card-corner bottom" aria-hidden="true">
      <span class="card-rank">${rank}</span>
      <span class="card-suit-small">${suit}</span>
    </span>`;

  if (options.interactive) {
    return `<button type="button" class="${classes}" data-card-id="${escapeHtml(card.id)}"${stackStyle}${
      options.playable ? "" : ' tabindex="-1"'
    } aria-pressed="${options.selected ? "true" : "false"}" aria-label="${label}">
      ${face}
    </button>`;
  }

  return `<div class="${classes}"${stackStyle} role="img" aria-label="${label}">
    ${face}
  </div>`;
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
