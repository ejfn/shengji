import { JokerType, Suit } from "../types";

const PATHS = {
  hearts:
    '<path transform="translate(0 -0.4)" d="M12 20.6S3.4 15.1 3.4 9.15C3.4 6.2 5.55 4.2 8.35 4.2c1.7 0 3.15.85 3.65 2.2.5-1.35 1.95-2.2 3.65-2.2 2.8 0 4.95 2 4.95 4.95 0 5.95-8.6 11.45-8.6 11.45z"/>',
  diamonds: '<path d="M12 2.4 21.2 12 12 21.6 2.8 12z"/>',
  clubs:
    '<g transform="translate(12 12.7) scale(1.26 1) translate(-12 -12)"><path d="M12 2.6c-2.05 0-3.7 1.62-3.7 3.62 0 .62.16 1.2.44 1.7C6.7 8.2 5.15 9.9 5.15 11.95c0 2.05 1.66 3.7 3.72 3.7 1.02 0 1.94-.43 2.58-1.12.12 1.78-.62 3.28-2.12 4.37h5.34c-1.5-1.09-2.24-2.59-2.12-4.37.64.69 1.56 1.12 2.58 1.12 2.06 0 3.72-1.65 3.72-3.7 0-2.05-1.55-3.75-3.59-4.03.28-.5.44-1.08.44-1.7 0-2-1.65-3.62-3.7-3.62z"/></g>',
  spades:
    '<path d="M12 2.8c-1.15 2.15-7.6 6.15-7.6 10.2 0 2.7 2.05 4.55 4.6 4.55 1.15 0 2.15-.45 2.85-1.2-.2 1.85-1.05 3.2-2.55 4.15h5.4c-1.5-.95-2.35-2.3-2.55-4.15.7.75 1.7 1.2 2.85 1.2 2.55 0 4.6-1.85 4.6-4.55 0-4.05-6.45-8.05-7.6-10.2z"/>',
  joker:
    '<g transform="translate(0 0.7)"><circle cx="12" cy="4" r="1.75"/><circle cx="2.7" cy="13.8" r="1.65"/><circle cx="21.3" cy="13.8" r="1.65"/><path d="M6.6 17C6.2 14.6 5.2 13.2 3.5 12.9 3.2 8.2 7 6.8 9.3 11.4 9.9 8.2 10.9 6.3 12 5.4c1.1.9 2.1 2.8 2.7 6 2.3-4.6 6.1-3.2 5.8 1.5-1.7.3-2.7 1.7-3.1 4.1Q12 15.8 6.6 17z"/><path d="M6.2 18.4Q12 17.2 17.8 18.4l.5 2Q12 19.2 5.7 20.4z"/></g>',
} as const;

function iconKey(suit: Suit, joker?: JokerType): keyof typeof PATHS {
  if (joker || suit === Suit.None) return "joker";
  if (suit === Suit.Hearts) return "hearts";
  if (suit === Suit.Diamonds) return "diamonds";
  if (suit === Suit.Clubs) return "clubs";
  return "spades";
}

export function renderSuitIcon(suit: Suit, joker?: JokerType): string {
  const key = iconKey(suit, joker);
  const jokerTone =
    joker === JokerType.Big
      ? " suit-joker-big"
      : joker === JokerType.Small
        ? " suit-joker-small"
        : "";
  return `<span class="suit-icon suit-${key}${jokerTone}" aria-hidden="true"><svg viewBox="0 0 24 24">${PATHS[key]}</svg></span>`;
}
