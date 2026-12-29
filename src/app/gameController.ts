import { getAIKittySwapAsync } from "../ai/aiLogic";
import { getAITrumpDeclaration } from "../ai/aiLogic";
import { subscribeToLLMNotifications } from "../ai/llm/llmAIStrategy";
import {
  dealNextCard,
  finalizeTrumpDeclaration,
  getPlayerDeclarationOptions,
  isDealingComplete,
  makeTrumpDeclaration,
} from "../game/dealingAndDeclaration";
import { endRound, prepareNextRound } from "../game/gameRoundManager";
import { putbackKittyCards, validateKittySwap } from "../game/kittyManager";
import {
  clearCompletedTrick,
  getAIMoveWithErrorHandlingAsync,
  processPlay,
  validatePlay,
} from "../game/playProcessing";
import {
  Card,
  DeclarationOpportunity,
  GamePhase,
  GameState,
  PlayerId,
  RoundResult,
  Trick,
} from "../types";
import { getAutoSelectedCards } from "../utils/cardAutoSelection";
import { sortCards } from "../utils/cardSorting";
import { initializeGame } from "../utils/gameInitialization";
import { gameLogger } from "../utils/gameLogger";
import {
  clearSavedGameState,
  getSavedGameMetadata,
  loadGameState,
  saveGameState,
} from "../utils/gameStatePersistence";
import {
  AI_KITTY_SWAP_DELAY,
  AI_MOVE_DELAY,
  CARD_SELECTION_DELAY,
  DEALING_SPEED,
  ROUND_COMPLETE_BUFFER,
  STATE_UPDATE_SYNC_DELAY,
  TRICK_RESULT_DISPLAY_TIME,
} from "../utils/gameTimings";
import { t } from "../locales";

export type Screen = "start" | "game";

export interface AppViewState {
  screen: Screen;
  gameState: GameState | null;
  selectedCards: Card[];
  isProcessingPlay: boolean;
  waitingForAI: boolean;
  waitingPlayerId: PlayerId | null;
  showTrickResult: boolean;
  lastTrickWinnerId: PlayerId | null;
  lastTrickPoints: number;
  lastCompletedTrick: Trick | null;
  showRoundComplete: boolean;
  roundResult: RoundResult | null;
  shouldShowOpportunities: boolean;
  dealingPaused: boolean;
  hasSavedGame: boolean;
  alert: string | null;
  kittyInteracted: boolean;
}

type Listener = () => void;

export class GameController {
  private listeners = new Set<Listener>();
  private dealingTimer: ReturnType<typeof setTimeout> | null = null;
  private aiTimer: ReturnType<typeof setTimeout> | null = null;
  private trickTimer: ReturnType<typeof setTimeout> | null = null;
  private playTimer: ReturnType<typeof setTimeout> | null = null;
  private roundEndTimer: ReturnType<typeof setTimeout> | null = null;
  private resumeDealingTimer: ReturnType<typeof setTimeout> | null = null;
  private sessionId = 0;
  private lastAiTurnKey = "";
  private pendingRoundState: GameState | null = null;
  private previousPhase: GamePhase | null = null;
  private opportunityHash = "";

  screen: Screen = "start";
  gameState: GameState | null = null;
  selectedCards: Card[] = [];
  isProcessingPlay = false;
  waitingForAI = false;
  waitingPlayerId: PlayerId | null = null;
  showTrickResult = false;
  lastTrickWinnerId: PlayerId | null = null;
  lastTrickPoints = 0;
  lastCompletedTrick: Trick | null = null;
  showRoundComplete = false;
  roundResult: RoundResult | null = null;
  shouldShowOpportunities = false;
  dealingPaused = false;
  hasSavedGame = false;
  alert: string | null = null;
  kittyInteracted = false;

  constructor() {
    subscribeToLLMNotifications((event) => {
      if (event.kind === "auto_disabled") {
        this.alert = t("llm.autoDisabledWarning", {
          ns: "game",
          model: event.model,
          count: event.consecutiveFailures,
        });
        this.emit();
      }
    });
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getViewState(): AppViewState {
    return {
      screen: this.screen,
      gameState: this.gameState,
      selectedCards: this.selectedCards,
      isProcessingPlay: this.isProcessingPlay,
      waitingForAI: this.waitingForAI,
      waitingPlayerId: this.waitingPlayerId,
      showTrickResult: this.showTrickResult,
      lastTrickWinnerId: this.lastTrickWinnerId,
      lastTrickPoints: this.lastTrickPoints,
      lastCompletedTrick: this.lastCompletedTrick,
      showRoundComplete: this.showRoundComplete,
      roundResult: this.roundResult,
      shouldShowOpportunities: this.shouldShowOpportunities,
      dealingPaused: this.dealingPaused,
      hasSavedGame: this.hasSavedGame,
      alert: this.alert,
      kittyInteracted: this.kittyInteracted,
    };
  }

  async refreshSaveFlag(): Promise<void> {
    const metadata = await getSavedGameMetadata();
    this.hasSavedGame =
      metadata !== null && metadata.gamePhase !== GamePhase.GameOver;
    this.emit();
  }

  async persistNow(): Promise<void> {
    if (!this.gameState || this.gameState.gamePhase === GamePhase.GameOver) return;
    const result = await saveGameState(this.gameState);
    if (result.success) this.hasSavedGame = true;
  }

  async startNewGame(): Promise<void> {
    this.sessionId++;
    this.stopTimers();
    await clearSavedGameState();
    this.resetTransient();
    this.screen = "game";
    this.gameState = initializeGame();
    this.hasSavedGame = false;
    this.emit();
    this.afterStateChange();
  }

  async loadSavedGame(): Promise<boolean> {
    const result = await loadGameState();
    if (!result.success || !result.gameState) {
      this.alert = result.error || "No saved game found";
      this.emit();
      return false;
    }

    this.sessionId++;
    const session = this.sessionId;
    this.stopTimers();
    this.resetTransient();
    this.screen = "game";
    const restored = result.gameState;

    if (restored.currentTrick && restored.currentTrick.plays.length === 4) {
      this.beginTrickResult(restored.currentTrick);
      restored.currentTrick = null;
    }

    const allPlayersEmpty = restored.players.every((p) => p.hand.length === 0);
    if (allPlayersEmpty && restored.gamePhase === GamePhase.Playing) {
      restored.gamePhase = GamePhase.RoundEnd;
    }

    this.gameState = restored;
    this.emit();

    if (restored.gamePhase === GamePhase.RoundEnd) {
      if (this.roundEndTimer) clearTimeout(this.roundEndTimer);
      this.roundEndTimer = setTimeout(() => {
        this.roundEndTimer = null;
        if (session === this.sessionId && this.gameState) {
          this.finishRound(this.gameState);
        }
      }, TRICK_RESULT_DISPLAY_TIME + ROUND_COMPLETE_BUFFER);
    } else {
      this.afterStateChange();
    }
    return true;
  }

  dismissAlert(): void {
    this.alert = null;
    this.emit();
  }

  handleCardSelect(card: Card): void {
    if (!this.gameState) return;
    const currentPlayer = this.gameState.players[this.gameState.currentPlayerIndex];
    if (
      this.gameState.gamePhase !== GamePhase.Playing &&
      this.gameState.gamePhase !== GamePhase.KittySwap
    ) {
      return;
    }
    if (!currentPlayer.isHuman) return;
    if (this.showTrickResult || this.lastCompletedTrick) {
      if (this.gameState.gamePhase !== GamePhase.KittySwap) return;
    }

    if (this.gameState.gamePhase === GamePhase.KittySwap) {
      this.kittyInteracted = true;
      const isSelected = this.selectedCards.some((selected) => selected.id === card.id);
      if (isSelected) {
        this.selectedCards = this.selectedCards.filter(
          (selected) => selected.id !== card.id,
        );
      } else if (this.selectedCards.length < 8) {
        this.selectedCards = [...this.selectedCards, card];
      }
      this.emit();
      return;
    }

    const isLeading =
      !this.gameState.currentTrick || this.gameState.currentTrick.plays.length === 0;
    const leadingCards = this.gameState.currentTrick?.plays[0]?.cards;
    this.selectedCards = getAutoSelectedCards(
      card,
      currentPlayer.hand,
      this.selectedCards,
      isLeading,
      leadingCards,
      this.gameState.trumpInfo,
    );
    this.emit();
  }

  handlePlay(): void {
    if (!this.gameState || this.selectedCards.length === 0 || this.isProcessingPlay) {
      return;
    }
    if (!validatePlay(this.gameState, this.selectedCards)) {
      gameLogger.warn("invalid_play", { selectedCards: this.selectedCards.length });
      return;
    }

    this.isProcessingPlay = true;
    const cardsToPlay = sortCards([...this.selectedCards], this.gameState.trumpInfo);
    this.emit();
    this.playTimer = setTimeout(() => {
      this.selectedCards = [];
      this.processCards(cardsToPlay);
      this.isProcessingPlay = false;
      this.emit();
    }, CARD_SELECTION_DELAY);
  }

  handleKittySwap(): void {
    if (!this.gameState || this.gameState.gamePhase !== GamePhase.KittySwap) return;
    if (!validateKittySwap(this.selectedCards) || !this.kittyInteracted) return;
    const currentPlayer = this.gameState.players[this.gameState.currentPlayerIndex];
    if (!currentPlayer.isHuman) return;
    this.gameState = putbackKittyCards(
      this.gameState,
      this.selectedCards,
      currentPlayer.id,
    );
    this.selectedCards = [];
    this.kittyInteracted = false;
    this.emit();
    this.afterStateChange();
  }

  handleHumanDeclaration(declaration: DeclarationOpportunity): void {
    if (!this.gameState || this.gameState.gamePhase !== GamePhase.Dealing) return;
    const session = this.sessionId;
    this.shouldShowOpportunities = false;
    this.opportunityHash = "";
    this.gameState = makeTrumpDeclaration(this.gameState, PlayerId.Human, {
      rank: this.gameState.trumpInfo.trumpRank,
      suit: declaration.suit,
      type: declaration.type,
      cards: declaration.cards,
    });
    this.emit();
    if (this.resumeDealingTimer) clearTimeout(this.resumeDealingTimer);
    this.resumeDealingTimer = setTimeout(() => {
      this.resumeDealingTimer = null;
      if (session === this.sessionId) this.resumeDealing();
    }, 500);
  }

  handleContinueDealing(): void {
    if (!this.gameState || this.gameState.gamePhase !== GamePhase.Dealing) return;
    const session = this.sessionId;
    this.shouldShowOpportunities = false;
    this.emit();
    if (this.resumeDealingTimer) clearTimeout(this.resumeDealingTimer);
    this.resumeDealingTimer = setTimeout(() => {
      this.resumeDealingTimer = null;
      if (session === this.sessionId) this.resumeDealing();
    }, 250);
  }

  handlePauseDealing(): void {
    if (!this.gameState || this.gameState.gamePhase !== GamePhase.Dealing) return;
    this.pauseDealing();
    this.emit();
  }

  handleNextRound(): void {
    this.showRoundComplete = false;
    if (this.pendingRoundState && this.roundResult) {
      this.gameState = prepareNextRound(this.pendingRoundState, this.roundResult);
      this.pendingRoundState = null;
      this.roundResult = null;
      this.previousPhase = null;
      this.emit();
      this.afterStateChange();
    } else {
      this.emit();
    }
  }

  private resetTransient(): void {
    this.selectedCards = [];
    this.isProcessingPlay = false;
    this.waitingForAI = false;
    this.waitingPlayerId = null;
    this.showTrickResult = false;
    this.lastTrickWinnerId = null;
    this.lastTrickPoints = 0;
    this.lastCompletedTrick = null;
    this.showRoundComplete = false;
    this.roundResult = null;
    this.shouldShowOpportunities = false;
    this.dealingPaused = false;
    this.alert = null;
    this.kittyInteracted = false;
    this.pendingRoundState = null;
    this.previousPhase = null;
    this.lastAiTurnKey = "";
    this.opportunityHash = "";
  }

  private emit(): void {
    this.listeners.forEach((listener) => listener());
  }

  private stopTimers(): void {
    if (this.dealingTimer) clearTimeout(this.dealingTimer);
    if (this.aiTimer) clearTimeout(this.aiTimer);
    if (this.trickTimer) clearTimeout(this.trickTimer);
    if (this.playTimer) clearTimeout(this.playTimer);
    if (this.roundEndTimer) clearTimeout(this.roundEndTimer);
    if (this.resumeDealingTimer) clearTimeout(this.resumeDealingTimer);
    this.dealingTimer = null;
    this.aiTimer = null;
    this.trickTimer = null;
    this.playTimer = null;
    this.roundEndTimer = null;
    this.resumeDealingTimer = null;
  }

  private afterStateChange(): void {
    if (!this.gameState) return;
    this.maybeAutoSave();
    this.maybePreselectKitty();
    this.maybeStartDealing();
    this.maybeRunAI();
  }

  private maybeAutoSave(): void {
    void this.persistNow();
  }

  private maybePreselectKitty(): void {
    if (!this.gameState) return;
    const phase = this.gameState.gamePhase;
    if (this.previousPhase !== GamePhase.KittySwap && phase === GamePhase.KittySwap) {
      const currentPlayer = this.gameState.players[this.gameState.currentPlayerIndex];
      if (currentPlayer.isHuman) {
        const kittyCards = currentPlayer.hand.slice(currentPlayer.hand.length - 8);
        this.selectedCards = kittyCards;
        this.kittyInteracted = false;
        this.emit();
      }
    }
    this.previousPhase = phase;
  }

  private maybeStartDealing(): void {
    if (!this.gameState || this.gameState.gamePhase !== GamePhase.Dealing) return;
    if (this.dealingPaused || this.dealingTimer) return;
    this.dealingPaused = false;
    this.dealNextCardStep(this.gameState);
  }

  private pauseDealing(): void {
    if (this.dealingTimer) {
      clearTimeout(this.dealingTimer);
      this.dealingTimer = null;
    }
    this.dealingPaused = true;
    if (this.gameState?.dealingState) {
      this.gameState = {
        ...this.gameState,
        dealingState: {
          ...this.gameState.dealingState,
          paused: true,
          pauseReason: "trump_declaration",
        },
      };
    }
  }

  private resumeDealing(): void {
    if (!this.gameState || this.gameState.gamePhase !== GamePhase.Dealing) return;
    this.dealingPaused = false;
    const resumed: GameState = {
      ...this.gameState,
      dealingState: this.gameState.dealingState
        ? {
            ...this.gameState.dealingState,
            paused: false,
            pauseReason: undefined,
          }
        : undefined,
    };
    this.gameState = resumed;
    if (isDealingComplete(resumed)) {
      this.gameState = finalizeTrumpDeclaration(resumed);
      this.emit();
      this.afterStateChange();
      return;
    }
    this.emit();
    this.dealNextCardStep(resumed);
  }

  private dealNextCardStep(currentState: GameState): void {
    if (this.screen !== "game") return;
    if (isDealingComplete(currentState)) {
      this.dealingPaused = true;
      this.shouldShowOpportunities = true;
      this.gameState = currentState;
      this.emit();
      return;
    }

    const newState = dealNextCard(currentState);
    this.gameState = newState;

    if (this.checkAIDeclarations(newState)) {
      this.emit();
      return;
    }

    const humanOptions = getPlayerDeclarationOptions(newState, PlayerId.Human);
    const newHash = hashDeclarationOptions(humanOptions);
    if (humanOptions.length > 0 && newHash !== this.opportunityHash) {
      this.opportunityHash = newHash;
      this.shouldShowOpportunities = true;
      this.pauseDealing();
      this.emit();
      return;
    }
    if (humanOptions.length === 0 && this.shouldShowOpportunities) {
      this.shouldShowOpportunities = false;
    }
    this.emit();
    if (!this.dealingPaused) {
      this.dealingTimer = setTimeout(() => {
        this.dealingTimer = null;
        if (this.gameState) this.dealNextCardStep(this.gameState);
      }, DEALING_SPEED);
    }
  }

  private checkAIDeclarations(currentState: GameState): boolean {
    const totalPlayers = currentState.players.length;
    const lastDealtIdx = currentState.dealingState
      ? (currentState.dealingState.currentDealingPlayerIndex + totalPlayers - 1) %
        totalPlayers
      : -1;
    const startIdx = currentState.dealingState?.startingDealingPlayerIndex ?? 0;
    const aiPlayers = isDealingComplete(currentState)
      ? Array.from(
          { length: totalPlayers },
          (_, offset) => currentState.players[(startIdx + offset) % totalPlayers],
        ).filter((p) => !p.isHuman)
      : currentState.players.filter(
          (p, idx) => !p.isHuman && (lastDealtIdx === -1 || idx === lastDealtIdx),
        );

    for (const aiPlayer of aiPlayers) {
      const aiOptions = getPlayerDeclarationOptions(currentState, aiPlayer.id);
      if (aiOptions.length === 0) continue;
      const decision = getAITrumpDeclaration(currentState, aiPlayer.id);
      if (decision.shouldDeclare && decision.declaration) {
        const newState = makeTrumpDeclaration(currentState, aiPlayer.id, {
          rank: currentState.trumpInfo.trumpRank,
          suit: decision.declaration.suit,
          type: decision.declaration.type,
          cards: decision.declaration.cards,
        });
        this.gameState = newState;
        this.dealingTimer = setTimeout(() => {
          this.dealingTimer = null;
          if (this.gameState) this.dealNextCardStep(this.gameState);
        }, DEALING_SPEED);
        return true;
      }
    }
    return false;
  }

  private maybeRunAI(): void {
    if (!this.gameState) return;
    if (this.showTrickResult || this.lastCompletedTrick || this.showRoundComplete) {
      return;
    }
    if (
      this.gameState.gamePhase !== GamePhase.Playing &&
      this.gameState.gamePhase !== GamePhase.KittySwap
    ) {
      this.waitingForAI = false;
      this.waitingPlayerId = null;
      return;
    }
    if (
      this.gameState.currentTrick &&
      this.gameState.currentTrick.plays.length === this.gameState.players.length
    ) {
      return;
    }

    const currentPlayer = this.gameState.players[this.gameState.currentPlayerIndex];
    if (currentPlayer.isHuman) {
      this.waitingForAI = false;
      this.waitingPlayerId = null;
      return;
    }

    const turnKey = `${this.gameState.roundNumber}:${this.gameState.tricks.length}:${this.gameState.currentPlayerIndex}:${this.gameState.gamePhase}:${this.gameState.currentTrick?.plays.length ?? 0}`;
    if (this.lastAiTurnKey === turnKey && this.waitingForAI) return;
    this.lastAiTurnKey = turnKey;
    this.waitingForAI = true;
    this.waitingPlayerId = currentPlayer.id;
    this.emit();

    const delay =
      this.gameState.gamePhase === GamePhase.KittySwap
        ? AI_KITTY_SWAP_DELAY
        : AI_MOVE_DELAY;
    this.aiTimer = setTimeout(() => {
      this.aiTimer = null;
      void this.runAIMove();
    }, delay);
  }

  private async runAIMove(): Promise<void> {
    if (!this.gameState) return;
    const currentPlayer = this.gameState.players[this.gameState.currentPlayerIndex];
    if (currentPlayer.isHuman) return;
    const session = this.sessionId;

    try {
      if (this.gameState.gamePhase === GamePhase.KittySwap) {
        const selectedCards = await getAIKittySwapAsync(
          this.gameState,
          currentPlayer.id,
        );
        if (session !== this.sessionId || !this.gameState) return;
        if (selectedCards.length === 8) {
          this.gameState = putbackKittyCards(
            this.gameState,
            selectedCards,
            currentPlayer.id,
          );
          this.waitingForAI = false;
          this.waitingPlayerId = null;
          this.emit();
          this.afterStateChange();
          return;
        }
        throw new Error(`AI ${currentPlayer.id} returned invalid kitty swap`);
      }

      const { cards, error } = await getAIMoveWithErrorHandlingAsync(this.gameState);
      if (session !== this.sessionId || !this.gameState) return;
      if (error || !cards || cards.length === 0) {
        throw new Error(error || "AI returned empty move");
      }
      this.processCards(cards);
      this.waitingForAI = false;
      this.waitingPlayerId = null;
      this.emit();
    } catch (error) {
      if (session !== this.sessionId || !this.gameState) return;
      this.waitingForAI = false;
      this.waitingPlayerId = null;
      this.alert = error instanceof Error ? error.message : String(error);
      this.emit();
    }
  }

  private processCards(cards: Card[]): void {
    if (!this.gameState) return;
    const result = processPlay(this.gameState, cards);
    if (result.trickComplete && result.trickWinnerId && result.completedTrick) {
      this.beginTrickResult(result.completedTrick);
      const allCardsPlayed = result.newState.players.every((p) => p.hand.length === 0);
      if (allCardsPlayed) {
        const endingState = {
          ...result.newState,
          gamePhase: GamePhase.RoundEnd,
        };
        const session = this.sessionId;
        this.gameState = endingState;
        this.emit();
        if (this.roundEndTimer) clearTimeout(this.roundEndTimer);
        this.roundEndTimer = setTimeout(() => {
          this.roundEndTimer = null;
          if (session === this.sessionId) this.finishRound(endingState);
        }, TRICK_RESULT_DISPLAY_TIME + ROUND_COMPLETE_BUFFER);
      } else {
        this.gameState = result.newState;
        this.emit();
      }
    } else {
      this.gameState = result.newState;
      this.emit();
      this.afterStateChange();
    }
  }

  private beginTrickResult(completedTrick: Trick): void {
    this.lastCompletedTrick = completedTrick;
    this.lastTrickWinnerId = completedTrick.winningPlayerId;
    this.lastTrickPoints = completedTrick.points;
    this.showTrickResult = true;
    this.emit();
    if (this.trickTimer) clearTimeout(this.trickTimer);
    this.trickTimer = setTimeout(() => {
      if (this.gameState) {
        this.gameState = clearCompletedTrick(this.gameState);
      }
      this.trickTimer = setTimeout(() => {
        this.showTrickResult = false;
        this.lastCompletedTrick = null;
        this.trickTimer = null;
        this.emit();
        this.afterStateChange();
      }, STATE_UPDATE_SYNC_DELAY);
    }, TRICK_RESULT_DISPLAY_TIME);
  }

  private finishRound(state: GameState): void {
    const roundResult = endRound(state);
    this.roundResult = roundResult;
    this.pendingRoundState = JSON.parse(JSON.stringify(state)) as GameState;
    if (roundResult.gameOver) {
      this.gameState = { ...state, gamePhase: GamePhase.GameOver };
    }
    this.showRoundComplete = true;
    this.emit();
  }
}

function hashDeclarationOptions(options: DeclarationOpportunity[]): string {
  return options
    .map((option) => `${option.type}-${option.suit}`)
    .sort()
    .join(",");
}
