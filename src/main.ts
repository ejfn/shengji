import "./styles/main.css";
import "./styles/table.css";
import "./styles/animations.css";
import { GameController, type AppViewState } from "./app/gameController";
import { changeLanguageCustom, getCurrentLanguage, initI18n, t } from "./locales";
import { escapeHtml } from "./ui/escape";
import { renderStartScreen } from "./ui/startScreen";
import {
  findDeclarationOption,
  renderGameScreen,
  renderRoundModal,
} from "./ui/table";
import {
  createLLMSettingsDraft,
  readLLMSettingsDraftFromForm,
  renderLLMSettings,
  renderModelSuggestions,
  saveLLMSettingsFromForm,
  syncLLMSaveButtonLabel,
  type LLMSettingsDraft,
} from "./ui/menu";
import {
  filterModelSuggestions,
  getCachedOpenRouterModels,
  loadOpenRouterModels,
} from "./ui/modelCatalog";
import { Card, GamePhase, PlayerId, TeamId } from "./types";

const controller = new GameController();
let llmOpen = false;
let llmDraft: LLMSettingsDraft | null = null;
let llmSaving = false;
let llmStatusText: string | null = null;
let llmRenderRevision = 0;
let lastPickedModelId: string | null = null;
let suggestionsDismissed = false;
let lastModalKey = "";
let lastAlertKey = "";
let handDrag: {
  pointerId: number;
  startX: number;
  startScroll: number;
  moved: boolean;
} | null = null;
let suppressCardClick = false;
let suppressClickTimer: ReturnType<typeof setTimeout> | null = null;
const lastPlayedKeys = new Map<PlayerId, string>();
const displayedTeamPoints = new Map<TeamId, number>();
let lastRoundNumber: number | null = null;
let pointsAnimFrame: number | null = null;

async function boot(): Promise<void> {
  await initI18n();
  const root = document.getElementById("app");
  if (root) {
    root.innerHTML = `<div id="screen-root" class="screen-root"></div><div id="modal-root"></div><div id="alert-root"></div>`;
  }
  await controller.refreshSaveFlag();
  controller.subscribe(render);
  render();
  bindGlobalEvents();
  const persist = () => {
    void controller.persistNow();
  };
  window.addEventListener("pagehide", persist);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") persist();
  });
}

function render(): void {
  const view = controller.getViewState();
  const inGame = view.screen !== "start";
  document.documentElement.classList.toggle("in-game", inGame);
  document.body.classList.toggle("in-game", inGame);
  document.documentElement.style.background = inGame ? "#f4f6f5" : "";
  document.body.style.background = inGame ? "#f4f6f5" : "";
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) {
    themeColor.setAttribute("content", inGame ? "#0f3d24" : "#0B4619");
  }

  renderScreen(view);
  renderModals(view);
  renderAlert(view);
}

function renderScreen(view: AppViewState): void {
  const screenRoot = document.getElementById("screen-root");
  if (!screenRoot) return;
  const handScroll = screenRoot.querySelector(".human-hand")?.scrollLeft ?? 0;

  if (view.screen === "start") {
    resetTableAnimations();
    screenRoot.innerHTML = renderStartScreen(view.hasSavedGame);
  } else {
    screenRoot.innerHTML = renderGameScreen(view);
    const hand = screenRoot.querySelector(".human-hand");
    if (hand) hand.scrollLeft = handScroll;
    applyTableAnimations(screenRoot, view);
  }
}

function resetTableAnimations(): void {
  if (pointsAnimFrame !== null) {
    cancelAnimationFrame(pointsAnimFrame);
    pointsAnimFrame = null;
  }
  lastPlayedKeys.clear();
  displayedTeamPoints.clear();
  lastRoundNumber = null;
}

function applyTableAnimations(screenRoot: HTMLElement, view: AppViewState): void {
  const gameState = view.gameState;
  if (!gameState) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const trick = view.lastCompletedTrick || gameState.currentTrick;
  const plays = trick?.plays ?? [];
  const seats: PlayerId[] = [
    PlayerId.Bot2,
    PlayerId.Bot3,
    PlayerId.Bot1,
    PlayerId.Human,
  ];
  for (const playerId of seats) {
    const cards = plays.find((play) => play.playerId === playerId)?.cards ?? [];
    const key = cards.map((card) => card.id).join(",");
    const prevKey = lastPlayedKeys.get(playerId) ?? "";
    lastPlayedKeys.set(playerId, key);
    if (!reducedMotion && key && key !== prevKey) {
      const pileEl = screenRoot.querySelector(`.played[data-player="${playerId}"]`);
      pileEl?.classList.add("just-played");
    }
  }

  if (lastRoundNumber !== gameState.roundNumber) {
    if (pointsAnimFrame !== null) {
      cancelAnimationFrame(pointsAnimFrame);
      pointsAnimFrame = null;
    }
    displayedTeamPoints.clear();
    lastRoundNumber = gameState.roundNumber;
  }

  const transitions: Array<{ teamId: TeamId; from: number; to: number }> = [];
  for (const team of gameState.teams) {
    if (team.isDefending) {
      displayedTeamPoints.set(team.id, team.points);
      continue;
    }
    const prev = displayedTeamPoints.get(team.id);
    if (prev === undefined || team.points <= prev || reducedMotion) {
      displayedTeamPoints.set(team.id, team.points);
      continue;
    }
    transitions.push({ teamId: team.id, from: prev, to: team.points });
  }

  if (pointsAnimFrame !== null) {
    cancelAnimationFrame(pointsAnimFrame);
    pointsAnimFrame = null;
  }
  if (transitions.length === 0) return;

  const renderPointState = (teamId: TeamId, value: number): void => {
    const rounded = Math.round(value);
    const valEl = screenRoot.querySelector(`[data-team-points="${teamId}"]`);
    if (valEl) {
      valEl.textContent = `${rounded}/80`;
      valEl.classList.toggle("winning", rounded >= 80);
    }
    const barEl = screenRoot.querySelector(`[data-team-bar="${teamId}"]`);
    if (barEl instanceof HTMLElement) {
      barEl.style.width = `${Math.min(100, (value / 80) * 100)}%`;
    }
  };

  for (const item of transitions) {
    renderPointState(item.teamId, item.from);
  }

  const duration = 420;
  const start = performance.now();
  const step = (now: number): void => {
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    for (const item of transitions) {
      const current = item.from + (item.to - item.from) * eased;
      displayedTeamPoints.set(item.teamId, current);
      renderPointState(item.teamId, current);
    }
    if (progress < 1) {
      pointsAnimFrame = requestAnimationFrame(step);
    } else {
      pointsAnimFrame = null;
    }
  };
  pointsAnimFrame = requestAnimationFrame(step);
}

function computeModalKey(view: AppViewState): string {
  const lang = getCurrentLanguage();
  const roundVisible =
    view.screen !== "start" &&
    view.showRoundComplete &&
    Boolean(view.roundResult && view.gameState);
  const roundKey = roundVisible
    ? `round:1:${view.gameState?.roundNumber ?? 0}:${view.roundResult?.finalPoints ?? 0}:${view.roundResult?.gameOver ? 1 : 0}:${view.roundResult?.winningTeam ?? ""}`
    : "round:0";
  const llmKey =
    view.screen !== "start" && llmOpen
      ? `llm:1:${llmSaving ? 1 : 0}:${llmStatusText ?? ""}:${llmRenderRevision}`
      : "llm:0";
  return `${lang}|${roundKey}|${llmKey}`;
}

function renderModals(view: AppViewState): void {
  const modalRoot = document.getElementById("modal-root");
  if (!modalRoot) return;
  const key = computeModalKey(view);
  if (key === lastModalKey) return;
  lastModalKey = key;

  if (view.screen === "start") {
    modalRoot.innerHTML = "";
    return;
  }

  modalRoot.innerHTML = `${renderRoundModal(view)}${renderLLMSettings(
    llmOpen,
    llmDraft ?? createLLMSettingsDraft(),
    { saving: llmSaving, statusText: llmStatusText },
  )}`;
}

function renderAlert(view: AppViewState): void {
  const alertRoot = document.getElementById("alert-root");
  if (!alertRoot) return;
  const key = `${getCurrentLanguage()}|${view.alert ?? ""}`;
  if (key === lastAlertKey) return;
  lastAlertKey = key;

  alertRoot.innerHTML = view.alert
    ? `<div class="alert-banner" role="alert"><span>${escapeHtml(view.alert)}</span><button type="button" data-action="dismiss-alert" aria-label="${escapeHtml(t("alert.dismiss"))}">✕</button></div>`
    : "";
}

function autoSelectCustomModelRadio(target: EventTarget | null): void {
  if (!(target instanceof HTMLInputElement) || target.id !== "llm-custom-model") return;
  const customRadio = document.querySelector('input[name="llm-model-mode"][value="custom"]');
  if (customRadio instanceof HTMLInputElement && !customRadio.checked) {
    customRadio.checked = true;
  }
  llmDraft = readLLMSettingsDraftFromForm() ?? llmDraft;
}

function updateModelSuggestions(forceHide = false): void {
  const customInput = document.getElementById("llm-custom-model");
  const listEl = document.getElementById("llm-model-suggestions");
  if (!(customInput instanceof HTMLInputElement) || !(listEl instanceof HTMLElement)) {
    return;
  }
  const query = customInput.value.trim();
  if (forceHide || !llmOpen || suggestionsDismissed || query === lastPickedModelId) {
    listEl.hidden = true;
    listEl.innerHTML = "";
    customInput.setAttribute("aria-expanded", "false");
    return;
  }
  const matches = filterModelSuggestions(getCachedOpenRouterModels(), query);
  if (matches.length === 0) {
    listEl.hidden = true;
    listEl.innerHTML = "";
    customInput.setAttribute("aria-expanded", "false");
    return;
  }
  listEl.innerHTML = renderModelSuggestions(matches);
  listEl.hidden = false;
  customInput.setAttribute("aria-expanded", "true");
}

function ensureModelCatalogLoaded(): void {
  const apiKeyInput = document.getElementById("llm-api-key");
  const apiKey =
    apiKeyInput instanceof HTMLInputElement
      ? apiKeyInput.value
      : llmDraft?.apiKey;
  void loadOpenRouterModels(apiKey).then(() => {
    if (llmOpen && !suggestionsDismissed) updateModelSuggestions();
  });
}

function clearSuppressClickTimer(): void {
  if (suppressClickTimer) {
    clearTimeout(suppressClickTimer);
    suppressClickTimer = null;
  }
}

function bindGlobalEvents(): void {
  document.addEventListener("pointerdown", (event) => {
    clearSuppressClickTimer();
    suppressCardClick = false;
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const target = event.target instanceof Element ? event.target : null;
    const hand = target?.closest<HTMLElement>(".human-hand");
    if (!hand) return;
    handDrag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startScroll: hand.scrollLeft,
      moved: false,
    };
  });

  document.addEventListener("pointermove", (event) => {
    if (!handDrag || event.pointerId !== handDrag.pointerId) return;
    const hand = document.querySelector<HTMLElement>(".human-hand");
    if (!hand) return;
    const dx = event.clientX - handDrag.startX;
    if (!handDrag.moved && Math.abs(dx) < 8) return;
    handDrag.moved = true;
    hand.classList.add("dragging");
    hand.scrollLeft = handDrag.startScroll - dx;
    event.preventDefault();
  });

  const endHandDrag = (event: PointerEvent) => {
    if (!handDrag || event.pointerId !== handDrag.pointerId) return;
    if (handDrag.moved) {
      suppressCardClick = true;
      clearSuppressClickTimer();
      suppressClickTimer = setTimeout(() => {
        suppressCardClick = false;
        suppressClickTimer = null;
      }, 0);
    }
    document.querySelector(".human-hand")?.classList.remove("dragging");
    handDrag = null;
  };
  document.addEventListener("pointerup", endHandDrag);
  document.addEventListener("pointercancel", endHandDrag);

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (suppressCardClick) {
      clearSuppressClickTimer();
      suppressCardClick = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (llmOpen && !target.closest(".model-autocomplete")) {
      suggestionsDismissed = true;
      updateModelSuggestions(true);
    }
    const actionEl = target.closest<HTMLElement>("[data-action]");
    const cardEl = target.closest<HTMLElement>("[data-card-id]");

    if (cardEl && controller.gameState) {
      event.preventDefault();
      const card = findCard(cardEl.dataset.cardId || "");
      if (card) controller.handleCardSelect(card);
      return;
    }

    const action = actionEl?.dataset.action;
    if (!action) return;
    event.preventDefault();
    void handleAction(action, actionEl);
  });

  document.addEventListener("change", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.id === "llm-enabled" || target?.getAttribute("name") === "llm-model-mode") {
      llmDraft = readLLMSettingsDraftFromForm() ?? llmDraft;
      syncLLMSaveButtonLabel();
    }
  });

  document.addEventListener("focusin", (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.id === "llm-custom-model") {
      autoSelectCustomModelRadio(target);
      suggestionsDismissed = false;
      updateModelSuggestions();
      ensureModelCatalogLoaded();
    }
  });

  document.addEventListener("input", (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.id === "llm-custom-model") {
      suggestionsDismissed = false;
      if (target.value.trim() !== lastPickedModelId) {
        lastPickedModelId = null;
      }
      autoSelectCustomModelRadio(target);
      updateModelSuggestions();
      ensureModelCatalogLoaded();
      return;
    }
    if (target instanceof HTMLInputElement && target.id === "llm-api-key") {
      llmDraft = readLLMSettingsDraftFromForm() ?? llmDraft;
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (llmOpen) {
        const listEl = document.getElementById("llm-model-suggestions");
        if (listEl instanceof HTMLElement && !listEl.hidden) {
          suggestionsDismissed = true;
          updateModelSuggestions(true);
          return;
        }
        if (!llmSaving) {
          llmOpen = false;
          llmDraft = null;
          llmStatusText = null;
          lastPickedModelId = null;
          suggestionsDismissed = false;
          renderModals(controller.getViewState());
        }
      }
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;

    const target = event.target instanceof Element ? event.target : null;
    if (target && target.matches('.dealing-panel[data-action="pause-dealing"]')) {
      event.preventDefault();
      controller.handlePauseDealing();
      return;
    }

    const view = controller.getViewState();
    if (llmOpen || view.showRoundComplete) return;
    if (
      target &&
      target.closest("input, textarea, select, button, a, [contenteditable]")
    ) {
      return;
    }

    if (
      view.screen === "game" &&
      view.gameState &&
      view.selectedCards.length > 0 &&
      !view.isProcessingPlay &&
      view.gameState.players[view.gameState.currentPlayerIndex]?.isHuman
    ) {
      event.preventDefault();
      if (view.gameState.gamePhase === GamePhase.KittySwap) {
        controller.handleKittySwap();
      } else if (view.gameState.gamePhase === GamePhase.Playing) {
        controller.handlePlay();
      }
    }
  });
}

async function handleAction(action: string, el: HTMLElement | null): Promise<void> {
  switch (action) {
    case "new-game":
      await controller.startNewGame();
      break;
    case "load-game":
      await controller.loadSavedGame();
      break;
    case "set-language": {
      const value = el?.dataset.lang;
      if (value === "en" || value === "zh") {
        await changeLanguageCustom(value);
        render();
      }
      break;
    }
    case "open-llm":
      llmOpen = true;
      llmDraft = createLLMSettingsDraft();
      llmStatusText = null;
      lastPickedModelId = llmDraft.customModel.trim() || null;
      suggestionsDismissed = false;
      llmRenderRevision++;
      renderModals(controller.getViewState());
      ensureModelCatalogLoaded();
      break;
    case "close-llm":
      if (llmSaving) return;
      llmOpen = false;
      llmDraft = null;
      llmStatusText = null;
      lastPickedModelId = null;
      suggestionsDismissed = false;
      renderModals(controller.getViewState());
      break;
    case "pick-model": {
      const modelId = el?.dataset.modelId ?? "";
      if (!modelId) return;
      lastPickedModelId = modelId;
      suggestionsDismissed = true;
      const customInput = document.getElementById("llm-custom-model");
      if (customInput instanceof HTMLInputElement) {
        customInput.value = modelId;
      }
      const customRadio = document.querySelector('input[name="llm-model-mode"][value="custom"]');
      if (customRadio instanceof HTMLInputElement && !customRadio.checked) {
        customRadio.checked = true;
      }
      llmDraft = readLLMSettingsDraftFromForm() ?? llmDraft;
      updateModelSuggestions(true);
      break;
    }
    case "save-llm": {
      if (llmSaving) return;
      llmDraft = readLLMSettingsDraftFromForm() ?? llmDraft ?? createLLMSettingsDraft();
      llmSaving = true;
      llmStatusText = "…";
      llmRenderRevision++;
      renderModals(controller.getViewState());
      const result = await saveLLMSettingsFromForm(llmDraft);
      llmSaving = false;
      if (result.success) {
        llmOpen = false;
        llmDraft = null;
        llmStatusText = null;
        lastPickedModelId = null;
        suggestionsDismissed = false;
        render();
      } else {
        llmStatusText = result.message;
        llmRenderRevision++;
        renderModals(controller.getViewState());
      }
      break;
    }
    case "play-cards":
      controller.handlePlay();
      break;
    case "kitty-swap":
      controller.handleKittySwap();
      break;
    case "pause-dealing":
      controller.handlePauseDealing();
      break;
    case "continue-dealing":
      controller.handleContinueDealing();
      break;
    case "declare": {
      if (controller.gameState) {
        const declaration = findDeclarationOption(
          controller.gameState,
          el?.dataset.declarationType ?? "",
          el?.dataset.declarationSuit ?? "",
        );
        if (declaration) controller.handleHumanDeclaration(declaration);
      }
      break;
    }
    case "next-round":
      controller.handleNextRound();
      break;
    case "dismiss-alert":
      controller.dismissAlert();
      break;
  }
}

function findCard(id: string): Card | undefined {
  const human = controller.gameState?.players.find((player) => player.isHuman);
  return human?.hand.find((card) => card.id === id);
}

void boot();
