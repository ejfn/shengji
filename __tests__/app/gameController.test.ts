import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GameController } from "../../src/app/gameController";
import * as aiLogic from "../../src/ai/aiLogic";
import * as playProcessing from "../../src/game/playProcessing";
import {
  Card,
  DeclarationType,
  GamePhase,
  GameState,
  PlayerId,
  Rank,
  Suit,
  TeamId,
} from "../../src/types";
import { initializeGame } from "../../src/utils/gameInitialization";
import {
  ROUND_COMPLETE_BUFFER,
  STATE_UPDATE_SYNC_DELAY,
  TRICK_RESULT_DISPLAY_TIME,
} from "../../src/utils/gameTimings";
import { saveGameState } from "../../src/utils/gameStatePersistence";

function makeSavedPayload(
  gameState: GameState,
  overrides: { timestamp?: number; gamePhase?: GamePhase } = {},
): string {
  const phase = overrides.gamePhase ?? gameState.gamePhase;
  const stateCopy: GameState = { ...gameState, gamePhase: phase };
  return JSON.stringify({
    gameState: stateCopy,
    timestamp: overrides.timestamp ?? Date.now(),
    version: 1,
    gameId: "test_save",
    isComplete: phase === GamePhase.GameOver,
    metadata: {
      roundNumber: stateCopy.roundNumber,
      gamePhase: phase,
      playerCount: stateCopy.players.length,
    },
  });
}

describe("GameController", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("validates saved state metadata in refreshSaveFlag", async () => {
    const controller = new GameController();
    const state = initializeGame();
    state.gamePhase = GamePhase.Playing;

    localStorage.setItem("tractor_current_game", "corrupt json {");
    await controller.refreshSaveFlag();
    expect(controller.hasSavedGame).toBe(false);

    const expiredTs = Date.now() - 8 * 24 * 60 * 60 * 1000;
    localStorage.setItem(
      "tractor_current_game",
      makeSavedPayload(state, { timestamp: expiredTs }),
    );
    await controller.refreshSaveFlag();
    expect(controller.hasSavedGame).toBe(false);

    localStorage.setItem(
      "tractor_current_game",
      makeSavedPayload(state, { gamePhase: GamePhase.GameOver }),
    );
    await controller.refreshSaveFlag();
    expect(controller.hasSavedGame).toBe(false);

    await saveGameState(state);
    await controller.refreshSaveFlag();
    expect(controller.hasSavedGame).toBe(true);
  });

  it("deduplicates double-clicked continue/declaration timers and cancels them on startNewGame", async () => {
    const controller = new GameController();
    const state = initializeGame();
    const human = state.players.find((p) => p.isHuman)!;
    const trumpCard = Card.createCard(Suit.Hearts, state.trumpInfo.trumpRank, 0);
    human.hand = [trumpCard];
    state.gamePhase = GamePhase.Dealing;
    state.dealingState = {
      isActive: true,
      currentDealingPlayerIndex: 0,
      startingDealingPlayerIndex: 0,
      cardsDealt: 1,
      totalCardsToDeal: 100,
      nextCardIndex: 1,
      paused: true,
      pauseReason: "trump_declaration",
    };

    controller.screen = "game";
    controller.gameState = state;

    const spyContinue = vi.spyOn(controller, "handleContinueDealing");
    controller.handleContinueDealing();
    controller.handleContinueDealing();
    expect(spyContinue).toHaveBeenCalledTimes(2);

    controller.handleHumanDeclaration({
      type: DeclarationType.Single,
      suit: Suit.Hearts,
      cards: [trumpCard],
      canOverride: false,
      description: "Single Hearts",
    });

    // Starting a new game cancels the pending resumeDealingTimer from the old game.
    await controller.startNewGame();
    expect(controller.gameState?.gamePhase).toBe(GamePhase.Dealing);
    expect(controller.gameState?.trumpDeclarationState?.currentDeclaration).toBeUndefined();
  });

  it("ignores stale async AI move responses after starting a new game", async () => {
    const controller = new GameController();
    const state = initializeGame();
    state.gamePhase = GamePhase.Playing;
    state.currentPlayerIndex = state.players.findIndex((p) => p.id === PlayerId.Bot1);
    const bot1Card = Card.createCard(Suit.Spades, Rank.Ace, 0);
    state.players[state.currentPlayerIndex].hand = [bot1Card];

    let resolveAI!: (value: { cards: Card[]; error?: string }) => void;
    const pendingAI = new Promise<{ cards: Card[]; error?: string }>((resolve) => {
      resolveAI = resolve;
    });

    vi.spyOn(playProcessing, "getAIMoveWithErrorHandlingAsync").mockReturnValue(
      pendingAI,
    );

    localStorage.setItem("tractor_current_game", makeSavedPayload(state));
    await controller.loadSavedGame();

    await vi.advanceTimersByTimeAsync(700);
    expect(controller.waitingForAI).toBe(true);

    const oldGameState = controller.gameState;
    await controller.startNewGame();
    const newGameState = controller.gameState;
    expect(newGameState).not.toBe(oldGameState);

    resolveAI({ cards: [bot1Card] });
    await Promise.resolve();
    await Promise.resolve();

    expect(controller.gameState?.currentTrick).toBeNull();
    expect(controller.alert).toBeNull();
  });

  it("ignores stale AI kitty swap rejections after starting a new game", async () => {
    const controller = new GameController();
    const state = initializeGame();
    state.gamePhase = GamePhase.KittySwap;
    state.currentPlayerIndex = state.players.findIndex((p) => p.id === PlayerId.Bot1);
    const bot1 = state.players[state.currentPlayerIndex];
    bot1.hand = Array.from({ length: 8 }, (_, idx) =>
      Card.createCard(Suit.Clubs, Rank.Two, idx === 0 ? 0 : 1),
    );

    let rejectSwap!: (err: Error) => void;
    vi.spyOn(aiLogic, "getAIKittySwapAsync").mockReturnValue(
      new Promise<Card[]>((_, reject) => {
        rejectSwap = reject;
      }),
    );

    localStorage.setItem("tractor_current_game", makeSavedPayload(state));
    await controller.loadSavedGame();
    await vi.advanceTimersByTimeAsync(1100);

    await controller.startNewGame();
    rejectSwap(new Error("old kitty failure"));
    await Promise.resolve();
    await Promise.resolve();

    expect(controller.alert).toBeNull();
  });

  it("gates human kitty swap on kittyInteracted and succeeds once interacted with 8 cards", () => {
    const controller = new GameController();
    const state = initializeGame();
    state.gamePhase = GamePhase.KittySwap;
    const humanIndex = state.players.findIndex((p) => p.isHuman);
    state.currentPlayerIndex = humanIndex;
    const human = state.players[humanIndex];
    human.hand = state.deck.slice(0, 33);
    const kittyCards = human.hand.slice(25, 33);
    state.kittyCards = [];

    controller.screen = "game";
    controller.gameState = state;
    controller.selectedCards = [...kittyCards];
    controller.kittyInteracted = false;

    // Ignored until user interacts.
    controller.handleKittySwap();
    expect(controller.gameState.gamePhase).toBe(GamePhase.KittySwap);

    // Toggle one card off and back on to mark interaction.
    controller.handleCardSelect(kittyCards[0]);
    expect(controller.kittyInteracted).toBe(true);
    expect(controller.selectedCards).toHaveLength(7);

    controller.handleCardSelect(kittyCards[0]);
    expect(controller.selectedCards).toHaveLength(8);

    controller.handleKittySwap();
    expect(controller.gameState.gamePhase).toBe(GamePhase.Playing);
    expect(controller.gameState.kittyCards).toHaveLength(8);
    expect(controller.selectedCards).toHaveLength(0);
    expect(controller.kittyInteracted).toBe(false);
  });

  it("sets and clears lastTrickWinnerId as PlayerId | null and cancels roundEndTimer on startNewGame", async () => {
    const controller = new GameController();
    const state = initializeGame();
    state.gamePhase = GamePhase.Playing;
    const humanIndex = state.players.findIndex((p) => p.isHuman);
    state.currentPlayerIndex = humanIndex;
    const leadCard = Card.createCard(Suit.Spades, Rank.Ace, 0);
    state.players.forEach((p) => {
      p.hand = p.isHuman ? [leadCard] : [];
    });
    const completedTrick = {
      plays: [
        { playerId: PlayerId.Bot2, cards: [Card.createCard(Suit.Spades, Rank.King, 0)] },
        { playerId: PlayerId.Bot3, cards: [Card.createCard(Suit.Spades, Rank.Queen, 0)] },
        { playerId: PlayerId.Bot1, cards: [Card.createCard(Suit.Spades, Rank.Jack, 0)] },
        { playerId: PlayerId.Human, cards: [leadCard] },
      ],
      winningPlayerId: PlayerId.Human,
      points: 0,
    };
    const nextState: GameState = {
      ...state,
      players: state.players.map((p) => ({ ...p, hand: [] })),
      currentTrick: completedTrick,
      teams: [
        { id: TeamId.A, currentRank: Rank.Two, points: 0, isDefending: true },
        { id: TeamId.B, currentRank: Rank.Two, points: 0, isDefending: false },
      ],
    };

    vi.spyOn(playProcessing, "validatePlay").mockReturnValue(true);
    vi.spyOn(playProcessing, "processPlay").mockReturnValue({
      newState: nextState,
      trickComplete: true,
      trickWinnerId: PlayerId.Human,
      completedTrick,
      isValid: true,
    });

    controller.screen = "game";
    controller.gameState = state;
    controller.selectedCards = [leadCard];
    expect(controller.lastTrickWinnerId).toBeNull();

    controller.handlePlay();
    await vi.advanceTimersByTimeAsync(300);

    expect(controller.showTrickResult).toBe(true);
    expect(controller.lastTrickWinnerId).toBe(PlayerId.Human);
    expect(controller.gameState?.gamePhase).toBe(GamePhase.RoundEnd);

    // Start a new game before roundEndTimer fires; modal must never appear for the old round.
    await controller.startNewGame();
    await vi.advanceTimersByTimeAsync(
      TRICK_RESULT_DISPLAY_TIME + ROUND_COMPLETE_BUFFER + STATE_UPDATE_SYNC_DELAY + 100,
    );
    expect(controller.showRoundComplete).toBe(false);
    expect(controller.lastTrickWinnerId).toBeNull();
    expect(controller.gameState?.gamePhase).toBe(GamePhase.Dealing);
  });
});
