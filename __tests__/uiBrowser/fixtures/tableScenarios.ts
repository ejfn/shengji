/**
 * Mocked table states for browser UI tests.
 *
 * Every scenario is constructed directly. Nothing is dealt, no bots run, and no
 * game is looped until a state appears. Use these builders to reach states
 * that are awkward to hit in a live game (kitty swap as dealer, long plays from
 * every seat, a specific hand of ranks and jokers, ...).
 */
import type { AppViewState } from "../../../src/app/gameController";
import {
  Card,
  GamePhase,
  GameState,
  JokerType,
  PlayerId,
  Rank,
  Suit,
  Trick,
  TrumpInfo,
} from "../../../src/types";
import { initializeGame } from "../../../src/utils/gameInitialization";

export const DEFAULT_TRUMP: TrumpInfo = { trumpRank: Rank.Two, trumpSuit: Suit.Hearts };

/** Deterministic RNG so bot names (and therefore pill widths) are stable. */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const PLAYABLE_SUITS: Suit[] = [Suit.Spades, Suit.Hearts, Suit.Clubs, Suit.Diamonds];
const PLAYABLE_RANKS: Rank[] = Object.values(Rank).filter((rank) => rank !== Rank.None);

/**
 * Hands out unique cards from a fixed two-deck order, so scenarios can mix
 * explicit cards with filler without duplicating a card id.
 */
export class CardPool {
  private readonly used = new Set<string>();

  take(suit: Suit, rank: Rank): Card {
    for (const deckId of [0, 1] as const) {
      const card = Card.createCard(suit, rank, deckId);
      if (!this.used.has(card.id)) {
        this.used.add(card.id);
        return card;
      }
    }
    throw new Error(`No ${rank} of ${suit} left in pool`);
  }

  joker(type: JokerType): Card {
    for (const deckId of [0, 1] as const) {
      const card = Card.createJoker(type, deckId);
      if (!this.used.has(card.id)) {
        this.used.add(card.id);
        return card;
      }
    }
    throw new Error(`No ${type} joker left in pool`);
  }

  /** Consecutive cards of one suit starting at a rank (wraps past Ace). */
  run(suit: Suit, startRank: Rank, count: number): Card[] {
    const start = PLAYABLE_RANKS.indexOf(startRank);
    return Array.from({ length: count }, (_, offset) =>
      this.take(suit, PLAYABLE_RANKS[(start + offset) % PLAYABLE_RANKS.length]),
    );
  }

  /** Any unused non-joker cards, cycling through suits and ranks. */
  filler(count: number): Card[] {
    const cards: Card[] = [];
    for (const deckId of [0, 1] as const) {
      for (const suit of PLAYABLE_SUITS) {
        for (const rank of PLAYABLE_RANKS) {
          if (cards.length === count) return cards;
          const card = Card.createCard(suit, rank, deckId);
          if (this.used.has(card.id)) continue;
          this.used.add(card.id);
          cards.push(card);
        }
      }
    }
    if (cards.length < count) throw new Error(`Pool exhausted at ${cards.length} cards`);
    return cards;
  }
}

export interface TableStateOptions {
  phase: GamePhase;
  humanHand: Card[];
  /** Cards left in each bot hand (only the count is rendered). */
  botHandSize: number;
  currentPlayer: PlayerId;
  roundStarter: PlayerId;
  trick: Trick | null;
  trumpInfo: TrumpInfo;
  attackingPoints: number;
}

const PLAYER_ORDER: PlayerId[] = [PlayerId.Human, PlayerId.Bot1, PlayerId.Bot2, PlayerId.Bot3];

export function createTableState(options: TableStateOptions): GameState {
  const state = initializeGame(createSeededRng(22));
  state.gamePhase = options.phase;
  state.trumpInfo = options.trumpInfo;
  state.trumpDeclarationState = undefined;
  state.deck = [];
  state.currentTrick = options.trick;
  state.currentPlayerIndex = PLAYER_ORDER.indexOf(options.currentPlayer);
  state.roundStartingPlayerIndex = PLAYER_ORDER.indexOf(options.roundStarter);
  for (const team of state.teams) {
    if (!team.isDefending) team.points = options.attackingPoints;
  }
  for (const player of state.players) {
    player.hand = player.isHuman
      ? options.humanHand
      : Array.from({ length: options.botHandSize }, (_, index) =>
          Card.createCard(PLAYABLE_SUITS[index % PLAYABLE_SUITS.length], Rank.Three, 0),
        );
  }
  return state;
}

export function createViewState(
  gameState: GameState,
  overrides: Partial<AppViewState> = {},
): AppViewState {
  return {
    screen: "game",
    gameState,
    selectedCards: [],
    isProcessingPlay: false,
    waitingForAI: false,
    waitingPlayerId: null,
    showTrickResult: false,
    lastTrickWinnerId: null,
    lastTrickPoints: 0,
    lastCompletedTrick: null,
    showRoundComplete: false,
    roundResult: null,
    shouldShowOpportunities: false,
    dealingPaused: false,
    hasSavedGame: false,
    alert: null,
    kittyInteracted: false,
    ...overrides,
  };
}

/** A full 25-card hand with every rank, both jokers, and trump cards. */
export function createMixedHand(pool: CardPool, size: number): Card[] {
  const showcase = [
    pool.joker(JokerType.Big),
    pool.joker(JokerType.Small),
    pool.take(Suit.Hearts, Rank.Two),
    pool.take(Suit.Spades, Rank.Two),
    pool.take(Suit.Hearts, Rank.Ten),
    pool.take(Suit.Spades, Rank.Ten),
    pool.take(Suit.Clubs, Rank.Ten),
    pool.take(Suit.Diamonds, Rank.Ten),
    pool.take(Suit.Spades, Rank.Ace),
    pool.take(Suit.Spades, Rank.King),
    pool.take(Suit.Clubs, Rank.Queen),
    pool.take(Suit.Diamonds, Rank.Jack),
  ];
  return [...showcase, ...pool.filler(Math.max(0, size - showcase.length))].slice(0, size);
}

export enum SelectionKind {
  None = "none",
  ValidSingle = "validSingle",
  InvalidMixed = "invalidMixed",
}

/** Human leads a new trick with a full hand. */
export function humanLeadScenario(selection: SelectionKind, handSize = 25): AppViewState {
  const pool = new CardPool();
  const hand = createMixedHand(pool, handSize);
  const state = createTableState({
    phase: GamePhase.Playing,
    humanHand: hand,
    botHandSize: handSize,
    currentPlayer: PlayerId.Human,
    roundStarter: PlayerId.Human,
    trick: null,
    trumpInfo: DEFAULT_TRUMP,
    attackingPoints: 0,
  });
  const spadeAce = hand.find((card) => card.suit === Suit.Spades && card.rank === Rank.Ace);
  const clubQueen = hand.find((card) => card.suit === Suit.Clubs && card.rank === Rank.Queen);
  const selectedCards =
    selection === SelectionKind.ValidSingle && spadeAce
      ? [spadeAce]
      : selection === SelectionKind.InvalidMixed && spadeAce && clubQueen
        ? [spadeAce, clubQueen]
        : [];
  return createViewState(state, { selectedCards });
}

/** Human is the dealer and is swapping the kitty (25 + 8 cards in hand). */
export function kittySwapScenario(selectedCount: number, interacted: boolean): AppViewState {
  const pool = new CardPool();
  const hand = createMixedHand(pool, 33);
  const state = createTableState({
    phase: GamePhase.KittySwap,
    humanHand: hand,
    botHandSize: 25,
    currentPlayer: PlayerId.Human,
    roundStarter: PlayerId.Human,
    trick: null,
    trumpInfo: DEFAULT_TRUMP,
    attackingPoints: 0,
  });
  return createViewState(state, {
    selectedCards: hand.slice(hand.length - selectedCount),
    kittyInteracted: interacted,
  });
}

/**
 * A trick where every seat has played. `cardsPerPlay` of 4 or more makes every
 * play a long play. Bot3 leads, so the human plays last.
 */
export function fullTrickScenario(cardsPerPlay: number, winner: PlayerId): AppViewState {
  const pool = new CardPool();
  const playOrder: PlayerId[] = [PlayerId.Bot3, PlayerId.Bot2, PlayerId.Bot1, PlayerId.Human];
  const plays = playOrder.map((playerId, index) => ({
    playerId,
    cards: pool.run(PLAYABLE_SUITS[index], Rank.Three, cardsPerPlay),
  }));
  const handSize = 25 - cardsPerPlay;
  const state = createTableState({
    phase: GamePhase.Playing,
    humanHand: pool.filler(handSize),
    botHandSize: handSize,
    currentPlayer: PlayerId.Bot3,
    roundStarter: PlayerId.Bot3,
    trick: { plays, winningPlayerId: winner, points: 10 },
    trumpInfo: DEFAULT_TRUMP,
    attackingPoints: 35,
  });
  return createViewState(state);
}
