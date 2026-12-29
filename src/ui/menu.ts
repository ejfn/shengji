import { getLLMConfig, isLLMEnabled } from "../ai/llm/llmConfig";
import {
  DEFAULT_MODEL,
  isDefaultModelSelection,
  isValidOpenRouterModelId,
  resolveOpenRouterModelId,
} from "../ai/llm/llmModels";
import { testOpenRouterConnection } from "../ai/llm/llmAIClient";
import { tNs } from "../locales";
import type { LLMConfig } from "../ai/llm/llmConfig";
import { DEFAULT_LLM_CONFIG, saveLLMConfig } from "../ai/llm/llmConfig";

export interface LLMSettingsDraft {
  enabled: boolean;
  apiKey: string;
  useCustomModel: boolean;
  customModel: string;
}

export interface LLMSaveResult {
  success: boolean;
  message: string;
}

export function createLLMSettingsDraft(): LLMSettingsDraft {
  const config = getLLMConfig();
  const isDefault = isDefaultModelSelection(config.model);
  return {
    enabled: config.enabled,
    apiKey: config.apiKey,
    useCustomModel: !isDefault,
    customModel: isDefault ? "" : config.model,
  };
}

export function readLLMSettingsDraftFromForm(): LLMSettingsDraft | null {
  const enabledInput = document.getElementById("llm-enabled") as HTMLInputElement | null;
  if (!enabledInput) return null;
  const apiKeyInput = document.getElementById("llm-api-key") as HTMLInputElement | null;
  const customModelInput = document.getElementById("llm-custom-model") as HTMLInputElement | null;
  const mode = (
    document.querySelector('input[name="llm-model-mode"]:checked') as HTMLInputElement | null
  )?.value;
  return {
    enabled: enabledInput.checked,
    apiKey: apiKeyInput?.value ?? "",
    useCustomModel: mode === "custom",
    customModel: customModelInput?.value ?? "",
  };
}

export function syncLLMSaveButtonLabel(): void {
  const enabledInput = document.getElementById("llm-enabled") as HTMLInputElement | null;
  const saveButton = document.querySelector<HTMLButtonElement>('[data-action="save-llm"]');
  if (!enabledInput || !saveButton) return;
  const tModals = tNs("modals");
  saveButton.textContent = enabledInput.checked
    ? tModals("aiConfig.buttons.verifyAndSave")
    : tModals("aiConfig.buttons.save");
}

export function renderLLMSettings(open: boolean, draft: LLMSettingsDraft): string {
  if (!open) return "";
  const tModals = tNs("modals");
  return `<div class="overlay" data-action="close-llm">
    <div class="modal llm-modal" role="dialog" aria-label="${tModals("aiConfig.title")}" data-action="">
      <header class="modal-banner">
        <h2>${tModals("aiConfig.title")}</h2>
        <button type="button" class="icon-btn modal-close" data-action="close-llm" aria-label="${tModals("aiConfig.buttons.cancel")}">✕</button>
      </header>
      <div class="llm-body">
        <p class="modal-lead">${tModals("aiConfig.subtitle")}</p>
        <label class="toggle">
          <span>${tModals("aiConfig.modes.llm")}</span>
          <input type="checkbox" id="llm-enabled" ${draft.enabled ? "checked" : ""} />
        </label>
        <label class="field">
          <span>${tModals("aiConfig.llm.apiKeyLabel")}</span>
          <input id="llm-api-key" type="password" value="${escapeAttr(draft.apiKey)}" autocomplete="off" />
          <small>${tModals("aiConfig.llm.apiKeyHint")}</small>
        </label>
        <fieldset class="field model-picks">
          <legend>${tModals("aiConfig.llm.selectModelLabel")}</legend>
          <label><input type="radio" name="llm-model-mode" value="default" ${
            draft.useCustomModel ? "" : "checked"
          } /> ${tModals("aiConfig.llm.defaultModelName", { modelName: DEFAULT_MODEL.displayName })}</label>
          <label><input type="radio" name="llm-model-mode" value="custom" ${
            draft.useCustomModel ? "checked" : ""
          } /> ${tModals("aiConfig.llm.customModelName")}</label>
          <input id="llm-custom-model" type="text" placeholder="${tModals("aiConfig.llm.customModelPlaceholder")}" value="${
            draft.useCustomModel ? escapeAttr(draft.customModel) : ""
          }" />
        </fieldset>
        <p id="llm-status" class="mode-chip ${isLLMEnabled() ? "on" : ""}">${
          isLLMEnabled() ? tModals("aiConfig.modes.llm") : tModals("aiConfig.modes.algorithmic")
        }</p>
        <div class="modal-actions">
          <button type="button" class="btn ghost" data-action="close-llm">${tModals("aiConfig.buttons.cancel")}</button>
          <button type="button" class="btn primary" data-action="save-llm">${
            draft.enabled
              ? tModals("aiConfig.buttons.verifyAndSave")
              : tModals("aiConfig.buttons.save")
          }</button>
        </div>
      </div>
    </div>
  </div>`;
}

export async function saveLLMSettingsFromForm(): Promise<LLMSaveResult> {
  const tModals = tNs("modals");
  const draft = readLLMSettingsDraftFromForm();
  if (!draft) {
    return { success: false, message: tModals("aiConfig.llm.enterKeyError") };
  }
  const apiKey = draft.apiKey.trim();
  const customModel = draft.customModel.trim();

  if (draft.enabled && !apiKey) {
    return { success: false, message: tModals("aiConfig.llm.enterKeyError") };
  }
  if (draft.enabled && draft.useCustomModel && !isValidOpenRouterModelId(customModel)) {
    return { success: false, message: tModals("aiConfig.llm.customModelError") };
  }

  const next: LLMConfig = {
    ...DEFAULT_LLM_CONFIG,
    ...getLLMConfig(),
    enabled: draft.enabled,
    apiKey,
    model: draft.useCustomModel ? customModel : "default",
  };

  if (next.enabled) {
    const result = await testOpenRouterConnection(
      next.apiKey,
      resolveOpenRouterModelId(next.model),
      next.apiUrl,
    );
    if (!result.success) {
      return {
        success: false,
        message: tModals("aiConfig.llm.connectionError", { error: result.message }),
      };
    }
    saveLLMConfig(next);
    return {
      success: true,
      message: tModals("aiConfig.llm.connectedMsg", {
        modelName: resolveOpenRouterModelId(next.model),
      }),
    };
  }

  saveLLMConfig(next);
  return { success: true, message: tModals("aiConfig.modes.algorithmic") };
}

function escapeAttr(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");
}
