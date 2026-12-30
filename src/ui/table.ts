import { isLLMEnabled } from "../ai/llm/llmConfig";
import {
  getDealingProgress,
  getPlayerDeclarationOptions,
  isDealingComplete,
} from "../game/dealingAndDeclaration";
import { validatePlay } from "../game/playProcessing";
import { t, tNs } from "../locales";
import {
  DeclarationOpportunity,
  DeclarationType,
  GamePhase,
  GameState,
  JokerType,
  PlayerId,
  Rank,
  RoundResult,
  Suit,
  TeamId,
} from "../types";
import { sortCards } from "../utils/cardSorting";
import { isRedSuit } from "../utils/suitHelpers";
import { renderSuitIcon } from "./suits";
import {
  getPlayerDisplayName,
  getTeamDisplayName,
} from "../utils/translationHelpers";
import type { AppViewState } from "../app/gameController";
import { renderCard, renderCardBack, renderCardRow } from "./cards";
import { escapeHtml } from "./escape";

export function renderGameScreen(view: AppViewState): string {
  const gameState = view.gameState;
  if (!gameState) {
    return `<div class="loading">${t("loading")}</div>`;
  }

  const human = gameState.players.find((p) => p.isHuman);
  if (!human) return "";
  const humanIndex = gameState.players.findIndex((p) => p.isHuman);
  const isHumanTurn = gameState.currentPlayerIndex === humanIndex;
  const llmEnabled = isLLMEnabled();
  const canInteract =
    (gameState.gamePhase === GamePhase.Playing ||
      gameState.gamePhase === GamePhase.KittySwap) &&
    isHumanTurn &&
    !view.isProcessingPlay;
  const isValidPlay =
    view.selectedCards.length > 0 && validatePlay(gameState, view.selectedCards);

  return `<div class="game-shell">
    <header class="top-bar">
      <h1>${t("appTitle")}</h1>
      <button type="button" class="llm-pill ${llmEnabled ? "on" : ""}" data-action="open-llm" aria-label="${escapeHtml(t("menu.llm"))}" title="${escapeHtml(
        llmEnabled ? t("menu.llmOn") : t("menu.llmOff"),
      )}">${
        llmEnabled ? t("menu.pillLlm") : t("menu.pillAlgo")
      }</button>
    </header>
    ${renderStatus(gameState, view)}
    <section class="table">
      ${renderTrickResult(view, gameState)}
      ${renderSeat(gameState, PlayerId.Bot2, "top", view, llmEnabled)}
      <div class="middle-row">
        ${renderSeat(gameState, PlayerId.Bot3, "left", view, llmEnabled)}
        ${renderPlayArea(gameState, view)}
        ${renderSeat(gameState, PlayerId.Bot1, "right", view, llmEnabled)}
      </div>
      ${renderHuman(gameState, human, view, canInteract, isValidPlay)}
    </section>
  </div>`;
}

function renderStatus(gameState: GameState, view: AppViewState): string {
  const tGame = tNs("game");
  const tCommon = tNs("common");
  const trumpSuit = gameState.trumpInfo.trumpSuit;
  const declaredType = gameState.trumpDeclarationState?.currentDeclaration?.type;
  const noTrumpJoker =
    declaredType === DeclarationType.SmallJokerPair
      ? JokerType.Small
      : JokerType.Big;
  const trumpTone =
    trumpSuit && trumpSuit !== Suit.None
      ? isRedSuit(trumpSuit)
        ? "suit-red"
        : "suit-black"
      : trumpSuit === Suit.None
        ? noTrumpJoker === JokerType.Big
          ? "suit-red"
          : "suit-black"
        : "";
  const trumpLabel =
    trumpSuit && trumpSuit !== Suit.None
      ? `${gameState.trumpInfo.trumpRank}<span class="suit-mark">${renderSuitIcon(trumpSuit)}</span>`
      : trumpSuit === Suit.None
        ? `${gameState.trumpInfo.trumpRank}<span class="suit-mark">${renderSuitIcon(Suit.None, noTrumpJoker)}</span>`
        : `${gameState.trumpInfo.trumpRank}`;

  return `<section class="status-bar">
    <div class="status-row">
      <div class="round-info">
        <span class="round-text">${tCommon("round", { number: gameState.roundNumber })}</span>
        <span class="phase-pill">${tGame(`phases.${gameState.gamePhase}`)}</span>
      </div>
      <div class="trump-chip">
        <span class="trump-label">${tCommon("trump")}</span>
        <strong${trumpTone ? ` class="${trumpTone}"` : ""}>${trumpLabel}</strong>
      </div>
    </div>
    <div class="teams-wrap">
      <div class="teams">
        ${gameState.teams
          .map((team) => {
            const attacking = !team.isDefending;
            return `<article class="team-card ${team.isDefending ? "defending" : "attacking"}">
              <div class="team-head">
                <strong class="team-name">${getTeamDisplayName(tCommon, team.id)}</strong>
                <span class="badge">${
                  team.isDefending ? tGame("status.defending") : tGame("status.attacking")
                }</span>
              </div>
              <div class="team-stats">
                <span class="stat-item">
                  <span class="stat-label">${tGame("status.rank")}</span>
                  <span class="stat-value">${team.currentRank}</span>
                </span>
                ${
                  attacking
                    ? `<span class="stat-item">
                        <span class="stat-label">${tGame("status.points")}</span>
                        <span class="stat-value points-value ${team.points >= 80 ? "winning" : ""}" data-team-points="${team.id}">${team.points}/80</span>
                      </span>`
                    : ""
                }
              </div>
              ${
                attacking
                  ? `<div class="points-bar"><span data-team-bar="${team.id}" style="width:${Math.min(100, (team.points / 80) * 100)}%"></span></div>`
                  : ""
              }
            </article>`;
          })
          .join("")}
      </div>
      ${
        gameState.gamePhase === GamePhase.Dealing
          ? `<div class="deal-slot">${renderDealingPanel(gameState, view)}</div>`
          : ""
      }
    </div>
  </section>`;
}

function renderSeat(
  gameState: GameState,
  playerId: PlayerId,
  position: "top" | "left" | "right",
  view: AppViewState,
  llmEnabled: boolean,
): string {
  const player = gameState.players.find((p) => p.id === playerId);
  if (!player) return "";
  const team = gameState.teams.find((item) => item.id === player.team);
  if (!team) return "";
  const index = gameState.players.findIndex((p) => p.id === playerId);
  const thinking =
    view.waitingForAI &&
    view.waitingPlayerId === playerId &&
    !view.showTrickResult;
  const count = Math.min(10, player.hand.length);
  const backs = Array.from({ length: count }, (_, stackIndex) =>
    renderCardBack(true, stackIndex),
  ).join("");
  return `<div class="seat ${position}">
    <div class="player-label ${team.isDefending ? "team-a" : "team-b"} ${
      gameState.currentPlayerIndex === index ? "active" : ""
    }">
      ${gameState.roundStartingPlayerIndex === index ? "👑 " : ""}${getPlayerDisplayName(tNs("common"), player)}
      ${thinking ? `<span class="thinking ${llmEnabled ? "llm" : ""}" aria-hidden="true"><i></i><i></i><i></i></span>` : ""}
    </div>
    <div class="bot-hand ${position}">${backs}</div>
  </div>`;
}

function renderPlayArea(gameState: GameState, view: AppViewState): string {
  const tGame = tNs("game");
  const trick = view.lastCompletedTrick || gameState.currentTrick;
  const winnerId =
    view.lastCompletedTrick?.winningPlayerId ||
    gameState.currentTrick?.winningPlayerId;
  const plays = trick?.plays ?? [];
  const bySeat = (playerId: PlayerId) =>
    plays.find((play) => play.playerId === playerId)?.cards ?? [];

  const pile = (playerId: PlayerId, position: string) => {
    const cards = bySeat(playerId);
    if (cards.length === 0) return `<div class="played ${position}"></div>`;
    const step = cards.length >= 7 ? 16 : cards.length >= 5 ? 18 : 22;
    return `<div class="played ${position} ${
      playerId === winnerId ? "winning" : ""
    }${cards.length >= 4 ? " long" : ""}" data-player="${playerId}" style="--played-step:${step}px">${renderCardRow(cards, {
      trumpInfo: gameState.trumpInfo,
      compact: true,
    })}</div>`;
  };

  const empty =
    bySeat(PlayerId.Bot2).length +
      bySeat(PlayerId.Bot3).length +
      bySeat(PlayerId.Bot1).length +
      bySeat(PlayerId.Human).length ===
    0;

  return `<div class="play-area">
    ${pile(PlayerId.Bot2, "top")}
    <div class="play-mid">
      ${pile(PlayerId.Bot3, "left")}
      <div class="play-center"></div>
      ${pile(PlayerId.Bot1, "right")}
    </div>
    ${pile(PlayerId.Human, "bottom")}
    ${
      empty && gameState.gamePhase === GamePhase.Playing
        ? `<div class="play-empty">${tGame("actions.waitingForFirstPlay")}</div>`
        : ""
    }
  </div>`;
}

function renderHuman(
  gameState: GameState,
  human: GameState["players"][number],
  view: AppViewState,
  canInteract: boolean,
  isValidPlay: boolean,
): string {
  const tCommon = tNs("common");
  const tGame = tNs("game");
  const team = gameState.teams.find((item) => item.id === human.team);
  if (!team) return "";
  const selected = new Set(view.selectedCards.map((card) => card.id));
  const hand = sortCards(human.hand, gameState.trumpInfo);
  const humanIndex = gameState.players.findIndex((p) => p.isHuman);
  const canSelect =
    canInteract &&
    ((!view.showTrickResult && !view.lastCompletedTrick) ||
      gameState.gamePhase === GamePhase.KittySwap);

  let action = "";
  if (canInteract && view.selectedCards.length > 0) {
    if (gameState.gamePhase === GamePhase.KittySwap) {
      const ready = view.kittyInteracted && view.selectedCards.length === 8;
      const label = !view.kittyInteracted
        ? tGame("actions.selectCardsToSwap")
        : view.selectedCards.length === 8
          ? tGame("actions.swapKittyCards")
          : tCommon("buttons.selectMore", {
              count: 8 - view.selectedCards.length,
            });
      action = `<button type="button" class="btn play kitty" data-action="kitty-swap" ${
        ready ? "" : "disabled"
      }>${label}</button>`;
    } else {
      action = `<button type="button" class="btn play" data-action="play-cards" ${
        isValidPlay ? "" : "disabled"
      }>${tCommon("buttons.playCards", { count: view.selectedCards.length })}</button>`;
    }
  }

  return `<div class="seat bottom">
    <div class="player-label ${team.isDefending ? "team-a" : "team-b"} ${
      gameState.currentPlayerIndex === humanIndex ? "active" : ""
    }">
      ${gameState.roundStartingPlayerIndex === humanIndex ? "👑 " : ""}${getPlayerDisplayName(tCommon, human)}
    </div>
    <div class="human-hand">
      <div class="human-hand-row">
        ${hand
          .map((card, index) =>
            renderCard(card, {
              selected: selected.has(card.id),
              trumpInfo: gameState.trumpInfo,
              playable: canSelect,
              interactive: true,
              stackIndex: index,
            }),
          )
          .join("")}
      </div>
    </div>
    <div class="play-actions">${action}</div>
  </div>`;
}

function renderTrickResult(view: AppViewState, gameState: GameState): string {
  if (!view.showTrickResult || !view.lastTrickWinnerId) return "";
  const tGame = tNs("game");
  const winner = gameState.players.find((p) => p.id === view.lastTrickWinnerId);
  if (!winner) return "";
  const team = gameState.teams.find((item) => item.id === winner.team);
  const name = getPlayerDisplayName(tNs("common"), winner);
  const title =
    winner.id === PlayerId.Human
      ? tGame("tricks.youWin", { playerName: name })
      : tGame("tricks.playerWins", { playerName: name });
  const points =
    view.lastTrickPoints > 0 && team && !team.isDefending
      ? `<div class="trick-points">${tGame("tricks.pointsAwarded", { points: view.lastTrickPoints })}</div>`
      : "";
  return `<div class="trick-result"><strong>${title}</strong>${points}</div>`;
}

function renderDealingPanel(gameState: GameState, view: AppViewState): string {
  const tGame = tNs("game");
  const tTrump = tNs("trumpDeclaration");
  const progress = getDealingProgress(gameState);
  const complete = isDealingComplete(gameState);
  const expanded = complete || view.shouldShowOpportunities || view.dealingPaused;
  const options = getPlayerDeclarationOptions(gameState, PlayerId.Human);
  const current = gameState.trumpDeclarationState?.currentDeclaration;
  const pct = progress.total ? (progress.current / progress.total) * 100 : 0;

  return `<section class="dealing-panel ${expanded ? "expanded" : ""}"${
    expanded ? "" : ` role="button" tabindex="0" data-action="pause-dealing"`
  }>
    <div class="deal-progress"><span style="width:${pct}%"></span></div>
    <p>${tGame("actions.dealingProgress", {
      current: progress.current,
      total: progress.total,
    })}</p>
    ${
      !expanded && gameState.dealingState
        ? `<p>➤ ${getPlayerDisplayName(
            tNs("common"),
            gameState.players[gameState.dealingState.currentDealingPlayerIndex],
          )}</p>`
        : ""
    }
    ${
      current && !expanded
        ? `<p>${tTrump("messages.currentDeclaration", {
            playerName: getPlayerDisplayName(
              tNs("common"),
              current.playerId,
              gameState.players,
            ),
            declaration: declarationMarkup(current.type, current.suit),
          })}</p>`
        : ""
    }
    ${!expanded && !complete ? `<p class="muted">${tGame("actions.tapToPause")}</p>` : ""}
    ${
      expanded
        ? `<div class="deal-expand">
            <h3>${
              complete
                ? options.length
                  ? tTrump("actions.finalDeclaration")
                  : tTrump("actions.finalDeclarationInfo")
                : tTrump("actions.trumpDeclaration")
            }</h3>
            <p>${
              current
                ? tTrump("messages.trumpDeclarationLabel", {
                    declaration: declarationMarkup(current.type, current.suit),
                    playerName: getPlayerDisplayName(
                      tNs("common"),
                      current.playerId,
                      gameState.players,
                    ),
                  })
                : tTrump("messages.noDeclarations")
            }</p>
            <div class="declare-options">
              ${
                options.length
                  ? options
                      .map(
                        (option) =>
                          `<button type="button" class="declare-btn" data-action="declare" data-declaration-type="${option.type}" data-declaration-suit="${option.suit}">
                            <strong>${declarationMarkup(option.type, option.suit)}</strong>
                            <span>${declarationDescription(option.type)}</span>
                          </button>`,
                      )
                      .join("")
                  : `<div class="no-options">
                      <p>${tTrump("messages.noValidDeclarations")}</p>
                      <p class="hint">${
                        complete
                          ? tTrump("messages.playWillBegin")
                          : tTrump("messages.needMatchingCards")
                      }</p>
                    </div>`
              }
            </div>
            <button type="button" class="continue-btn" data-action="continue-dealing">${
              complete ? tTrump("messages.startPlaying") : tTrump("messages.continue")
            }</button>
          </div>`
        : ""
    }
  </section>`;
}

export function renderRoundModal(view: AppViewState): string {
  if (!view.showRoundComplete || !view.roundResult || !view.gameState) {
    return "";
  }
  const gameState = view.gameState;
  const roundResult = view.roundResult;
  const human = gameState.players.find((p) => p.isHuman);
  if (!human) return "";
  const humanTeamId: TeamId = human.team;
  const tModals = tNs("modals");
  const kitty = sortCards(gameState.kittyCards, gameState.trumpInfo);
  const gameOver = roundResult.gameOver;
  const humanWon = roundResult.gameWinner === humanTeamId;
  const title = gameOver
    ? humanWon
      ? tModals("gameOver.win.title")
      : tModals("gameOver.loss.title")
    : tModals("roundComplete.title");
  const tone = gameOver ? (humanWon ? "win" : "loss") : "";
  const buttonLabel = gameOver
    ? humanWon
      ? tModals("gameOver.win.newGame")
      : tModals("gameOver.loss.newGame")
    : tModals("roundComplete.nextRound");
  return `<div class="overlay">
    <div class="modal round-modal ${tone}" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <header class="modal-banner">
        <h2>${title}</h2>
      </header>
      <div class="round-body">
        <p class="round-message">${escapeHtml(roundMessage(roundResult))}</p>
        <div class="kitty-tray">
          <div class="kitty-row">${renderCardRow(kitty, {
            trumpInfo: gameState.trumpInfo,
            compact: true,
          })}</div>
        </div>
        ${
          roundResult.kittyBonus
            ? `<p class="kitty-bonus">${tModals("roundResult.kittyBonus", roundResult.kittyBonus)}</p>`
            : ""
        }
        <button type="button" class="btn primary" data-action="${
          gameOver ? "new-game" : "next-round"
        }">${buttonLabel}</button>
      </div>
    </div>
  </div>`;
}

function roundMessage(roundResult: RoundResult): string {
  const tModals = tNs("modals");
  const tCommon = tNs("common");
  const teamName = getTeamDisplayName(tCommon, roundResult.winningTeam);
  const rankText = roundResult.rankAdvancement === 1 ? "rank" : "ranks";
  const newRank = roundResult.rankChanges[roundResult.winningTeam];
  if (roundResult.attackingTeamWon) {
    if (roundResult.rankAdvancement === 0) {
      return tModals("roundResult.attackingWonDefend", {
        teamName,
        points: roundResult.finalPoints,
        rank: newRank,
      });
    }
    if (newRank === Rank.Ace) {
      return tModals("roundResult.attackingWonAce", {
        teamName,
        points: roundResult.finalPoints,
      });
    }
    return tModals("roundResult.attackingWonAdvance", {
      teamName,
      points: roundResult.finalPoints,
      advancement: roundResult.rankAdvancement,
      rankText,
      rank: newRank,
    });
  }
  const otherTeamId = roundResult.winningTeam === TeamId.A ? TeamId.B : TeamId.A;
  const otherTeamName = getTeamDisplayName(tCommon, otherTeamId);
  const pointMessage =
    roundResult.finalPoints === 0
      ? tModals("roundResult.heldToPoints", { points: 0, otherTeamName })
      : tModals("roundResult.defendedWithPoints", {
          points: roundResult.finalPoints,
          otherTeamName,
        });
  if (roundResult.gameOver) {
    return tModals("roundResult.defendingWonGame", { teamName, pointMessage });
  }
  if (newRank === Rank.Ace) {
    return tModals("roundResult.defendingWonAce", { teamName, pointMessage });
  }
  return tModals("roundResult.defendingWonAdvance", {
    teamName,
    pointMessage,
    advancement: roundResult.rankAdvancement,
    rankText,
    rank: newRank,
  });
}

function declarationDescription(type: DeclarationType): string {
  const tTrump = tNs("trumpDeclaration");
  if (type === DeclarationType.Single) return tTrump("declarations.single");
  if (type === DeclarationType.Pair) return tTrump("declarations.pair");
  if (type === DeclarationType.SmallJokerPair) {
    return tTrump("declarations.smallJokers");
  }
  if (type === DeclarationType.BigJokerPair) {
    return tTrump("declarations.bigJokers");
  }
  return "";
}

function declarationLabel(type: DeclarationType, suit: Suit): string {
  const joker =
    type === DeclarationType.BigJokerPair
      ? JokerType.Big
      : type === DeclarationType.SmallJokerPair
        ? JokerType.Small
        : undefined;
  const symbol = renderSuitIcon(suit, joker);
  if (type === DeclarationType.Single) return symbol;
  return `${symbol}${symbol}`;
}

function declarationMarkup(type: DeclarationType, suit: Suit): string {
  return `<span class="suit-mark">${declarationLabel(type, suit)}</span>`;
}

export function findDeclarationOption(
  gameState: GameState,
  type: string,
  suit: string,
): DeclarationOpportunity | undefined {
  return getPlayerDeclarationOptions(gameState, PlayerId.Human).find(
    (option) => option.type === type && option.suit === suit,
  );
}
