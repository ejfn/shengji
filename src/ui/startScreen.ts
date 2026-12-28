import { t } from "../locales";

export function renderStartScreen(hasSavedGame: boolean): string {
  return `<section class="start-screen">
    <div class="start-panel">
      <p class="start-kicker">${t("start.subtitle")}</p>
      <h1>${t("appTitle")}</h1>
      <div class="start-actions">
        <button type="button" class="btn primary" data-action="new-game">${t("start.newGame")}</button>
        <button type="button" class="btn" data-action="load-game" ${
          hasSavedGame ? "" : "disabled"
        }>${t("start.loadGame")}</button>
      </div>
      ${hasSavedGame ? "" : `<p class="start-note">${t("start.noSave")}</p>`}
      <div class="start-lang">
        <button type="button" class="btn ghost" data-action="toggle-language">${t("language.shortCode")}</button>
      </div>
      <p class="start-hint">${t("start.hint")}</p>
    </div>
  </section>`;
}
