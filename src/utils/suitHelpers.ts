import { JokerType, Suit } from "../types";

/**
 * Get the color style for a suit (red for hearts/diamonds, black for clubs/spades)
 */
export const getSuitColorStyle = (suit: Suit): { color: string } => {
  return suit === Suit.Hearts || suit === Suit.Diamonds
    ? { color: "#D32F2F" }
    : { color: "#000000" };
};

export const isRedSuit = (suit: Suit): boolean =>
  suit === Suit.Hearts || suit === Suit.Diamonds;

/**
 * Get the symbol for a suit or joker
 */
export const getSuitSymbol = (suit: Suit, joker?: JokerType): string => {
  if (joker) {
    return "★";
  }

  switch (suit) {
    case Suit.Hearts:
      return "♥";
    case Suit.Diamonds:
      return "♦";
    case Suit.Clubs:
      return "♣";
    case Suit.Spades:
      return "♠";
    default:
      return "";
  }
};
