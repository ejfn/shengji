import "./styles/main.css";
import "./styles/table.css";
import "./styles/animations.css";
import { GameController } from "./app/gameController";
import { changeLanguageCustom, getCurrentLanguage, initI18n, t } from "./locales";
import { renderStartScreen } from "./ui/startScreen";
import { declarationFromIndex, renderGameScreen } from "./ui/table";
import {
  createLLMSettingsDraft,
  readLLMSettingsDraftFromForm,
  renderLLMSettings,
  renderMenu,
  saveLLMSettingsFromForm,
  syncLLMSaveButtonLabel,
  type LLMSettingsDraft,
} from "./ui/menu";
import { Card } from "./types";

const controller = new GameController();
let menuOpen = false;
let llmOpen = false;
let llmDraft: LLMSettingsDraft | null = null;
let confirmNewGame = false;
let handDrag: {
  pointerId: number;
  startX: number;
  startScroll: number;
  moved: boolean;
} | null = null;
let suppressCardClick = false;

async function boot(): Promise<void> {
  await initI18n();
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
  const root = document.getElementById("app");
  if (!root) return;
  const view = controller.getViewState();
  const handScroll = root.querySelector(".human-hand")?.scrollLeft ?? 0;

  const inGame = view.screen !== "start";
  document.documentElement.classList.toggle("in-game", inGame);
  document.body.classList.toggle("in-game", inGame);
  document.documentElement.style.background = inGame ? "#f4f6f5" : "";
  document.body.style.background = inGame ? "#f4f6f5" : "";
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) {
    themeColor.setAttribute("content", inGame ? "#0f3d24" : "#0B4619");
  }

  if (llmOpen) {
    llmDraft = readLLMSettingsDraftFromForm() ?? llmDraft ?? createLLMSettingsDraft();
  }

  if (view.screen === "start") {
    root.innerHTML = `${renderStartScreen(view.hasSavedGame)}${
      view.alert
        ? `<div class="alert-banner"><span>${view.alert}</span><button type="button" data-action="dismiss-alert">✕</button></div>`
        : ""
    }`;
  } else {
    root.innerHTML = `${renderGameScreen(view, menuOpen)}${renderMenu(menuOpen)}${renderLLMSettings(
      llmOpen,
      llmDraft ?? createLLMSettingsDraft(),
    )}${
      confirmNewGame ? renderNewGameConfirm() : ""
    }`;
    const hand = root.querySelector(".human-hand");
    if (hand) hand.scrollLeft = handScroll;
  }
}

function renderNewGameConfirm(): string {
  return `<div class="overlay">
    <div class="modal">
      <h2>${t("newGame.title", { ns: "modals" })}</h2>
      <p>${t("newGame.message", { ns: "modals" })}</p>
      <p class="muted">${t("newGame.submessage", { ns: "modals" })}</p>
      <div class="modal-actions">
        <button type="button" class="btn ghost" data-action="cancel-new-game">${t("newGame.cancel", { ns: "modals" })}</button>
        <button type="button" class="btn primary" data-action="confirm-new-game">${t("newGame.confirm", { ns: "modals" })}</button>
      </div>
    </div>
  </div>`;
}

function bindGlobalEvents(): void {
  document.addEventListener("pointerdown", (event) => {
    const target = event.target as HTMLElement | null;
    const hand = target?.closest<HTMLElement>(".human-hand");
    if (!hand || event.button !== 0) return;
    suppressCardClick = false;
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
    if (handDrag.moved) suppressCardClick = true;
    document.querySelector(".human-hand")?.classList.remove("dragging");
    handDrag = null;
  };
  document.addEventListener("pointerup", endHandDrag);
  document.addEventListener("pointercancel", endHandDrag);

  document.addEventListener("click", (event) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    if (suppressCardClick) {
      suppressCardClick = false;
      event.preventDefault();
      event.stopPropagation();
      return;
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
    const target = event.target as HTMLElement | null;
    if (target?.dataset.action === "set-language") {
      const value = (target as HTMLSelectElement).value;
      if (value === "en" || value === "zh") {
        void changeLanguageCustom(value).then(() => render());
      }
    }
    if (target?.id === "llm-enabled" || target?.getAttribute("name") === "llm-model-mode") {
      llmDraft = readLLMSettingsDraftFromForm() ?? llmDraft;
      syncLLMSaveButtonLabel();
    }
  });

  document.addEventListener("input", (event) => {
    const target = event.target as HTMLElement | null;
    if (target?.id === "llm-api-key" || target?.id === "llm-custom-model") {
      llmDraft = readLLMSettingsDraftFromForm() ?? llmDraft;
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      menuOpen = false;
      llmOpen = false;
      llmDraft = null;
      confirmNewGame = false;
      render();
    }
    if (event.key === "Enter" || event.key === " ") {
      const view = controller.getViewState();
      if (view.screen === "game" && view.selectedCards.length > 0) {
        event.preventDefault();
        if (view.gameState?.gamePhase === "kittySwap") controller.handleKittySwap();
        else controller.handlePlay();
      }
    }
  });
}

async function handleAction(action: string, el: HTMLElement | null): Promise<void> {
  switch (action) {
    case "new-game":
      if (controller.screen === "game") {
        confirmNewGame = true;
        menuOpen = false;
        render();
      } else {
        await controller.startNewGame();
      }
      break;
    case "confirm-new-game":
      confirmNewGame = false;
      await controller.startNewGame();
      break;
    case "cancel-new-game":
      confirmNewGame = false;
      render();
      break;
    case "load-game":
      await controller.loadSavedGame();
      break;
    case "toggle-language":
      await changeLanguageCustom(getCurrentLanguage() === "en" ? "zh" : "en");
      render();
      break;
    case "set-language": {
      const value = el?.dataset.lang;
      if (value === "en" || value === "zh") {
        await changeLanguageCustom(value);
        render();
      }
      break;
    }
    case "open-menu":
      menuOpen = true;
      render();
      break;
    case "close-menu":
      menuOpen = false;
      render();
      break;
    case "open-llm":
      llmOpen = true;
      llmDraft = createLLMSettingsDraft();
      menuOpen = false;
      render();
      break;
    case "close-llm":
      llmOpen = false;
      llmDraft = null;
      render();
      break;
    case "save-llm": {
      const status = document.getElementById("llm-status");
      if (status) status.textContent = "…";
      const result = await saveLLMSettingsFromForm();
      if (status) status.textContent = result.message;
      if (result.success) {
        llmOpen = false;
        llmDraft = null;
        render();
      }
      break;
    }
    case "go-home":
      menuOpen = false;
      await controller.goHome();
      break;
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
      const index = Number(el?.dataset.index ?? "-1");
      if (controller.gameState) {
        const declaration = declarationFromIndex(controller.gameState, index);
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
