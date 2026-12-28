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
  return `<div class="overlay" data-action="close-menu">
    <aside class="menu-panel" role="dialog" aria-label="${t("menu.title")}">
      <header class="menu-header">
        <h2>${t("menu.title")}</h2>
        <button type="button" class="icon-btn" data-action="close-menu" aria-label="${t("menu.close")}">✕</button>
      </header>
      <div class="menu-body">
        <label class="field">
          <span>${t("menu.language")}</span>
          <select data-action="set-language">
            <option value="en" ${lang === "en" ? "selected" : ""}>${t("language.english")}</option>
            <option value="zh" ${lang === "zh" ? "selected" : ""}>${t("language.chinese")}</option>
          </select>
        </label>
        <button type="button" class="btn" data-action="save-game">${t("menu.save")}</button>
        <button type="button" class="btn" data-action="open-llm">${t("menu.llm")}</button>
        <button type="button" class="btn" data-action="new-game">${t("menu.newGame")}</button>
        <button type="button" class="btn ghost" data-action="go-home">${t("menu.home")}</button>
        <button type="button" class="btn primary" data-action="close-menu">${t("menu.resume")}</button>
      </div>
    </aside>
  </div>`;
}

export function renderLLMSettings(open: boolean): string {
  if (!open) return "";
  const tModals = tNs("modals");
  const config = getLLMConfig();
  const isDefault = isDefaultModelSelection(config.model);
  return `<div class="overlay" data-action="close-llm">
    <div class="modal llm-modal" role="dialog" aria-label="${tModals("aiConfig.title")}">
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
