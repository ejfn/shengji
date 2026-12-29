import { getLLMConfig, isLLMEnabled } from "../ai/llm/llmConfig";
import {
  DEFAULT_MODEL,
  isDefaultModelSelection,
  isValidOpenRouterModelId,
  resolveOpenRouterModelId,
} from "../ai/llm/llmModels";
import { testOpenRouterConnection } from "../ai/llm/llmAIClient";
import { getCurrentLanguage, t, tNs } from "../locales";
import type { LLMConfig } from "../ai/llm/llmConfig";
import { DEFAULT_LLM_CONFIG, saveLLMConfig } from "../ai/llm/llmConfig";

export function renderMenu(open: boolean): string {
  if (!open) return "";
  const lang = getCurrentLanguage();
  return `<div class="overlay menu-overlay" data-action="close-menu">
    <aside class="menu-panel" role="dialog" aria-label="${t("menu.title")}" data-action="">
      <header class="menu-header">
        <div>
          <p class="menu-kicker">${t("start.subtitle")}</p>
          <h2>${t("menu.title")}</h2>
        </div>
        <button type="button" class="menu-close" data-action="close-menu" aria-label="${t("menu.close")}">✕</button>
      </header>
      <div class="menu-body">
        <section class="menu-section">
          <p class="menu-label">${t("menu.language")}</p>
          <div class="lang-switch" role="group" aria-label="${t("menu.language")}">
            <button type="button" class="lang-option ${lang === "en" ? "active" : ""}" data-action="set-language" data-lang="en">${t("language.english")}</button>
            <button type="button" class="lang-option ${lang === "zh" ? "active" : ""}" data-action="set-language" data-lang="zh">${t("language.chinese")}</button>
          </div>
        </section>
        <section class="menu-section">
          <button type="button" class="menu-row" data-action="open-llm">
            <span>${t("menu.llm")}</span>
            <span class="menu-row-hint">›</span>
          </button>
          <button type="button" class="menu-row" data-action="new-game">
            <span>${t("menu.newGame")}</span>
            <span class="menu-row-hint">›</span>
          </button>
          <button type="button" class="menu-row" data-action="go-home">
            <span>${t("menu.home")}</span>
            <span class="menu-row-hint">›</span>
          </button>
        </section>
      </div>
      <button type="button" class="btn primary menu-resume" data-action="close-menu">${t("menu.resume")}</button>
    </aside>
  </div>`;
}

export function renderLLMSettings(open: boolean): string {
  if (!open) return "";
  const tModals = tNs("modals");
  const config = getLLMConfig();
  const isDefault = isDefaultModelSelection(config.model);
  return `<div class="overlay" data-action="close-llm">
    <div class="modal llm-modal" role="dialog" aria-label="${tModals("aiConfig.title")}" data-action="">
      <header class="menu-header">
        <h2>${tModals("aiConfig.title")}</h2>
        <button type="button" class="icon-btn" data-action="close-llm">✕</button>
      </header>
      <p class="muted">${tModals("aiConfig.subtitle")}</p>
      <label class="toggle">
        <input type="checkbox" id="llm-enabled" ${config.enabled ? "checked" : ""} />
        <span>${tModals("aiConfig.modes.llm")}</span>
      </label>
      <label class="field">
        <span>${tModals("aiConfig.llm.apiKeyLabel")}</span>
        <input id="llm-api-key" type="password" value="${escapeAttr(config.apiKey)}" autocomplete="off" />
        <small>${tModals("aiConfig.llm.apiKeyHint")}</small>
      </label>
      <fieldset class="field">
        <legend>${tModals("aiConfig.llm.selectModelLabel")}</legend>
        <label><input type="radio" name="llm-model-mode" value="default" ${
          isDefault ? "checked" : ""
        } /> ${tModals("aiConfig.llm.defaultModelName", { modelName: DEFAULT_MODEL.displayName })}</label>
        <label><input type="radio" name="llm-model-mode" value="custom" ${
          isDefault ? "" : "checked"
        } /> ${tModals("aiConfig.llm.customModelName")}</label>
        <input id="llm-custom-model" type="text" placeholder="${tModals("aiConfig.llm.customModelPlaceholder")}" value="${
          isDefault ? "" : escapeAttr(config.model)
        }" />
      </fieldset>
      <p id="llm-status" class="muted">${isLLMEnabled() ? "LLM active" : tModals("aiConfig.modes.algorithmic")}</p>
      <div class="modal-actions">
        <button type="button" class="btn ghost" data-action="close-llm">${tModals("aiConfig.buttons.cancel")}</button>
        <button type="button" class="btn primary" data-action="save-llm">${tModals("aiConfig.buttons.verifyAndSave")}</button>
      </div>
    </div>
  </div>`;
}

export async function saveLLMSettingsFromForm(): Promise<string> {
  const tModals = tNs("modals");
  const enabled = (document.getElementById("llm-enabled") as HTMLInputElement | null)
    ?.checked;
  const apiKey =
    (document.getElementById("llm-api-key") as HTMLInputElement | null)?.value.trim() ??
    "";
  const mode = (
    document.querySelector('input[name="llm-model-mode"]:checked') as HTMLInputElement | null
  )?.value;
  const customModel =
    (document.getElementById("llm-custom-model") as HTMLInputElement | null)?.value.trim() ??
    "";

  if (enabled && !apiKey) {
    return tModals("aiConfig.llm.enterKeyError");
  }
  if (enabled && mode === "custom" && !isValidOpenRouterModelId(customModel)) {
    return tModals("aiConfig.llm.customModelError");
  }

  const next: LLMConfig = {
    ...DEFAULT_LLM_CONFIG,
    ...getLLMConfig(),
    enabled: Boolean(enabled),
    apiKey,
    model: mode === "custom" ? customModel : "default",
  };

  if (next.enabled) {
    const result = await testOpenRouterConnection(
      next.apiKey,
      resolveOpenRouterModelId(next.model),
      next.apiUrl,
    );
    if (!result.success) {
      return tModals("aiConfig.llm.connectionError", { error: result.message });
    }
  }

  saveLLMConfig(next);
  return tModals("aiConfig.llm.connectedMsg", {
    modelName: resolveOpenRouterModelId(next.model),
  });
}

function escapeAttr(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");
}
